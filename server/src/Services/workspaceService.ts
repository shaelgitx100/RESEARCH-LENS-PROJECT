import {
  AiFeatureResult, Analysis, LiteratureReviewDocument, Paper, Project, Question, Report, ResearchNotebook, Workspace,
} from '../model/index.js';
import ResearchGap from '../Models/ResearchGap.js';
import Citation from '../Models/Citation.js';
import Annotation from '../Models/Annotation.js';
import { KnowledgeEdge } from '../Models/KnowledgeEdge.js';
import { KnowledgeNode } from '../Models/KnowledgeNode.js';
import { LiteratureReview } from '../Models/LiteratureReview.js';
import { isValidObjectId } from 'mongoose';
import { AppError } from '../Utils/AppError.js';
import type { NextFunction, Request, Response } from 'express';
import type {} from '../Types/express.js';

const initializedOwners = new Set<string>();

export async function ensurePersonalWorkspace(ownerId: string) {
  const workspace = await Workspace.findOneAndUpdate(
    { ownerId, isDefault: true },
    {
      $setOnInsert: {
        name: 'Personal Workspace',
        nameKey: 'personal workspace',
        ownerId,
        isDefault: true,
        profile: {},
        profileInitialized: true,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  ).exec();

  if (!initializedOwners.has(ownerId)) {
    const workspaceId = workspace._id;
    await Promise.all([
      Project.updateMany({ ownerId, workspaceId: { $exists: false } }, { $set: { workspaceId } }),
      Paper.updateMany({ ownerId, workspaceId: { $exists: false } }, { $set: { workspaceId } }),
      Analysis.updateMany({ ownerId, workspaceId: { $exists: false } }, { $set: { workspaceId } }),
      AiFeatureResult.updateMany({ ownerId, workspaceId: { $exists: false } }, { $set: { workspaceId } }),
      Question.updateMany({ ownerId, workspaceId: { $exists: false } }, { $set: { workspaceId } }),
      Report.updateMany({ ownerId, workspaceId: { $exists: false } }, { $set: { workspaceId } }),
      ResearchGap.updateMany({ ownerId, workspaceId: { $exists: false } }, { $set: { workspaceId } }),
      Citation.updateMany({ ownerId, workspaceId: { $exists: false } }, { $set: { workspaceId } }),
    ]);
    initializedOwners.add(ownerId);
  }
  return workspace;
}

export async function resolveWorkspace(ownerId: string, requestedId?: string) {
  const personal = await ensurePersonalWorkspace(ownerId);
  if (!requestedId) return personal;
  if (!isValidObjectId(requestedId)) throw new AppError(404, 'Workspace not found.');
  const workspace = await Workspace.findOne({ _id: requestedId, ownerId }).exec();
  if (!workspace) throw new AppError(404, 'Workspace not found.');
  return workspace;
}

export function attachWorkspace(req: Request, _res: Response, next: NextFunction) {
  if (!req.userId) return next(new AppError(401, 'Authentication required.'));
  const requestedId = req.headers['x-workspace-id'];
  void resolveWorkspace(req.userId, typeof requestedId === 'string' ? requestedId : undefined)
    .then((workspace) => {
      req.workspaceId = String(workspace._id);
      next();
    })
    .catch(next);
}

export async function createWorkspace(ownerId: string, name: string) {
  const normalizedName = name.trim().replace(/\s+/g, ' ');
  const nameKey = normalizedName.toLocaleLowerCase();
  const existing = await Workspace.exists({ ownerId, nameKey });
  if (existing) throw new AppError(409, 'A workspace with this name already exists.');
  return Workspace.create({
    name: normalizedName,
    nameKey,
    ownerId,
    isDefault: false,
    profile: {},
    profileInitialized: true,
  });
}

export async function renameWorkspace(ownerId: string, workspaceId: string, name: string) {
  const normalizedName = name.trim().replace(/\s+/g, ' ');
  const nameKey = normalizedName.toLocaleLowerCase();
  const existing = await Workspace.exists({ ownerId, nameKey, _id: { $ne: workspaceId } });
  if (existing) throw new AppError(409, 'A workspace with this name already exists.');
  const workspace = await Workspace.findOneAndUpdate(
    { _id: workspaceId, ownerId },
    { $set: { name: normalizedName, nameKey } },
    { new: true, runValidators: true },
  ).exec();
  if (!workspace) throw new AppError(404, 'Workspace not found.');
  return workspace;
}

export async function deleteWorkspace(ownerId: string, workspaceId: string) {
  if (!isValidObjectId(workspaceId)) throw new AppError(404, 'Workspace not found.');
  const workspace = await Workspace.findOne({ _id: workspaceId, ownerId }).exec();
  if (!workspace) throw new AppError(404, 'Workspace not found.');

  const filter = { ownerId, workspaceId: workspace._id };
  const [paperIds, projectIds] = await Promise.all([
    Paper.distinct('_id', filter),
    Project.distinct('_id', filter),
  ]);

  await Promise.all([
    Project.deleteMany(filter),
    Paper.deleteMany(filter),
    Analysis.deleteMany(filter),
    AiFeatureResult.deleteMany(filter),
    Question.deleteMany(filter),
    Report.deleteMany(filter),
    ResearchGap.deleteMany(filter),
    Citation.deleteMany(filter),
    ResearchNotebook.deleteMany(filter),
    LiteratureReviewDocument.deleteMany(filter),
    Annotation.deleteMany({ ownerId, paperId: { $in: paperIds } }),
    KnowledgeNode.deleteMany({ ownerId, projectId: { $in: projectIds } }),
    KnowledgeEdge.deleteMany({ ownerId, projectId: { $in: projectIds } }),
    LiteratureReview.deleteMany({ ownerId, projectId: { $in: projectIds } }),
  ]);

  const deleted = await Workspace.deleteOne({ _id: workspace._id, ownerId }).exec();
  if (deleted.deletedCount !== 1) throw new AppError(404, 'Workspace not found.');

  const replacementWorkspace = workspace.isDefault ? await ensurePersonalWorkspace(ownerId) : null;
  return {
    deleted: true,
    replacementWorkspaceId: replacementWorkspace ? String(replacementWorkspace._id) : undefined,
  };
}

export async function deleteResearchProject(ownerId: string, workspaceId: string, projectId: string) {
  if (!isValidObjectId(projectId)) throw new AppError(404, 'Project not found.');
  const project = await Project.findOne({ _id: projectId, ownerId, workspaceId }).exec();
  if (!project) throw new AppError(404, 'Project not found.');
  const scope = { ownerId, workspaceId, projectId: project._id };
  const paperIds = await Paper.distinct('_id', scope);
  await Promise.all([
    Paper.deleteMany(scope),
    Analysis.deleteMany({ ownerId, workspaceId, paperId: { $in: paperIds } }),
    AiFeatureResult.deleteMany({ ownerId, workspaceId, $or: [{ projectId: project._id }, { paperId: { $in: paperIds } }, { paperIds: { $in: paperIds } }] }),
    Question.deleteMany(scope),
    Report.deleteMany(scope),
    ResearchGap.deleteMany(scope),
    Citation.deleteMany({ ownerId, workspaceId, $or: [{ paperId: { $in: paperIds } }, { citedPaperId: { $in: paperIds } }] }),
    ResearchNotebook.deleteMany(scope),
    LiteratureReviewDocument.deleteMany(scope),
    Annotation.deleteMany({ ownerId, paperId: { $in: paperIds } }),
    KnowledgeNode.deleteMany({ ownerId, projectId: project._id }),
    KnowledgeEdge.deleteMany({ ownerId, projectId: project._id }),
    LiteratureReview.deleteMany({ ownerId, projectId: project._id }),
  ]);
  await Project.deleteOne({ _id: project._id, ownerId, workspaceId }).exec();
  return { ok: true };
}
