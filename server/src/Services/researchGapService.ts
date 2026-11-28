import { ResearchGap } from '../Models/ResearchGap.js';
import { Paper, Project } from '../model/index.js';
import { AppError } from '../Utils/AppError.js';

export function listResearchGaps(ownerId: string, workspaceId: string, projectId?: string) {
  return ResearchGap.find({ ownerId, workspaceId, ...(projectId ? { projectId } : {}) }).sort({ createdAt: -1 }).lean();
}

export async function createResearchGap(ownerId: string, workspaceId: string, input: { title: string; description: string; category?: string; strength?: string; projectId?: string; supportingPaperIds?: string[]; analysisResult?: Record<string, unknown> }) {
  if (input.projectId && !await Project.exists({ _id: input.projectId, ownerId, workspaceId })) {
    throw new AppError(404, 'Project not found.');
  }
  if (input.supportingPaperIds?.length) {
    const count = await Paper.countDocuments({ _id: { $in: input.supportingPaperIds }, ownerId, workspaceId });
    if (count !== new Set(input.supportingPaperIds).size) throw new AppError(400, 'One or more supporting papers are unavailable in this workspace.');
  }
  return ResearchGap.create({ ...input, ownerId, workspaceId });
}
