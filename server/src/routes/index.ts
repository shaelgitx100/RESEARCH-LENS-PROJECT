import { Router, type NextFunction, type Request, type Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import type { PDFParse as PDFParseType } from 'pdf-parse';
import { createPdfParser } from '../Utils/pdfParser.js';
import { z } from 'zod';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { head, issueSignedToken, presignUrl } from '@vercel/blob';
import { AiFeatureResult, Analysis, LiteratureReviewDocument, Paper, Project, Question, Report, ResearchNotebook, TelemetryEvent, User, Workspace } from '../model/index.js';
import { PendingRegistration } from '../Models/PendingRegistration.js';
import { PdfUploadChunk } from '../Models/PdfUploadChunk.js';
import { ACTIVE_JOB_STATUSES, ProcessingJob } from '../Models/ProcessingJob.js';
import { advanceProcessingJobStep, cancelProcessingJob, enqueuePaperJob, retryProcessingJob } from '../Services/paperJobService.js';
import { ResearchGap } from '../Models/ResearchGap.js';
import { Citation } from '../Models/Citation.js';
import Annotation from '../Models/Annotation.js';
import { KnowledgeEdge } from '../Models/KnowledgeEdge.js';
import { KnowledgeNode } from '../Models/KnowledgeNode.js';
import { LiteratureReview } from '../Models/LiteratureReview.js';
import { Notification } from '../Models/Notification.js';
import { isDatabaseConnected } from '../Config/db.js';
import citationRoutes from './citationRoutes.js';
import researchGapRoutes from './researchGapRoutes.js';
import supportRoutes from './supportRoutes.js';
import reviewRoutes from './reviewRoutes.js';
import quizRoutes from './quizRoutes.js';
import { searchAllProviders, searchProvider, type Provider } from '../Integrations/providers.js';
import { enrichAndVerifyPdfAvailability, extractHtmlPdfUrls, isPublicHttpUrl } from '../Integrations/pdfAvailability.js';
import { getOpenAlexTrends, searchRecentOpenAlex } from '../Integrations/openAlex.js';
import { searchRecentCrossref } from '../Integrations/crossref.js';
import { importBody, paperTrendsQuery, searchPapersQuery } from './schemas.js';
import { projectSchema } from '../Validators/projectValidator.js';
import { recommendSemanticScholar } from '../Integrations/semanticScholar.js';
import { extractPublicationIdentifiers, identifiersFromSource, normalizeDoi } from '../Integrations/publicationIdentifiers.js';
import { enqueuePaperEnrichment } from '../Services/paperEnrichmentService.js';
import { savePaperForUser } from '../Services/paperSaveService.js';
import { heavyLimiter } from '../Middleware/security.js';
import { AppError } from '../Utils/AppError.js';
import aiRoutes, { userAiLimit } from '../AI/Routes/ai.routes.js';
import { compareSavedPapers } from '../AI/Services/comparisonAnalysis.service.js';
import { generateFeatureResult } from '../AI/Services/featureGeneration.service.js';
import { extractScannedPdfTextWithGemini, renderPdfPageImage } from '../AI/Services/visualIntelligence.service.js';
import { deleteBlobSafely, fetchPdfBufferFromPaper, verifyBlobPdfHeader } from '../Services/blobPdfService.js';
import { assertValidPdfBuffer, PDF_LIMITS } from '../Utils/pdfExtraction.js';
import { evaluatePaperAnalysisReadiness } from '../Utils/paperTextValidation.js';
import { logPipelineEvent } from '../Utils/pipelineErrors.js';
import { sendPasswordResetCode, sendRegistrationOtpEmail } from '../Services/emailService.js';
import { createWorkspace, deleteResearchProject, deleteWorkspace, renameWorkspace, resolveWorkspace } from '../Services/workspaceService.js';
import { initialLiteratureReviewSections, isValidEditorDocument, sourceContainsEvidenceQuote } from '../Services/literatureReviewWorkspaceService.js';
import {
  formatReportReferences, generateStructuredReport, renderReportMarkdown, reportModules,
  isReportGenerationStale, validateGeneratedReport, type ReportType,
} from '../reports/reportGeneration.js';

type AuthRequest = Request & { userId?: string; workspaceId?: string };
type AsyncRoute = (req: AuthRequest, res: Response) => Promise<unknown>;
const router = Router();
const secret = () => process.env.JWT_SECRET;
const requireDatabase = (_req: Request, res: Response, next: NextFunction) =>
  isDatabaseConnected() ? next() : res.status(503).json({ error: 'MongoDB is not configured or unavailable.' });
const authenticate = (req: Request, res: Response, next: NextFunction) => {
  let userId: string;
  let tokenVersion = 0;
  try {
    const key = secret();
    if (!key || key.length < 32) throw new Error('JWT secret is not configured.');
    const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
    const payload = jwt.verify(token || '', key) as { sub: string; ver?: number };
    userId = payload.sub;
    tokenVersion = Number(payload.ver ?? 0);
  } catch {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  const requestedWorkspace = req.headers['x-workspace-id'];
  void (async () => {
    if (isDatabaseConnected()) {
      const account = (await User.findById(userId)
        .select('isBanned banReason tokenVersion')
        .lean()) as { isBanned?: boolean; banReason?: string; tokenVersion?: number } | null;
      if (!account) {
        return res.status(401).json({ error: 'Account not found.' });
      }
      if (account.isBanned) {
        return res.status(403).json({
          error: account.banReason
            ? `Your account has been permanently banned from ResearchLens. Reason: ${account.banReason}`
            : 'Your account has been permanently banned from ResearchLens.',
          banned: true,
        });
      }
      if (Number(account.tokenVersion ?? 0) !== tokenVersion) {
        return res.status(401).json({
          error: 'Your session was terminated by an administrator. Please sign in again.',
          kicked: true,
        });
      }
    }
    const workspace = await resolveWorkspace(
      userId,
      typeof requestedWorkspace === 'string' ? requestedWorkspace : undefined,
    );
    (req as AuthRequest).userId = userId;
    (req as AuthRequest).workspaceId = String(workspace._id);
    next();
  })().catch(next);
};
const requireAdmin = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as AuthRequest).userId;
    const user = userId ? await User.findById(userId).select('role').lean() : null;
    if ((user as any)?.role !== 'admin') return res.status(403).json({ error: 'Administrator access required.' });
    next();
  } catch (error) { next(error); }
};
const wrap = (handler: AsyncRoute) => (req: Request, res: Response, next: NextFunction) =>
  Promise.resolve(handler(req as AuthRequest, res)).catch(next);
// PDFs are stored on the paper document for background extraction, but must
// never be serialized into the upload API response (which can exceed Vercel's
// serverless response limit even though the upload itself succeeded).
const paperUploadResponse = (paper: any) => {
  const response = typeof paper?.toObject === 'function' ? paper.toObject() : { ...paper };
  delete response.pdfData;
  return response;
};
const workspaceNotificationTypes = ['paperAnalyzed', 'gapIdentified', 'reportGenerated', 'projectUpdated', 'libraryUpdated', 'importFailed'] as const;
router.get('/notifications', requireDatabase, authenticate, wrap(async (req, res) => {
  const [items, unread] = await Promise.all([
    Notification.find({ ownerId: req.userId! }).sort({ createdAt: -1 }).limit(30).lean(),
    Notification.countDocuments({ ownerId: req.userId!, read: false }),
  ]);
  return res.json({ notifications: items.map((item: any) => ({ ...item, id: String(item._id) })), unread });
}));
router.post('/notifications', requireDatabase, authenticate, wrap(async (req, res) => {
  const input = z.object({
    type: z.enum(workspaceNotificationTypes),
    message: z.string().trim().min(1).max(400),
    link: z.string().trim().max(100).optional().default(''),
  }).parse(req.body);
  const user = await User.findById(req.userId!).select('preferences').lean() as any;
  if (user?.preferences?.notifications?.[input.type] === false) return res.status(204).end();
  const item = await Notification.create({ ...input, ownerId: req.userId! });
  return res.status(201).json({ ...item.toObject(), id: String(item._id) });
}));
router.post('/notifications/read', requireDatabase, authenticate, wrap(async (req, res) => {
  const body = z.object({ ids: z.array(z.string().min(1).max(100)).max(30).optional() }).parse(req.body || {});
  await Notification.updateMany({ ownerId: req.userId!, ...(body.ids?.length ? { _id: { $in: body.ids } } : {}) }, { $set: { read: true } });
  return res.json({ ok: true });
}));
const pdfUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => callback(
    null, file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf'),
  ),
});
const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => callback(null, ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)),
});

const credentials = z.object({
  email: z.string().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(8).max(100),
});
const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(10).max(100).regex(/[A-Za-z]/, 'New password must include a letter.').regex(/\d/, 'New password must include a number.'),
});
const profileUrl = z.string().trim().max(500).refine((value) => {
  if (!value) return true;
  try { return new URL(value).protocol === 'https:'; } catch { return false; }
}, 'Enter a valid HTTPS profile URL.');
const profileList = z.array(z.string().trim().min(1).max(100)).max(40);
const profileSchema = z.object({
  name: z.string().trim().max(100).optional(),
  headline: z.string().trim().max(180).optional(),
  institution: z.string().trim().max(160).optional(),
  bio: z.string().trim().max(1000).optional(),
  country: z.string().trim().max(100).optional(),
  city: z.string().trim().max(100).optional(),
  personalWebsite: profileUrl.optional(),
  faculty: z.string().trim().max(160).optional(),
  department: z.string().trim().max(160).optional(),
  degreeProgram: z.string().trim().max(160).optional(),
  specialization: z.string().trim().max(160).optional(),
  academicLevel: z.string().trim().max(100).optional(),
  enrollmentYear: z.number().int().min(1900).max(2200).nullable().optional(),
  expectedGraduationYear: z.number().int().min(1900).max(2200).nullable().optional(),
  researchDomain: z.string().trim().max(160).optional(),
  currentResearchFocus: z.string().trim().max(2000).optional(),
  personalInterests: profileList.optional(),
  researchInterests: profileList.optional(),
  researchKeywords: profileList.optional(),
  researchMethodologies: profileList.optional(),
  researchObjectives: profileList.optional(),
  academicLinks: z.object({
    googleScholar: profileUrl.optional(), orcid: profileUrl.optional(), researchGate: profileUrl.optional(),
    institutionalProfile: profileUrl.optional(), github: profileUrl.optional(), personalWebsite: profileUrl.optional(),
  }).optional(),
  profilePreferences: z.object({
    citationStyle: z.enum(['APA', 'IEEE', 'MLA', 'Chicago']).optional(),
    readingLayout: z.enum(['comfortable', 'compact']).optional(),
    aiResponseStyle: z.enum(['balanced', 'concise', 'detailed']).optional(),
    researchNotifications: z.boolean().optional(),
  }).optional(),
  preferences: z.object({
    theme: z.enum(['dark', 'light', 'forest', 'ocean', 'cyber']).optional(),
    notifications: z.record(z.string(), z.boolean()).optional(),
    research: z.object({ minPapersForGaps: z.number().int().min(2).max(20).optional(), citationStyle: z.enum(['APA', 'MLA', 'Chicago']).optional() }).optional(),
  }).optional(),
});
const passwordSchema = z.string().min(8).max(100);
const publicUser = (user: any) => ({
  id: String(user._id), name: user.name, email: user.email, role: user.role,
  institution: user.institution || '', bio: user.bio || '', preferences: user.preferences || { theme: 'dark', notifications: {} },
  hasAvatar: Boolean(user.avatar?.data),
});
const publicWorkspaceProfile = (workspace: any) => ({
  name: workspace.profile?.name || '',
  headline: workspace.profile?.headline || '',
  institution: workspace.profile?.institution || '',
  bio: workspace.profile?.bio || '',
  country: workspace.profile?.country || '',
  city: workspace.profile?.city || '',
  personalWebsite: workspace.profile?.personalWebsite || '',
  faculty: workspace.profile?.faculty || '',
  department: workspace.profile?.department || '',
  degreeProgram: workspace.profile?.degreeProgram || '',
  specialization: workspace.profile?.specialization || '',
  academicLevel: workspace.profile?.academicLevel || '',
  enrollmentYear: workspace.profile?.enrollmentYear || null,
  expectedGraduationYear: workspace.profile?.expectedGraduationYear || null,
  researchDomain: workspace.profile?.researchDomain || '',
  currentResearchFocus: workspace.profile?.currentResearchFocus || '',
  personalInterests: workspace.profile?.personalInterests || [],
  researchInterests: workspace.profile?.researchInterests || [],
  researchKeywords: workspace.profile?.researchKeywords || [],
  researchMethodologies: workspace.profile?.researchMethodologies || [],
  researchObjectives: workspace.profile?.researchObjectives || [],
  academicLinks: workspace.profile?.academicLinks || {},
  profilePreferences: workspace.profile?.profilePreferences || {},
  hasAvatar: Boolean(workspace.profile?.avatar?.data),
});
async function loadWorkspaceProfile(ownerId: string, workspaceId: string, includeAvatarData = false) {
  const query = Workspace.findOne({ _id: workspaceId, ownerId });
  if (!includeAvatarData) query.select('-profile.avatar.data');
  const workspace = await query.exec();
  if (!workspace) return null;

  if (!workspace.profileInitialized) {
    if (workspace.isDefault) {
      const user = await User.findById(ownerId).select('+avatar').exec();
      workspace.profile = {
        name: user?.name || '',
        institution: user?.institution || '',
        bio: user?.bio || '',
        avatar: user?.avatar,
      } as typeof workspace.profile;
    }
    workspace.profileInitialized = true;
    await workspace.save();
  }
  return workspace;
}
const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');
const resetCodeHash = (email: string, code: string) => tokenHash(`${email.toLowerCase().trim()}:${code.trim()}`);
const projectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid project identifier.');
const reportCreateSchema = z.object({
  projectId: projectIdSchema,
  title: z.string().trim().min(1).max(160).optional(),
  type: z.enum(['project', 'literature-review', 'gap-assessment', 'bibliometric', 'methodology', 'findings']),
  paperIds: z.array(projectIdSchema).max(100).optional(),
  modules: z.array(z.enum(reportModules)).max(reportModules.length).default([]),
  depth: z.enum(['executive', 'standard', 'comprehensive']).default('standard'),
  scope: z.string().trim().min(1).max(500).optional(),
  citationStyle: z.enum(['APA', 'MLA', 'Chicago']).default('APA'),
  language: z.string().trim().min(1).max(100).default('English'),
  format: z.enum(['html', 'pdf', 'docx']).default('html'),
}).strict().superRefine((value, context) => {
  if (value.paperIds && new Set(value.paperIds.map((id) => id.toLowerCase())).size !== value.paperIds.length) {
    context.addIssue({ code: 'custom', message: 'Select each publication only once.' });
  }
});
const reportPatchSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  status: z.enum(['Draft', 'Archived']).optional(),
  reportContent: z.string().max(200_000).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, 'Provide a title, status, or reportContent to update.');
const researchNotebookSchema = z.object({
  version: z.number().int().min(0),
  citationStyle: z.enum(['APA', 'MLA', 'Chicago']),
  sections: z.array(z.object({
    id: z.string().min(1).max(60).regex(/^[a-z0-9-]+$/),
    title: z.string().trim().min(1).max(120),
    content: z.string().max(50000),
  }).strict()).min(1).max(20),
}).strict().superRefine((notebook, context) => {
  if (new Set(notebook.sections.map((section) => section.id)).size !== notebook.sections.length) {
    context.addIssue({ code: 'custom', message: 'Notebook section identifiers must be unique.' });
  }
  if (notebook.sections.reduce((total, section) => total + section.content.length, 0) > 300000) {
    context.addIssue({ code: 'custom', message: 'The notebook is too large to save in one request.' });
  }
});
const literatureReviewPayloadSchema = z.object({
  revision: z.number().int().min(0),
  title: z.string().trim().min(1).max(160),
  sections: z.array(z.object({
    id: z.string().min(1).max(60).regex(/^[a-z0-9-]+$/),
    title: z.string().trim().min(1).max(120),
    content: z.unknown().refine(isValidEditorDocument, 'Invalid rich-text section content.'),
  }).strict()).min(1).max(30),
  selectedPaperIds: z.array(z.string().regex(/^[a-f\d]{24}$/i, 'Invalid paper identifier.')).max(100),
  notes: z.string().max(30000),
  themes: z.array(z.object({
    id: z.string().min(1).max(60).regex(/^[a-zA-Z0-9-]+$/),
    title: z.string().trim().min(1).max(120),
    description: z.string().max(2000),
    paperIds: z.array(z.string().regex(/^[a-f\d]{24}$/i, 'Invalid paper identifier.')).max(100),
  }).strict()).max(40).optional(),
  analyses: z.array(z.object({
    id: z.string().min(1).max(60).regex(/^[a-zA-Z0-9-]+$/),
    kind: z.string().min(1).max(60),
    feature: z.enum(['paper-summary', 'methodology', 'literature-review', 'research-gap', 'research-questions', 'hypothesis', 'research-proposal', 'citation-analysis', 'pdf-analysis', 'research-assistant', 'literature-comparison']),
    themeId: z.string().max(60).nullable(),
    title: z.string().trim().min(1).max(300),
    summary: z.string().min(1).max(5000),
    sections: z.array(z.object({
      heading: z.string().min(1).max(200),
      content: z.string().min(1).max(8000),
    }).strict()).max(16),
    recommendations: z.array(z.string().min(1).max(1000)).max(12),
    evidence: z.array(z.object({
      claim: z.string().min(1).max(500),
      quote: z.string().min(1).max(600),
      sourceLocation: z.string().max(160),
      paperId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid paper identifier.'),
      paperTitle: z.string().min(1).max(500),
      authors: z.array(z.string()).max(100),
      year: z.number().int().min(1500).max(2100).optional(),
      doi: z.string().max(500).optional(),
      sourceDocument: z.string().max(2000).optional(),
    }).strict()).min(1).max(12),
    limitations: z.array(z.string().min(1).max(500)).max(10),
    confidence: z.enum(['low', 'medium', 'high']),
    sourcePaperIds: z.array(z.string().regex(/^[a-f\d]{24}$/i, 'Invalid paper identifier.')).min(1).max(20),
    createdAt: z.string().datetime(),
  }).strict()).max(30).optional(),
}).strict().superRefine((document, context) => {
  if (new Set(document.sections.map((section) => section.id)).size !== document.sections.length) {
    context.addIssue({ code: 'custom', message: 'Section identifiers must be unique.' });
  }
  if (new Set(document.selectedPaperIds).size !== document.selectedPaperIds.length) {
    context.addIssue({ code: 'custom', message: 'Select each source only once.' });
  }
  const selectedIds = new Set(document.selectedPaperIds);
  for (const theme of document.themes || []) {
    if (new Set(theme.paperIds).size !== theme.paperIds.length || theme.paperIds.some((id) => !selectedIds.has(id))) {
      context.addIssue({ code: 'custom', message: 'Theme sources must be unique papers selected for this review.' });
    }
  }
  for (const analysis of document.analyses || []) {
    if (analysis.sourcePaperIds.some((id) => !selectedIds.has(id))
      || analysis.evidence.some((item) => !analysis.sourcePaperIds.includes(item.paperId))) {
      context.addIssue({ code: 'custom', message: 'Analysis evidence must refer to its selected source papers.' });
    }
  }
  if (JSON.stringify(document).length > 700000) {
    context.addIssue({ code: 'custom', message: 'The review document is too large to save.' });
  }
});
type LiteratureReviewAnalysisInput = NonNullable<z.infer<typeof literatureReviewPayloadSchema>['analyses']>[number];

function comparableLiteratureAnalysis(value: any) {
  return JSON.stringify({
    id: value.id,
    kind: value.kind,
    feature: value.feature,
    themeId: value.themeId ?? null,
    title: value.title,
    summary: value.summary,
    sections: value.sections || [],
    recommendations: value.recommendations || [],
    evidence: (value.evidence || []).map((item: any) => ({
      claim: item.claim,
      quote: item.quote,
      sourceLocation: item.sourceLocation || '',
      paperId: String(item.paperId),
      paperTitle: item.paperTitle,
      authors: item.authors || [],
      year: item.year ?? null,
      doi: item.doi ?? null,
      sourceDocument: item.sourceDocument ?? null,
    })),
    limitations: value.limitations || [],
    confidence: value.confidence,
    sourcePaperIds: (value.sourcePaperIds || []).map(String),
    createdAt: new Date(value.createdAt).toISOString(),
  });
}

async function validateLiteratureEvidence(
  analyses: LiteratureReviewAnalysisInput[] | undefined,
  existingAnalyses: any[],
  selectedPaperIds: string[],
  ownerId: string,
  workspaceId: string,
) {
  if (!analyses?.length) return undefined;
  const updated = analyses.filter((analysis) => {
    const previous = existingAnalyses.find((item) => item.id === analysis.id);
    return !previous || comparableLiteratureAnalysis(previous) !== comparableLiteratureAnalysis(analysis);
  });
  const evidence = updated.flatMap((analysis) => analysis.evidence);
  if (!evidence.length) return undefined;
  const paperIds = [...new Set(evidence.map((item) => item.paperId))];
  const sources = await Paper.find({
    _id: { $in: paperIds },
    ownerId,
    workspaceId,
  }).select('_id title authors publicationYear doi fileName abstract extractedText').lean<{
    _id: unknown; title: string; authors?: string[]; publicationYear?: number; doi?: string;
    fileName?: string; abstract?: string; extractedText?: string;
  }[]>();
  if (sources.length !== paperIds.length) return 'One or more evidence sources are unavailable in this workspace.';
  const sourcesById = new Map(sources.map((paper) => [String(paper._id), paper]));
  for (const item of evidence) {
    const paper = sourcesById.get(item.paperId);
    if (!paper || !selectedPaperIds.includes(item.paperId)
      || item.paperTitle !== paper.title
      || JSON.stringify(item.authors) !== JSON.stringify(paper.authors || [])
      || item.year !== (typeof paper.publicationYear === 'number' && paper.publicationYear >= 1500 && paper.publicationYear <= 2100 ? paper.publicationYear : undefined)
      || item.doi !== (paper.doi || undefined)
      || item.sourceDocument !== (paper.fileName || undefined)
      || item.sourceLocation !== 'Not explicitly stated in the source'
      || !sourceContainsEvidenceQuote(`${paper.extractedText || ''} ${paper.abstract || ''}`, item.quote)) {
      return 'Evidence must match the saved publication metadata and source text. Unsupported passages cannot be saved.';
    }
  }
  return undefined;
}

const literatureReviewVersionSchema = z.object({ revision: z.number().int().min(0) }).strict();
const literatureReviewRestoreSchema = z.object({ currentRevision: z.number().int().min(0) }).strict();
const defaultResearchNotebookSections = [
  { id: 'title-abstract', title: 'Title & abstract', content: '' },
  { id: 'executive-summary', title: 'Executive summary', content: '' },
  { id: 'introduction', title: 'Introduction', content: '' },
  { id: 'background', title: 'Background & literature', content: '' },
  { id: 'problem-statement', title: 'Problem statement', content: '' },
  { id: 'questions-objectives', title: 'Questions & objectives', content: '' },
  { id: 'methodology', title: 'Methodology', content: '' },
  { id: 'results-analysis', title: 'Results & analysis', content: '' },
  { id: 'discussion', title: 'Discussion', content: '' },
  { id: 'limitations', title: 'Limitations', content: '' },
  { id: 'conclusion', title: 'Conclusion', content: '' },
  { id: 'references', title: 'References', content: '' },
];
const workspaceSchema = z.object({ name: z.string().trim().min(2).max(60) }).strict();
const paperSchema = z.object({
  title: z.string().min(1).max(500), authors: z.array(z.string()).max(100).default([]),
  abstract: z.string().max(50000).optional(),
  publicationYear: z.number().int().min(1500).max(2100).optional().nullable(),
  venue: z.string().max(500).optional(), doi: z.string().max(500).optional(),
  source: z.string().max(100).optional(), externalId: z.string().max(500).optional(),
  keywords: z.array(z.string()).max(100).default([]), publicationUrl: z.string().max(1000).optional(),
  submittedSourceUrl: z.string().url().max(1000).refine((value) => value.startsWith('https://'), 'Source reference must use HTTPS.').optional(),
  paperType: z.string().max(100).optional(), citationCount: z.number().int().min(0).nullable().optional(),
  referenceCount: z.number().int().min(0).nullable().optional(), referencedWorks: z.array(z.string().max(500)).max(1500).optional(),
  projectId: z.string().optional(),
});
const compareRequestSchema = z.object({
  paperIds: z.array(z.string().regex(/^[a-f\d]{24}$/i, 'Invalid paper identifier.')).min(2).max(6),
}).strict().refine((value) => new Set(value.paperIds).size === value.paperIds.length, 'Select each publication only once.');
const displayProvider = (source?: string) => {
  const provider = source?.toLowerCase().replace(/[\s_-]/g, '');
  if (provider === 'openalex') return 'OpenAlex';
  if (provider === 'semanticscholar') return 'Semantic Scholar';
  if (provider === 'crossref') return 'Crossref';
  if (provider === 'arxiv') return 'arXiv';
  if (provider === 'pubmed') return 'PubMed';
  return undefined;
};
const metadataSeed = (source?: string, externalId?: string, doi?: string) => {
  const identifiers = identifiersFromSource(source, externalId);
  const trusted = Boolean(displayProvider(source) && (externalId || doi));
  return {
    ...(Object.keys(identifiers).length ? { identifiers } : {}),
    metadataStatus: trusted ? 'matched' : 'pending',
    ...(trusted ? { metadataVerificationMethod: 'source' } : {}),
    ...(trusted ? { metadataProvider: displayProvider(source) } : {}),
    metadataAttempts: 0,
  };
};
const doiQuery = (doi: string) => {
  const escaped = doi.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^(?:doi:\\s*|https?://(?:dx\\.)?doi\\.org/)?${escaped}$`, 'i');
};

// Authentication & Email OTP helpers
const otpExpiryMinutes = () => Math.max(1, Number(process.env.OTP_EXPIRY_MINUTES) || 10);
const otpCooldownSeconds = () => Math.max(10, Number(process.env.OTP_RESEND_COOLDOWN_SECONDS) || 60);
const otpMaxAttempts = () => Math.max(3, Number(process.env.OTP_MAX_ATTEMPTS) || 5);
const hashRegistrationOtp = (email: string, code: string) =>
  createHash('sha256').update(`${email.toLowerCase()}:${code}:${secret() || 'researchlens-otp'}`).digest('hex');
const verifyRegistrationOtpHash = (expectedHex: string, email: string, code: string) => {
  const actualHex = hashRegistrationOtp(email, code);
  const a = Buffer.from(expectedHex, 'hex');
  const b = Buffer.from(actualHex, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
};
const maskEmailAddress = (email: string) => {
  const [local = '', domain = ''] = email.split('@');
  if (!domain) return email;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${'*'.repeat(Math.max(2, local.length - visible.length))}@${domain}`;
};

router.post('/auth/register', requireDatabase, heavyLimiter, wrap(async (req, res) => {
  const key = secret();
  if (!key || key.length < 32) return res.status(503).json({ error: 'Authentication is not configured.' });
  const data = credentials.extend({ name: z.string().trim().min(1).max(100) }).parse(req.body);
  if (await User.exists({ email: data.email })) return res.status(409).json({ error: 'Account already exists.' });

  const passwordHash = await bcrypt.hash(data.password, 12);
  const role = process.env.ADMIN_EMAIL?.toLowerCase() === data.email ? 'admin' : 'researcher';
  const expiryMinutes = otpExpiryMinutes();
  const cooldown = otpCooldownSeconds();
  const existingPending = await PendingRegistration.findOne({ email: data.email });

  if (existingPending) {
    const elapsedSeconds = (Date.now() - new Date(existingPending.lastOtpSentAt).getTime()) / 1000;
    if (elapsedSeconds < cooldown && existingPending.otpExpiresAt.getTime() > Date.now()) {
      existingPending.name = data.name;
      existingPending.passwordHash = passwordHash;
      existingPending.role = role;
      await existingPending.save();
      const remaining = Math.ceil(cooldown - elapsedSeconds);
      return res.status(202).json({
        pendingVerification: true,
        email: data.email,
        maskedEmail: maskEmailAddress(data.email),
        expiresAt: existingPending.otpExpiresAt,
        cooldownSeconds: remaining,
        message: 'A verification code was already sent to your email. Enter it below or wait to resend.',
      });
    }
  }

  const code = String(randomInt(100000, 1000000));
  const otpHash = hashRegistrationOtp(data.email, code);
  const otpExpiresAt = new Date(Date.now() + expiryMinutes * 60 * 1000);

  const pending = await PendingRegistration.findOneAndUpdate(
    { email: data.email },
    {
      name: data.name,
      email: data.email,
      passwordHash,
      role,
      otpHash,
      otpExpiresAt,
      otpAttempts: 0,
      lastOtpSentAt: new Date(),
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );

  try {
    await sendRegistrationOtpEmail({
      to: data.email,
      code,
      recipientName: data.name,
      expiryMinutes,
    });
  } catch (err) {
    if (!existingPending) {
      await PendingRegistration.deleteOne({ _id: pending._id }).catch(() => {});
    }
    throw err;
  }

  return res.status(202).json({
    pendingVerification: true,
    email: data.email,
    maskedEmail: maskEmailAddress(data.email),
    expiresAt: otpExpiresAt,
    cooldownSeconds: cooldown,
    message: 'We sent a 6-digit verification code to your email address.',
  });
}));

router.post('/auth/verify-email', requireDatabase, heavyLimiter, wrap(async (req, res) => {
  const key = secret();
  if (!key || key.length < 32) return res.status(503).json({ error: 'Authentication is not configured.' });
  const data = z.object({
    email: z.string().trim().email().transform((value) => value.toLowerCase()),
    code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit verification code.'),
  }).parse(req.body);

  if (await User.exists({ email: data.email })) {
    return res.status(409).json({ error: 'This email is already verified. Please sign in.' });
  }

  const pending = await PendingRegistration.findOne({ email: data.email });
  if (!pending) {
    return res.status(404).json({ error: 'No pending verification found for this email. Please register again.' });
  }
  if (pending.otpExpiresAt.getTime() <= Date.now()) {
    return res.status(400).json({ error: 'Verification code has expired. Please request a new code.', expired: true });
  }
  const maxAttempts = otpMaxAttempts();
  if (pending.otpAttempts >= maxAttempts) {
    return res.status(429).json({ error: 'Too many invalid attempts. Please request a new verification code.', locked: true });
  }

  if (!verifyRegistrationOtpHash(pending.otpHash, data.email, data.code)) {
    const updated = await PendingRegistration.findByIdAndUpdate(
      pending._id,
      { $inc: { otpAttempts: 1 } },
      { new: true },
    );
    const attemptsRemaining = Math.max(0, maxAttempts - (updated?.otpAttempts ?? pending.otpAttempts + 1));
    return res.status(400).json({
      error: attemptsRemaining > 0
        ? `Invalid verification code. ${attemptsRemaining} attempt${attemptsRemaining === 1 ? '' : 's'} remaining.`
        : 'Too many invalid attempts. Please request a new verification code.',
      attemptsRemaining,
    });
  }

  // Consume the OTP atomically so single-use is strictly enforced even under concurrent requests.
  const consumed = await PendingRegistration.findOneAndDelete({
    _id: pending._id,
    otpHash: pending.otpHash,
  });
  if (!consumed) {
    return res.status(409).json({ error: 'This verification code has already been used.' });
  }

  const user = await User.create({
    name: consumed.name,
    email: consumed.email,
    passwordHash: consumed.passwordHash,
    role: consumed.role || (process.env.ADMIN_EMAIL?.toLowerCase() === consumed.email ? 'admin' : 'researcher'),
    emailVerified: true,
  });

  return res.status(201).json({
    token: jwt.sign({ sub: String(user._id) }, key, { expiresIn: '8h' }),
    user: publicUser(user),
    message: 'Email verified and account created successfully.',
  });
}));

router.post('/auth/resend-verification', requireDatabase, heavyLimiter, wrap(async (req, res) => {
  const { email } = z.object({
    email: z.string().trim().email().transform((value) => value.toLowerCase()),
  }).parse(req.body);

  if (await User.exists({ email })) {
    return res.status(409).json({ error: 'This email is already verified. Please sign in.' });
  }
  const pending = await PendingRegistration.findOne({ email });
  if (!pending) {
    return res.status(404).json({ error: 'Registration session expired. Please sign up again.' });
  }

  const cooldown = otpCooldownSeconds();
  const elapsed = (Date.now() - new Date(pending.lastOtpSentAt).getTime()) / 1000;
  if (elapsed < cooldown) {
    const retryAfterSeconds = Math.ceil(cooldown - elapsed);
    return res.status(429).json({
      error: `Please wait ${retryAfterSeconds}s before requesting another verification code.`,
      retryAfterSeconds,
    });
  }
  if (pending.resendCount >= 5) {
    return res.status(429).json({ error: 'Maximum resend attempts reached. Please restart registration.' });
  }

  const expiryMinutes = otpExpiryMinutes();
  const code = String(randomInt(100000, 1000000));
  const otpExpiresAt = new Date(Date.now() + expiryMinutes * 60 * 1000);

  pending.otpHash = hashRegistrationOtp(email, code);
  pending.otpExpiresAt = otpExpiresAt;
  pending.otpAttempts = 0;
  pending.resendCount += 1;
  pending.lastOtpSentAt = new Date();
  await pending.save();

  await sendRegistrationOtpEmail({
    to: email,
    code,
    recipientName: pending.name,
    expiryMinutes,
  });

  return res.json({
    ok: true,
    email,
    maskedEmail: maskEmailAddress(email),
    expiresAt: otpExpiresAt,
    cooldownSeconds: cooldown,
    message: 'A new 6-digit verification code has been sent.',
  });
}));

router.post('/auth/registration-status', requireDatabase, wrap(async (req, res) => {
  const { email } = z.object({
    email: z.string().trim().email().transform((value) => value.toLowerCase()),
  }).parse(req.body);
  const pending = await PendingRegistration.findOne({ email }).lean() as any;
  if (!pending || new Date(pending.otpExpiresAt).getTime() <= Date.now()) {
    return res.json({ pending: false });
  }
  const cooldown = otpCooldownSeconds();
  const elapsed = (Date.now() - new Date(pending.lastOtpSentAt).getTime()) / 1000;
  return res.json({
    pending: true,
    maskedEmail: maskEmailAddress(email),
    expiresAt: pending.otpExpiresAt,
    cooldownSeconds: Math.max(0, Math.ceil(cooldown - elapsed)),
  });
}));

router.post('/auth/login', requireDatabase, wrap(async (req, res) => {
  const key = secret();
  if (!key || key.length < 32) return res.status(503).json({ error: 'Authentication is not configured.' });
  const data = credentials.parse(req.body);
  const user = await User.findOne({ email: data.email });
  if (!user || !await bcrypt.compare(data.password, user.passwordHash)) {
    return res.status(401).json({ error: 'Invalid credentials.' });
  }
  const rawVerification = await User.collection.findOne({ _id: user._id }, { projection: { emailVerified: 1 } });
  if (rawVerification && rawVerification.emailVerified === false) {
    return res.status(403).json({
      error: 'Please verify your email address before signing in.',
      requiresEmailVerification: true,
    });
  }
  if ((user as any).isBanned) {
    const reason = String((user as any).banReason || '').trim();
    return res.status(403).json({
      error: reason
        ? `Your account has been permanently banned from ResearchLens. Reason: ${reason}`
        : 'Your account has been permanently banned from ResearchLens.',
      banned: true,
    });
  }
  if (process.env.ADMIN_EMAIL?.toLowerCase() === user.email && (user as any).role !== 'admin') {
    (user as any).role = 'admin';
    await user.save();
  }
  return res.json({
    token: jwt.sign({ sub: String(user._id), ver: Number((user as any).tokenVersion ?? 0) }, key, { expiresIn: '8h' }),
    user: publicUser(user),
  });
}));
router.get('/auth/me', requireDatabase, authenticate, wrap(async (req, res) => {
  const user = await User.findById(req.userId);
  return user ? res.json({ user: publicUser(user) }) : res.status(404).json({ error: 'Account not found.' });
}));

router.put('/auth/password', requireDatabase, authenticate, wrap(async (req, res) => {
  const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
  const user = await User.findById(req.userId).select('+passwordHash');
  if (!user) return res.status(404).json({ error: 'Account not found.' });
  if (!await bcrypt.compare(currentPassword, user.passwordHash)) return res.status(400).json({ error: 'Current password is incorrect.' });
  if (await bcrypt.compare(newPassword, user.passwordHash)) return res.status(400).json({ error: 'Choose a new password that is different from your current password.' });
  user.passwordHash = await bcrypt.hash(newPassword, 12);
  await user.save();
  return res.json({ message: 'Password updated successfully.' });
}));

router.get('/auth/export', requireDatabase, authenticate, wrap(async (req, res) => {
  const ownerId = req.userId!;
  const [user, workspaces, projects, papers, analyses, aiFeatureResults, questions, reports,
    notebooks, literatureReviewDocuments, researchGaps, citations, annotations, knowledgeNodes,
    knowledgeEdges, literatureReviews, notifications] = await Promise.all([
    User.findById(ownerId).select('name email institution bio preferences createdAt updatedAt').lean(),
    Workspace.find({ ownerId }).lean(),
    Project.find({ ownerId }).lean(),
    Paper.find({ ownerId }).select('-pdfData').lean(),
    Analysis.find({ ownerId }).lean(),
    AiFeatureResult.find({ ownerId }).lean(),
    Question.find({ ownerId }).lean(),
    Report.find({ ownerId }).lean(),
    ResearchNotebook.find({ ownerId }).lean(),
    LiteratureReviewDocument.find({ ownerId }).lean(),
    ResearchGap.find({ ownerId }).lean(),
    Citation.find({ ownerId }).lean(),
    Annotation.find({ ownerId }).lean(),
    KnowledgeNode.find({ ownerId }).lean(),
    KnowledgeEdge.find({ ownerId }).lean(),
    LiteratureReview.find({ ownerId }).lean(),
    Notification.find({ ownerId }).lean(),
  ]);
  if (!user) return res.status(404).json({ error: 'Account not found.' });
  return res.json({
    exportedAt: new Date().toISOString(),
    account: user,
    data: { workspaces, projects, papers, analyses, aiFeatureResults, questions, reports,
      notebooks, literatureReviewDocuments, researchGaps, citations, annotations,
      knowledgeNodes, knowledgeEdges, literatureReviews, notifications },
  });
}));

router.delete('/auth/account', requireDatabase, authenticate, heavyLimiter, wrap(async (req, res) => {
  const body = z.object({ currentPassword: z.string().min(1).max(128), confirmation: z.literal('DELETE') }).parse(req.body);
  const user = await User.findById(req.userId).select('+passwordHash').exec();
  if (!user) return res.status(404).json({ error: 'Account not found.' });
  if (!await bcrypt.compare(body.currentPassword, user.passwordHash)) {
    return res.status(400).json({ error: 'The password is incorrect. Your account was not deleted.' });
  }

  const ownerId = user._id;
  await Promise.all([
    Workspace.deleteMany({ ownerId }), Project.deleteMany({ ownerId }), Paper.deleteMany({ ownerId }),
    Analysis.deleteMany({ ownerId }), AiFeatureResult.deleteMany({ ownerId }), Question.deleteMany({ ownerId }),
    Report.deleteMany({ ownerId }), ResearchNotebook.deleteMany({ ownerId }),
    LiteratureReviewDocument.deleteMany({ ownerId }), ResearchGap.deleteMany({ ownerId }),
    Citation.deleteMany({ ownerId }), Annotation.deleteMany({ ownerId }), KnowledgeNode.deleteMany({ ownerId }),
    KnowledgeEdge.deleteMany({ ownerId }), LiteratureReview.deleteMany({ ownerId }), Notification.deleteMany({ ownerId }),
  ]);
  await User.deleteOne({ _id: ownerId }).exec();
  return res.json({ deleted: true });
}));

router.get('/auth/profile', requireDatabase, authenticate, wrap(async (req, res) => {
  const workspace = await loadWorkspaceProfile(req.userId!, req.workspaceId!);
  if (!workspace) return res.status(404).json({ error: 'Workspace not found.' });
  const scope = { ownerId: req.userId, workspaceId: req.workspaceId };
  const [papers, projects, analyses, paperNotes, notebookNotes, comparisons] = await Promise.all([
    Paper.countDocuments(scope),
    Project.countDocuments(scope),
    Analysis.countDocuments(scope),
    Paper.countDocuments({ ...scope, notes: { $exists: true, $nin: ['', null] } }),
    ResearchNotebook.countDocuments({ ...scope, sections: { $elemMatch: { content: { $exists: true, $nin: ['', null] } } } }),
    AiFeatureResult.countDocuments({ ...scope, feature: 'literature-comparison' }),
  ]);
  return res.json({
    profile: publicWorkspaceProfile(workspace),
    activity: { papers, projects, analyses, notes: paperNotes + notebookNotes, comparisons },
  });
}));

router.put('/auth/profile', requireDatabase, authenticate, wrap(async (req, res) => {
  const parsed = profileSchema.parse(req.body);
  const workspace = await loadWorkspaceProfile(req.userId!, req.workspaceId!);
  if (!workspace) return res.status(404).json({ error: 'Workspace not found.' });

  const profileUpdates: Record<string, unknown> = { profileInitialized: true };
  if (parsed.name !== undefined) profileUpdates['profile.name'] = parsed.name;
  const profileFields = [
    'headline', 'institution', 'bio', 'country', 'city', 'personalWebsite', 'faculty', 'department',
    'degreeProgram', 'specialization', 'academicLevel', 'enrollmentYear', 'expectedGraduationYear',
    'researchDomain', 'currentResearchFocus', 'personalInterests', 'researchInterests', 'researchKeywords',
    'researchMethodologies', 'researchObjectives',
  ] as const;
  for (const field of profileFields) {
    if (parsed[field] !== undefined) profileUpdates[`profile.${field}`] = parsed[field];
  }
  if (parsed.academicLinks) {
    for (const [key, value] of Object.entries(parsed.academicLinks)) {
      if (value !== undefined) profileUpdates[`profile.academicLinks.${key}`] = value;
    }
  }
  if (parsed.profilePreferences) {
    for (const [key, value] of Object.entries(parsed.profilePreferences)) {
      if (value !== undefined) profileUpdates[`profile.profilePreferences.${key}`] = value;
    }
  }
  const updatedWorkspace = await Workspace.findOneAndUpdate(
    { _id: workspace._id, ownerId: req.userId },
    { $set: profileUpdates },
    { new: true, runValidators: true },
  ).exec();
  const user = parsed.preferences
    ? await User.findByIdAndUpdate(req.userId, { $set: { preferences: parsed.preferences } }, { new: true, runValidators: true })
    : await User.findById(req.userId);

  return user && updatedWorkspace
    ? res.json({ user: publicUser(user), profile: publicWorkspaceProfile(updatedWorkspace) })
    : res.status(404).json({ error: 'Account or workspace not found.' });
}));

router.post('/auth/avatar', requireDatabase, authenticate, avatarUpload.single('avatar'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Upload a JPG, PNG, or WebP image up to 10 MB.' });
  const workspace = await loadWorkspaceProfile(req.userId!, req.workspaceId!);
  if (!workspace) return res.status(404).json({ error: 'Workspace not found.' });
  const updatedWorkspace = await Workspace.findOneAndUpdate(
    { _id: workspace._id, ownerId: req.userId },
    { $set: { 'profile.avatar': { data: req.file.buffer, contentType: req.file.mimetype, updatedAt: new Date() }, profileInitialized: true } },
    { new: true, runValidators: true },
  ).exec();
  const user = await User.findById(req.userId);
  return user && updatedWorkspace
    ? res.json({ user: publicUser(user), profile: publicWorkspaceProfile(updatedWorkspace) })
    : res.status(404).json({ error: 'Account or workspace not found.' });
}));

router.get('/auth/avatar', requireDatabase, authenticate, wrap(async (req, res) => {
  const workspace = await loadWorkspaceProfile(req.userId!, req.workspaceId!, true);
  if (!workspace?.profile?.avatar?.data) return res.status(404).end();
  res.setHeader('Content-Type', workspace.profile.avatar.contentType || 'application/octet-stream');
  res.setHeader('Cache-Control', 'private, max-age=300');
  return res.send(workspace.profile.avatar.data);
}));

router.post('/auth/forgot-password', requireDatabase, heavyLimiter, wrap(async (req, res) => {
  const email = z.string().email().max(254).transform((value) => value.toLowerCase().trim()).parse(req.body.email);
  const user = await User.findOne({ email });
  if (user) {
    const code = String(randomInt(100000, 1000000));
    user.resetTokenHash = resetCodeHash(email, code);
    user.resetTokenExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
    await user.save();
    try {
      await sendPasswordResetCode({ to: email, code, recipientName: user.name });
    } catch (error) {
      user.resetTokenHash = undefined;
      user.resetTokenExpiresAt = undefined;
      await user.save();
      throw error;
    }
  }
  return res.json({ message: 'If an account exists for that email, a 6-digit verification code has been sent.' });
}));

router.post('/auth/verify-reset-code', requireDatabase, heavyLimiter, wrap(async (req, res) => {
  const body = z.object({
    email: z.string().email().max(254),
    code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit verification code.'),
  }).parse(req.body);
  const user = await User.findOne({
    email: body.email.toLowerCase().trim(),
    resetTokenHash: resetCodeHash(body.email, body.code),
    resetTokenExpiresAt: { $gt: new Date() },
  }).select('_id').lean();
  if (!user) return res.status(400).json({ error: 'The verification code is invalid or expired.' });
  return res.json({ valid: true });
}));

router.post('/auth/reset-password', requireDatabase, heavyLimiter, wrap(async (req, res) => {
  const body = z.object({
    email: z.string().email().max(254),
    code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit verification code.').optional(),
    token: z.string().length(64).regex(/^[a-f0-9]+$/).optional(),
    password: passwordSchema,
  }).refine((data) => Boolean(data.code || data.token), {
    message: 'Enter the 6-digit verification code.',
  }).parse(req.body);

  const normalizedEmail = body.email.toLowerCase().trim();
  const expectedHash = body.code ? resetCodeHash(normalizedEmail, body.code) : tokenHash(body.token!);
  const user = await User.findOne({
    email: normalizedEmail,
    resetTokenHash: expectedHash,
    resetTokenExpiresAt: { $gt: new Date() },
  }).select('+resetTokenHash +resetTokenExpiresAt');

  if (!user) return res.status(400).json({ error: 'The verification code is invalid or expired.' });
  user.passwordHash = await bcrypt.hash(body.password, 12);
  user.resetTokenHash = undefined;
  user.resetTokenExpiresAt = undefined;
  await user.save();
  return res.json({ message: 'Password reset successfully. You can sign in now.' });
}));

// Administrator-only account overview. All authorization is enforced server-side.
router.get('/admin/users', requireDatabase, authenticate, requireAdmin, wrap(async (_req, res) => {
  const users = await User.find()
    .select('name email role createdAt isBanned bannedAt banReason kickedOutAt reports')
    .sort({ createdAt: -1 })
    .lean();
  return res.json({ users });
}));

const banUserSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

const reportUserSchema = z.object({
  reason: z.string().trim().min(3, 'Provide a clear reason for the report.').max(500),
  severity: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
});

router.post('/admin/users/:userId/ban', requireDatabase, authenticate, requireAdmin, wrap(async (req, res) => {
  const { userId } = req.params;
  if (!/^[a-f\d]{24}$/i.test(userId)) {
    return res.status(400).json({ error: 'Invalid user identifier.' });
  }
  if (String(req.userId) === userId) {
    return res.status(400).json({ error: 'You cannot ban your own administrator account.' });
  }
  const parsed = banUserSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid ban payload.' });
  }
  const target = (await User.findById(userId)) as any;
  if (!target) {
    return res.status(404).json({ error: 'User not found.' });
  }
  if (target.role === 'admin') {
    return res.status(403).json({ error: 'Administrator accounts cannot be banned here.' });
  }
  target.isBanned = true;
  target.bannedAt = new Date();
  target.banReason = parsed.data.reason?.trim() || 'Violated platform guidelines.';
  target.bannedBy = req.userId;
  target.kickedOutAt = new Date();
  target.tokenVersion = Number(target.tokenVersion ?? 0) + 1;
  await target.save();

  return res.json({
    ok: true,
    message: `${target.name} has been permanently banned and signed out.`,
    user: {
      _id: String(target._id),
      isBanned: true,
      bannedAt: target.bannedAt,
      banReason: target.banReason,
      kickedOutAt: target.kickedOutAt,
    },
  });
}));

router.post('/admin/users/:userId/unban', requireDatabase, authenticate, requireAdmin, wrap(async (req, res) => {
  const { userId } = req.params;
  if (!/^[a-f\d]{24}$/i.test(userId)) {
    return res.status(400).json({ error: 'Invalid user identifier.' });
  }
  const target = (await User.findById(userId)) as any;
  if (!target) {
    return res.status(404).json({ error: 'User not found.' });
  }
  target.isBanned = false;
  target.bannedAt = null;
  target.banReason = '';
  target.bannedBy = null;
  await target.save();

  return res.json({
    ok: true,
    message: `${target.name} has been unbanned.`,
    user: {
      _id: String(target._id),
      isBanned: false,
      bannedAt: null,
      banReason: '',
    },
  });
}));

router.post('/admin/users/:userId/kick', requireDatabase, authenticate, requireAdmin, wrap(async (req, res) => {
  const { userId } = req.params;
  if (!/^[a-f\d]{24}$/i.test(userId)) {
    return res.status(400).json({ error: 'Invalid user identifier.' });
  }
  if (String(req.userId) === userId) {
    return res.status(400).json({ error: 'You cannot kick out your own administrator session.' });
  }
  const target = (await User.findById(userId)) as any;
  if (!target) {
    return res.status(404).json({ error: 'User not found.' });
  }
  target.tokenVersion = Number(target.tokenVersion ?? 0) + 1;
  target.kickedOutAt = new Date();
  await target.save();

  return res.json({
    ok: true,
    message: `${target.name} has been kicked out from all active sessions.`,
    user: {
      _id: String(target._id),
      kickedOutAt: target.kickedOutAt,
    },
  });
}));

router.post('/admin/users/:userId/report', requireDatabase, authenticate, requireAdmin, wrap(async (req, res) => {
  const { userId } = req.params;
  if (!/^[a-f\d]{24}$/i.test(userId)) {
    return res.status(400).json({ error: 'Invalid user identifier.' });
  }
  if (String(req.userId) === userId) {
    return res.status(400).json({ error: 'You cannot report your own account.' });
  }
  const parsed = reportUserSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid report payload.' });
  }
  const [target, admin] = await Promise.all([
    User.findById(userId) as Promise<any>,
    User.findById(req.userId).select('email').lean() as Promise<{ email?: string } | null>,
  ]);
  if (!target) {
    return res.status(404).json({ error: 'User not found.' });
  }
  const entry = {
    reason: parsed.data.reason,
    severity: parsed.data.severity,
    reportedBy: req.userId,
    reportedByEmail: admin?.email || '',
    createdAt: new Date(),
  };
  target.reports = Array.isArray(target.reports) ? [...target.reports, entry] : [entry];
  await target.save();

  return res.status(201).json({
    ok: true,
    message: `Report filed against ${target.name}.`,
    reports: target.reports,
  });
}));

router.get('/admin/stats', requireDatabase, authenticate, requireAdmin, wrap(async (_req, res) => {
  const [users, projects, papers] = await Promise.all([User.countDocuments(), Project.countDocuments(), Paper.countDocuments()]);
  return res.json({ users, projects, papers });
}));

router.post('/telemetry/visit', requireDatabase, authenticate, wrap(async (req, res) => {
  const section = z.string().trim().min(1).max(80).parse(req.body?.section || 'Overview');
  await TelemetryEvent.create({ userId: req.userId, type: 'section_visit', section });
  return res.status(201).json({ ok: true });
}));

router.get('/admin/analytics', requireDatabase, authenticate, requireAdmin, wrap(async (_req, res) => {
  const now = new Date();
  const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const sixMonthsAgo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));

  const [
    totalUsers,
    newUsersThisMonth,
    totalProjects,
    totalPapers,
    totalAnalyses,
    totalGaps,
    totalQuestions,
    totalReports,
    totalNotebooks,
    totalSectionVisits,
    activeUserIds,
    roleAgg,
    sourceAgg,
    sectionAgg,
    monthlyUsersAgg,
    monthlyVisitsAgg,
    monthlyPapersAgg,
    monthlyAnalysesAgg,
    recentUsers,
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ createdAt: { $gte: startOfMonth } }),
    Project.countDocuments(),
    Paper.countDocuments(),
    Analysis.countDocuments(),
    ResearchGap.countDocuments(),
    Question.countDocuments(),
    Report.countDocuments(),
    ResearchNotebook.countDocuments(),
    TelemetryEvent.countDocuments({ type: 'section_visit' }),
    TelemetryEvent.distinct('userId', { createdAt: { $gte: thirtyDaysAgo } }),
    User.aggregate([{ $group: { _id: { $ifNull: ['$role', 'researcher'] }, count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
    Paper.aggregate([{ $group: { _id: { $ifNull: ['$source', 'Unknown'] }, count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 10 }]),
    TelemetryEvent.aggregate([
      { $match: { type: 'section_visit' } },
      { $group: { _id: '$section', visits: { $sum: 1 }, uniqueUsers: { $addToSet: '$userId' } } },
      { $project: { section: '$_id', visits: 1, uniqueUsers: { $size: '$uniqueUsers' } } },
      { $sort: { visits: -1 } },
      { $limit: 12 },
    ]),
    User.aggregate([
      { $match: { createdAt: { $gte: sixMonthsAgo } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, count: { $sum: 1 } } },
    ]),
    TelemetryEvent.aggregate([
      { $match: { type: 'section_visit', createdAt: { $gte: sixMonthsAgo } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, count: { $sum: 1 } } },
    ]),
    Paper.aggregate([
      { $match: { createdAt: { $gte: sixMonthsAgo } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, count: { $sum: 1 } } },
    ]),
    Analysis.aggregate([
      { $match: { createdAt: { $gte: sixMonthsAgo } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, count: { $sum: 1 } } },
    ]),
    User.find().select('name email role createdAt isBanned bannedAt banReason kickedOutAt reports').sort({ createdAt: -1 }).limit(100).lean(),
  ]);

  const mapByMonth = (rows: Array<{ _id: string; count: number }>) =>
    new Map(rows.map((r) => [r._id, r.count]));
  const uMap = mapByMonth(monthlyUsersAgg);
  const vMap = mapByMonth(monthlyVisitsAgg);
  const pMap = mapByMonth(monthlyPapersAgg);
  const aMap = mapByMonth(monthlyAnalysesAgg);

  const monthlyPopularity = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (5 - i), 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
    return {
      month: key,
      label,
      signups: uMap.get(key) ?? 0,
      visits: vMap.get(key) ?? 0,
      papers: pMap.get(key) ?? 0,
      analyses: aMap.get(key) ?? 0,
    };
  });

  return res.json({
    overview: {
      totalUsers,
      newUsersThisMonth,
      activeUsers30d: activeUserIds.length,
      totalProjects,
      totalPapers,
      totalAnalyses,
      totalGaps,
      totalQuestions,
      totalReports,
      totalSectionVisits,
    },
    monthlyPopularity,
    topSections: sectionAgg.map((row: any) => ({
      section: row.section || 'Overview',
      visits: row.visits || 0,
      uniqueUsers: row.uniqueUsers || 0,
    })),
    classifications: {
      userRoles: roleAgg.map((r: any) => ({ role: String(r._id || 'researcher'), count: r.count })),
      paperSources: sourceAgg.map((s: any) => ({ source: String(s._id || 'Unknown'), count: s.count })),
      moduleUsage: [
        { module: 'Saved Papers', count: totalPapers },
        { module: 'Paper Analyses', count: totalAnalyses },
        { module: 'Research Gaps', count: totalGaps },
        { module: 'Questions', count: totalQuestions },
        { module: 'Reports', count: totalReports },
        { module: 'Notebooks', count: totalNotebooks },
      ],
    },
    recentUsers,
  });
}));

// Workspaces are private to the account owner. Teams and invitations are not enabled.
router.get('/workspaces', requireDatabase, authenticate, wrap(async (req, res) => {
  const items = await Workspace.find({ ownerId: req.userId }).select('-profile.avatar.data').sort({ isDefault: -1, createdAt: 1 }).lean();
  return res.json({ items, activeWorkspaceId: req.workspaceId });
}));
router.post('/workspaces', requireDatabase, authenticate, wrap(async (req, res) => {
  const parsed = workspaceSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Enter a workspace name.' });
  return res.status(201).json(await createWorkspace(req.userId!, parsed.data.name));
}));
router.put('/workspaces/:id', requireDatabase, authenticate, wrap(async (req, res) => {
  const parsed = workspaceSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Enter a workspace name.' });
  return res.json(await renameWorkspace(req.userId!, req.params.id, parsed.data.name));
}));
router.delete('/workspaces/:id', requireDatabase, authenticate, wrap(async (req, res) =>
  res.json(await deleteWorkspace(req.userId!, req.params.id))));

const milestoneIds = [
  'topic-selection',
  'literature-collection',
  'literature-review',
  'gap-identification',
  'methodology-development',
  'research-completion',
] as const;

const researchProgressPayloadSchema = z.object({
  milestones: z.array(
    z.object({
      id: z.enum(milestoneIds),
      status: z.enum(['upcoming', 'in_progress', 'completed']),
    }).strict(),
  ).min(1).max(6),
}).strict();

router.get('/workspaces/:id/research-progress', requireDatabase, authenticate, wrap(async (req, res) => {
  const workspaceId = projectIdSchema.parse(req.params.id);
  const workspace = await Workspace.findOne({ _id: workspaceId, ownerId: req.userId })
    .select('researchProgress')
    .lean<{ researchProgress?: Array<{ id: string; status: string; updatedAt?: Date }> }>();
  if (!workspace) return res.status(404).json({ error: 'Workspace not found.' });
  return res.json({ milestones: Array.isArray(workspace.researchProgress) ? workspace.researchProgress : [] });
}));

router.put('/workspaces/:id/research-progress', requireDatabase, authenticate, wrap(async (req, res) => {
  const workspaceId = projectIdSchema.parse(req.params.id);
  const parsed = researchProgressPayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid research progress payload.' });
  }
  const now = new Date();
  const deduped = new Map<string, { id: string; status: string; updatedAt: Date }>();
  for (const item of parsed.data.milestones) {
    deduped.set(item.id, { id: item.id, status: item.status, updatedAt: now });
  }
  const ordered = milestoneIds
    .filter((id) => deduped.has(id))
    .map((id) => deduped.get(id)!);
  const updated = await Workspace.findOneAndUpdate(
    { _id: workspaceId, ownerId: req.userId },
    { $set: { researchProgress: ordered } },
    { new: true, projection: { researchProgress: 1 } },
  ).lean<{ researchProgress?: Array<{ id: string; status: string; updatedAt?: Date }> }>();
  if (!updated) return res.status(404).json({ error: 'Workspace not found.' });
  return res.json({ milestones: updated.researchProgress || [] });
}));

// Projects
router.get('/projects', requireDatabase, authenticate, wrap(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const items = await Project.find({ ownerId: req.userId, workspaceId: req.workspaceId }).sort({ createdAt: -1 }).skip((page - 1) * 20).limit(20);
  return res.json({ items, page });
}));
router.post('/projects', requireDatabase, authenticate, wrap(async (req, res) =>
  res.status(201).json(await Project.create({ ...projectSchema.parse(req.body), workspaceId: req.workspaceId, ownerId: req.userId }))));
router.get('/projects/:id', requireDatabase, authenticate, wrap(async (req, res) => {
  const projectId = projectIdSchema.parse(req.params.id);
  const item = await Project.findOne({ _id: projectId, ownerId: req.userId, workspaceId: req.workspaceId });
  return item ? res.json(item) : res.status(404).json({ error: 'Project not found.' });
}));
router.get('/projects/:id/notebook', requireDatabase, authenticate, wrap(async (req, res) => {
  const projectId = projectIdSchema.parse(req.params.id);
  const filter = { _id: projectId, ownerId: req.userId, workspaceId: req.workspaceId };
  if (!await Project.exists(filter)) return res.status(404).json({ error: 'Project not found.' });
  const notebook = await ResearchNotebook.findOneAndUpdate(
    { projectId, ownerId: req.userId, workspaceId: req.workspaceId },
    { $setOnInsert: { sections: defaultResearchNotebookSections, citationStyle: 'APA', version: 0 } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  return res.json(notebook);
}));
router.get('/projects/:id/literature-review', requireDatabase, authenticate, wrap(async (req, res) => {
  const projectId = projectIdSchema.parse(req.params.id);
  const filter = { _id: projectId, ownerId: req.userId, workspaceId: req.workspaceId };
  const project = await Project.findOne(filter).select('title').lean<{ title: string }>();
  if (!project) return res.status(404).json({ error: 'Project not found.' });
  const selectedPaperIds = await Paper.find({ projectId, ownerId: req.userId, workspaceId: req.workspaceId })
    .select('_id').limit(100).lean().then((items) => items.map((item) => item._id));
  const document = await LiteratureReviewDocument.findOneAndUpdate(
    { projectId, ownerId: req.userId, workspaceId: req.workspaceId },
    { $setOnInsert: {
      title: `Literature Review: ${project.title}`,
      sections: initialLiteratureReviewSections,
      selectedPaperIds,
      revision: 0,
      notes: '',
    } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  ).select('-history');
  return res.json(document);
}));
router.put('/projects/:id/literature-review', requireDatabase, authenticate, wrap(async (req, res) => {
  const projectId = projectIdSchema.parse(req.params.id);
  const filter = { projectId, ownerId: req.userId, workspaceId: req.workspaceId };
  if (!await Project.exists({ _id: projectId, ownerId: req.userId, workspaceId: req.workspaceId })) {
    return res.status(404).json({ error: 'Project not found.' });
  }
  const parsed = literatureReviewPayloadSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid literature review.' });
  const { revision, ...changes } = parsed.data;
  const sourceCount = await Paper.countDocuments({ _id: { $in: changes.selectedPaperIds }, ownerId: req.userId, workspaceId: req.workspaceId });
  if (sourceCount !== changes.selectedPaperIds.length) return res.status(400).json({ error: 'One or more selected sources are unavailable in this workspace.' });
  const currentReview = await LiteratureReviewDocument.findOne(filter).select('revision analyses').lean();
  if (!currentReview) return res.status(409).json({ error: 'Open the literature review before saving.' });
  if (currentReview.revision !== revision) {
    const latest = await LiteratureReviewDocument.findOne(filter).select('-history').lean();
    return res.status(409).json({ error: 'This review changed in another session. Reload the latest version before continuing.', document: latest });
  }
  const evidenceError = await validateLiteratureEvidence(
    changes.analyses,
    currentReview.analyses || [],
    changes.selectedPaperIds,
    req.userId!,
    req.workspaceId!,
  );
  if (evidenceError) return res.status(400).json({ error: evidenceError });
  const document = await LiteratureReviewDocument.findOneAndUpdate(
    { ...filter, revision },
    { $set: changes, $inc: { revision: 1 } },
    { new: true, runValidators: true },
  ).select('-history');
  if (document) return res.json(document);
  const current = await LiteratureReviewDocument.findOne(filter).select('-history').lean();
  if (!current) return res.status(409).json({ error: 'Open the literature review before saving.' });
  return res.status(409).json({ error: 'This review changed in another session. Reload the latest version before continuing.', document: current });
}));
router.post('/projects/:id/literature-review/versions', requireDatabase, authenticate, wrap(async (req, res) => {
  const projectId = projectIdSchema.parse(req.params.id);
  const filter = { projectId, ownerId: req.userId, workspaceId: req.workspaceId };
  const parsed = literatureReviewPayloadSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid literature review.' });
  const { revision, ...changes } = parsed.data;
  const sourceCount = await Paper.countDocuments({ _id: { $in: changes.selectedPaperIds }, ownerId: req.userId, workspaceId: req.workspaceId });
  if (sourceCount !== changes.selectedPaperIds.length) return res.status(400).json({ error: 'One or more selected sources are unavailable in this workspace.' });
  const currentReview = await LiteratureReviewDocument.findOne(filter).select('revision analyses').lean();
  if (!currentReview) return res.status(409).json({ error: 'Open the literature review before saving a version.' });
  if (currentReview.revision !== revision) {
    const latest = await LiteratureReviewDocument.findOne(filter).select('-history').lean();
    return res.status(409).json({ error: 'This review changed in another session. Reload the latest version before saving a version.', document: latest });
  }
  const evidenceError = await validateLiteratureEvidence(
    changes.analyses,
    currentReview.analyses || [],
    changes.selectedPaperIds,
    req.userId!,
    req.workspaceId!,
  );
  if (evidenceError) return res.status(400).json({ error: evidenceError });
  const savedAt = new Date();
  const snapshot = {
    ...changes,
    themes: changes.themes || [],
    analyses: changes.analyses || [],
    revision: revision + 1,
    savedAt,
  };
  const document = await LiteratureReviewDocument.findOneAndUpdate(
    { ...filter, revision },
    {
      $set: changes,
      $inc: { revision: 1 },
      $push: { history: { $each: [snapshot], $slice: -20 } },
    },
    { new: true, runValidators: true },
  ).select('-history');
  if (document) return res.status(201).json({ document, version: { revision: revision + 1, title: changes.title, savedAt } });
  const current = await LiteratureReviewDocument.findOne(filter).select('-history').lean();
  if (!current) return res.status(409).json({ error: 'Open the literature review before saving a version.' });
  return res.status(409).json({ error: 'This review changed in another session. Reload the latest version before saving a version.', document: current });
}));
router.get('/projects/:id/literature-review/versions', requireDatabase, authenticate, wrap(async (req, res) => {
  const projectId = projectIdSchema.parse(req.params.id);
  const document = await LiteratureReviewDocument.findOne({
    projectId, ownerId: req.userId, workspaceId: req.workspaceId,
  }).select('history').lean();
  return document ? res.json({
    items: [...document.history].sort((a, b) => b.revision - a.revision)
      .map(({ revision, title, savedAt }) => ({ revision, title, savedAt })),
  }) : res.status(404).json({ error: 'Literature review not found.' });
}));
router.post('/projects/:id/literature-review/versions/:revision/restore', requireDatabase, authenticate, wrap(async (req, res) => {
  const projectId = projectIdSchema.parse(req.params.id);
  const targetRevision = z.coerce.number().int().min(0).parse(req.params.revision);
  const { currentRevision } = literatureReviewRestoreSchema.parse(req.body);
  const filter = { projectId, ownerId: req.userId, workspaceId: req.workspaceId };
  const current = await LiteratureReviewDocument.findOne({ ...filter, revision: currentRevision });
  if (!current) {
    const latest = await LiteratureReviewDocument.findOne(filter).select('-history').lean();
    return latest
      ? res.status(409).json({ error: 'This review changed in another session. Reload before restoring.', document: latest })
      : res.status(404).json({ error: 'Literature review not found.' });
  }
  const snapshot = current.history.find((item) => item.revision === targetRevision);
  if (!snapshot) return res.status(404).json({ error: 'Saved review version not found.' });
  const savedAt = new Date();
  const previous = {
    revision: current.revision,
    title: current.title,
    sections: current.sections,
    selectedPaperIds: current.selectedPaperIds,
    notes: current.notes,
    themes: current.themes || [],
    analyses: current.analyses || [],
    savedAt,
  };
  const restored = await LiteratureReviewDocument.findOneAndUpdate(
    { ...filter, revision: currentRevision },
    {
      $set: {
        title: snapshot.title,
        sections: snapshot.sections,
        selectedPaperIds: snapshot.selectedPaperIds,
        notes: snapshot.notes,
        themes: snapshot.themes || [],
        analyses: snapshot.analyses || [],
      },
      $inc: { revision: 1 },
      $push: { history: { $each: [previous], $slice: -20 } },
    },
    { new: true, runValidators: true },
  ).select('-history');
  return restored ? res.json(restored) : res.status(409).json({ error: 'This review changed before the version could be restored.' });
}));
router.put('/projects/:id/notebook', requireDatabase, authenticate, wrap(async (req, res) => {
  const projectId = projectIdSchema.parse(req.params.id);
  const filter = { projectId, ownerId: req.userId, workspaceId: req.workspaceId };
  if (!await Project.exists({ _id: projectId, ownerId: req.userId, workspaceId: req.workspaceId })) {
    return res.status(404).json({ error: 'Project not found.' });
  }
  const parsed = researchNotebookSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid notebook content.' });
  const { version, ...changes } = parsed.data;
  const notebook = await ResearchNotebook.findOneAndUpdate(
    { ...filter, version },
    { $set: changes, $inc: { version: 1 } },
    { new: true, runValidators: true },
  );
  if (notebook) return res.json(notebook);
  const current = await ResearchNotebook.findOne(filter).lean();
  if (!current) return res.status(409).json({ error: 'Open the notebook before saving your changes.' });
  return res.status(409).json({ error: 'This notebook changed in another session. Reload the latest version before continuing.', notebook: current });
}));
router.put('/projects/:id', requireDatabase, authenticate, wrap(async (req, res) => {
  const item = await Project.findOneAndUpdate(
    { _id: req.params.id, ownerId: req.userId, workspaceId: req.workspaceId }, projectSchema.partial().parse(req.body),
    { new: true, runValidators: true },
  );
  return item ? res.json(item) : res.status(404).json({ error: 'Project not found.' });
}));
router.delete('/projects/:id', requireDatabase, authenticate, wrap(async (req, res) => {
  return res.json(await deleteResearchProject(req.userId!, req.workspaceId!, req.params.id));
}));

// OpenAlex returns abstracts as an inverted index; rebuild the text by word position.
function abstractFromIndex(index: Record<string, number[]> | null | undefined): string {
  if (!index) return '';
  const words: string[] = [];
  for (const [word, positions] of Object.entries(index)) for (const position of positions) words[position] = word;
  return words.join(' ');
}

// Keep /search before /:id so it is handled as a fixed route.
router.get('/papers/search', wrap(async (req, res) => {
  const parsed = searchPapersQuery.parse(req.query);
  if (![parsed.q, parsed.title, parsed.keywords, parsed.author].some((v) => v?.trim())) return res.status(400).json({ error: 'Enter a topic, title, keywords or an author.' });
  const searchParams = {
    ...parsed,
    q: [parsed.q, parsed.title].filter(Boolean).join(' '),
    openAccess: parsed.openAccess === 'true',
    topPublished: parsed.topPublished === 'true',
  };
  const result = parsed.provider === 'all'
    ? await searchAllProviders(searchParams)
    : await searchProvider(parsed.provider as Provider, searchParams);
  const verifiedResults = await enrichAndVerifyPdfAvailability(result.results);
  return res.json({ provider: parsed.provider, ...result, results: verifiedResults });
}));
router.get('/papers/recent', wrap(async (req, res) => {
  const { days, perPage, page } = z.object({
    days: z.coerce.number().int().min(1).max(7).default(1),
    perPage: z.coerce.number().int().min(1).max(25).default(20),
    page: z.coerce.number().int().min(1).max(20).default(1),
  }).parse(req.query);
  const today = new Date();
  const toDate = today.toISOString().slice(0, 10);
  const fromDate = new Date(Date.UTC(
    today.getUTCFullYear(),
    today.getUTCMonth(),
    today.getUTCDate() - days + 1,
  )).toISOString().slice(0, 10);
  const providerResults = await Promise.allSettled([
    searchRecentOpenAlex(fromDate, toDate, perPage, page, 'top'),
    searchRecentCrossref(fromDate, toDate, perPage, page, 'top'),
    ...(['semanticscholar', 'pubmed', 'core', 'arxiv', 'doaj'] as const).map((provider) =>
      searchProvider(provider, {
        q: 'research',
        yearFrom: Number(fromDate.slice(0, 4)),
        yearTo: Number(toDate.slice(0, 4)),
        page,
        perPage,
        sortBy: 'citations',
        topPublished: true,
      }).then((result) => ({
        results: result.results.filter((paper) => {
          if (paper.publicationYear && (paper.publicationYear < Number(fromDate.slice(0, 4)) || paper.publicationYear > Number(toDate.slice(0, 4)))) return false;
          if (paper.publicationDate && /^\d{4}-\d{2}-\d{2}$/.test(paper.publicationDate)) {
            return paper.publicationDate >= fromDate && paper.publicationDate <= toDate;
          }
          return true;
        }),
        total: result.total,
        provider: provider === 'semanticscholar' ? 'Semantic Scholar'
          : provider === 'pubmed' ? 'PubMed'
          : provider === 'core' ? 'CORE'
          : provider === 'arxiv' ? 'arXiv'
          : 'DOAJ',
      })),
    ),
  ]);
  const available = providerResults.flatMap((result) => result.status === 'fulfilled' ? [result.value] : []);
  if (!available.length) {
    return res.status(502).json({ error: 'Recent publication feeds are temporarily unavailable. Try again shortly.' });
  }

  const unique = new Map<string, (typeof available)[number]['results'][number]>();
  for (const provider of available) {
    for (const paper of provider.results) {
      const key = paper.DOI?.toLowerCase().replace(/^https?:\/\/doi\.org\//, '')
        || paper.title.trim().toLowerCase();
      if (!unique.has(key)) unique.set(key, paper);
    }
  }
  const tierWeight = (tier?: string) => (tier === 'landmark' ? 3 : tier === 'high_impact' ? 2 : tier === 'peer_reviewed' ? 1 : 0);
  const rawResults = [...unique.values()]
    .sort((a, b) => {
      const tierDiff = tierWeight(b.impactTier) - tierWeight(a.impactTier);
      if (tierDiff !== 0) return tierDiff;
      const citeDiff = (b.citationCount ?? -1) - (a.citationCount ?? -1);
      if (citeDiff !== 0) return citeDiff;
      return (b.publicationDate || '').localeCompare(a.publicationDate || '');
    })
    .slice(0, perPage * available.length);
  const verifiedHead = await enrichAndVerifyPdfAvailability(rawResults.slice(0, 25));
  const results = [
    ...verifiedHead,
    ...rawResults.slice(25).map((paper) => ({ ...paper, pdfDownloadable: Boolean(paper.pdfUrl) })),
  ];
  const unavailable = providerResults.filter((result) => result.status === 'rejected').length;
  return res.json({
    results,
    page,
    hasMore: results.length > 0 && page < 20,
    fromDate,
    toDate,
    fetchedAt: new Date().toISOString(),
    sources: available.map((provider) => provider.provider),
    notes: [
      'Records are combined from OpenAlex, Semantic Scholar, PubMed, CORE, Crossref, arXiv, and DOAJ. Provider indexing can lag publication, and coverage is not a complete or instantaneous census of every paper.',
      'OpenAlex and Crossref use the selected date window. Semantic Scholar, PubMed, CORE, arXiv, and DOAJ are queried with the broad term “research”; results are year-filtered where year metadata is available because these integrations do not expose a consistent global date-window feed. Records without exact publication dates may be older than the selected day or week.',
      ...(unavailable ? [`${unavailable} academic source(s) were unavailable for this refresh.`] : []),
    ],
  });
}));
router.get('/papers/trends', wrap(async (req, res) => {
  const parsed = paperTrendsQuery.parse(req.query);
  const searchParams = {
    q: parsed.q,
    yearFrom: parsed.yearFrom,
    yearTo: parsed.yearTo,
    page: parsed.page,
    perPage: 25,
    sortBy: 'citations' as const,
    topPublished: true,
  };
  // Keep OpenAlex's grouped results for the full-series chart, while paper
  // cards are federated across the same provider adapters used by discovery.
  const [openAlexTrends, federated] = await Promise.all([
    parsed.page === 1
      ? getOpenAlexTrends(parsed.q, parsed.yearFrom, parsed.yearTo)
      : Promise.resolve({ total: 0, yearlyCounts: [], notes: [] as string[] }),
    searchAllProviders(searchParams),
  ]);
  const papers = federated.results
    .sort((a, b) => (b.citationCount ?? -1) - (a.citationCount ?? -1))
    .slice(0, 25);
  const verifiedPapers = await enrichAndVerifyPdfAvailability(papers);
  const sources = [...new Set(federated.results.map((paper) => paper.source))];
  return res.json({
    ...openAlexTrends,
    provider: 'Federated scholarly indexes',
    page: parsed.page,
    hasMore: verifiedPapers.length > 0 && parsed.page < 20,
    total: openAlexTrends.total,
    papers: verifiedPapers,
    sources,
    scholarSearchUrl: `https://scholar.google.com/scholar?${new URLSearchParams({ q: parsed.q, as_ylo: String(parsed.yearFrom), as_yhi: String(parsed.yearTo) })}`,
    notes: [
      ...federated.notes,
      'The publication activity chart and its exact yearly counts are from OpenAlex. Paper cards are merged across the API-enabled providers listed above; provider totals can overlap and are not a unique-work count.',
      'Google Scholar has no official public search API, so its records cannot be safely federated here. Use the Google Scholar link to run the same topic and year-range search there.',
      ...openAlexTrends.notes,
    ],
  });
}));
router.get('/papers/recommendations', wrap(async (req, res) => {
  const paperId = z.string().min(1).max(300).parse(req.query.paperId);
  return res.json({ provider: 'semanticscholar', ...await recommendSemanticScholar(paperId) });
}));
router.post('/papers/import', requireDatabase, authenticate, wrap(async (req, res) => {
  const { projectId, papers } = importBody.parse(req.body);
  if (!await Project.exists({ _id: projectId, ownerId: req.userId, workspaceId: req.workspaceId })) return res.status(404).json({ error: 'Project not found.' });
  let created = 0; let skipped = 0;
  for (const item of papers) {
    const match: Record<string, unknown> = { ownerId: req.userId, workspaceId: req.workspaceId, projectId };
    if (item.externalId) match.externalId = item.externalId;
    else if (item.DOI) match.doi = normalizeDoi(item.DOI);
    else match.title = item.title;
    const doi = normalizeDoi(item.DOI);
    const identityConditions: Record<string, unknown>[] = [];
    if (item.externalId) identityConditions.push({ externalId: item.externalId });
    if (doi) identityConditions.push({ doi: doiQuery(doi) });
    const duplicate = await Paper.exists(identityConditions.length
      ? { ownerId: req.userId, workspaceId: req.workspaceId, projectId, $or: identityConditions }
      : match);
    if (duplicate) { skipped += 1; continue; }
    const paper = await Paper.create({
      ...item, doi, ...metadataSeed(item.source, item.externalId, doi),
      isPreprint: item.paperType === 'preprint', projectId, workspaceId: req.workspaceId, ownerId: req.userId,
    });
    enqueuePaperEnrichment(String(req.userId), String(paper._id));
    created += 1;
  }
  return res.status(201).json({ created, skipped });
}));
router.post('/papers', requireDatabase, authenticate, wrap(async (req, res) => {
  const result = await savePaperForUser({
    userId: String(req.userId),
    workspaceId: String(req.workspaceId),
    rawPaper: (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>,
  });
  return res.status(result.alreadySaved ? 200 : 201).json(result);
}));
async function extractPdfDocumentData(buffer: Buffer, originalName: string, requestedTitle?: string) {
  let parser: PDFParseType | undefined;
  try {
    let rawText = '';
    let totalPages = 1;
    let info: Record<string, unknown> = {};
    let metadataText = '{}';

    try {
      parser = await createPdfParser(buffer);
      const parsed = await parser.getText();
      const pdfInfo = await parser.getInfo();
      info = (pdfInfo as unknown as { info?: Record<string, unknown>; metadata?: unknown }).info || {};
      metadataText = JSON.stringify({ info, metadata: (pdfInfo as unknown as { metadata?: unknown }).metadata });
      rawText = parsed.text.trim().slice(0, 500000);
      totalPages = parsed.total || 1;
    } catch (parseError) {
      console.warn('PDFParse failed on upload; falling back to Gemini PDF extraction.', parseError);
    }

    let extractedText = rawText;
    let ocrApplied = false;
    if (extractedText.length < 80) {
      const ocrText = await extractScannedPdfTextWithGemini(buffer);
      if (ocrText.length >= 80) {
        extractedText = ocrText;
        ocrApplied = true;
      }
    }
    if (!extractedText) return null;

    const metadataTitle = typeof info.Title === 'string' ? info.Title.trim() : '';
    const title = (String(requestedTitle || '').trim() || metadataTitle || originalName.replace(/\.pdf$/i, '')).slice(0, 500);
    const metadataAuthor = typeof info.Author === 'string' ? info.Author.trim() : '';
    const identifiers = extractPublicationIdentifiers([originalName, metadataText, extractedText].join('\n'));

    return {
      title,
      authors: metadataAuthor ? metadataAuthor.split(/\s*;\s*/).filter(Boolean).slice(0, 100) : [],
      extractedText,
      totalPages,
      ocrApplied,
      identifiers,
    };
  } finally {
    if (parser) await parser.destroy().catch(() => {});
  }
}

const chunkUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 4 * 1024 * 1024 } });

router.post('/papers/upload/chunk', requireDatabase, authenticate, chunkUpload.single('chunk'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Attach a PDF chunk.' });
  const uploadId = z.string().min(8).max(120).parse(req.body.uploadId);
  const chunkIndex = z.coerce.number().int().min(0).max(50).parse(req.body.chunkIndex);
  const totalChunks = z.coerce.number().int().min(1).max(50).parse(req.body.totalChunks);

  await PdfUploadChunk.findOneAndUpdate(
    { uploadId, ownerId: req.userId, chunkIndex },
    {
      uploadId,
      ownerId: req.userId,
      workspaceId: req.workspaceId,
      chunkIndex,
      totalChunks,
      data: req.file.buffer,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
    { upsert: true, new: true },
  );

  return res.status(200).json({ ok: true, uploadId, chunkIndex });
}));

const finalizeChunkedUploadSchema = z.object({
  uploadId: z.string().min(8).max(120),
  fileName: z.string().min(1).max(260),
  fileSize: z.number().int().positive().max(25 * 1024 * 1024),
  totalChunks: z.number().int().min(1).max(50),
  title: z.string().max(500).optional(),
  projectId: z.string().min(1).optional(),
});

router.post('/papers/upload/finalize', requireDatabase, authenticate, wrap(async (req, res) => {
  const data = finalizeChunkedUploadSchema.parse(req.body);
  if (!data.fileName.toLowerCase().endsWith('.pdf')) {
    return res.status(415).json({ error: 'Only PDF files are supported.' });
  }
  if (data.projectId && !await Project.exists({ _id: data.projectId, ownerId: req.userId, workspaceId: req.workspaceId })) {
    return res.status(404).json({ error: 'Project not found.' });
  }

  const existing = await Paper.findOne({
    ownerId: req.userId,
    workspaceId: req.workspaceId,
    uploadId: data.uploadId,
  }).lean() as any;
  if (existing) {
    const job = await ProcessingJob.findOne({ paperId: existing._id, userId: req.userId, jobType: 'pdf_pipeline' }).sort({ createdAt: -1 }).lean() as any;
    return res.status(200).json({
      paper: existing,
      ...(job ? { job } : {}),
      ocrPending: Boolean(job && !['COMPLETED', 'FAILED', 'CANCELLED'].includes(job.status)),
      deduplicated: true,
      characters: existing.extractedText?.length || 0,
      pages: existing.pageCount || 1,
      ocrApplied: false,
    });
  }

  const chunks = await PdfUploadChunk.find({
    uploadId: data.uploadId,
    ownerId: req.userId,
  }).sort({ chunkIndex: 1 }).lean() as any[];

  if (chunks.length !== data.totalChunks) {
    return res.status(400).json({
      error: `Upload incomplete (${chunks.length}/${data.totalChunks} chunks received). Please retry.`,
    });
  }

  const buffers = chunks.map((chunk) => Buffer.isBuffer(chunk.data) ? chunk.data : Buffer.from(chunk.data.buffer || chunk.data));
  const totalBytes = buffers.reduce((sum, buffer) => sum + buffer.length, 0);
  if (totalBytes !== data.fileSize) {
    return res.status(400).json({ error: 'Uploaded PDF size did not match the selected file. Please retry.' });
  }
  const fullBuffer = Buffer.concat(buffers);
  assertValidPdfBuffer(fullBuffer, PDF_LIMITS.maxSizeBytes);
  const storePdfBinary = fullBuffer.length <= 14 * 1024 * 1024;
  const fallbackTitle = (data.title || data.fileName.replace(/\.pdf$/i, '')).slice(0, 500);
  const paper = await Paper.create({
    title: fallbackTitle,
    authors: [],
    source: 'PDF upload',
    fileName: data.fileName,
    fileSize: fullBuffer.length,
    mimeType: 'application/pdf',
    storageProvider: 'mongodb',
    uploadId: data.uploadId,
    uploadStatus: 'uploaded',
    uploadedAt: new Date(),
    processingStatus: 'processing',
    metadataStatus: 'pending',
    metadataAttempts: 0,
    extractedText: '',
    ...(storePdfBinary ? { pdfData: fullBuffer } : {}),
    hasPdf: storePdfBinary,
    ...(data.projectId ? { projectId: data.projectId } : {}),
    workspaceId: req.workspaceId,
    ownerId: req.userId,
  });
  if (storePdfBinary) {
    await PdfUploadChunk.deleteMany({ uploadId: data.uploadId, ownerId: req.userId }).catch(() => {});
  }

  const { job } = await enqueuePaperJob({
    userId: String(req.userId),
    workspaceId: String(req.workspaceId),
    paperId: String(paper._id),
    fileId: data.fileName,
    jobType: 'pdf_pipeline',
  });
  return res.status(202).json({
    paper: paperUploadResponse(paper),
    job,
    ocrPending: true,
    extractionPending: true,
    characters: 0,
    pages: 1,
    ocrApplied: false,
  });
}));

router.post('/papers/upload/abort', requireDatabase, authenticate, wrap(async (req, res) => {
  const schema = z.object({
    uploadId: z.string().min(8).max(120),
    paperId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  });
  const data = schema.parse(req.body || {});
  const filter: Record<string, unknown> = {
    uploadId: data.uploadId,
    ownerId: req.userId,
    workspaceId: req.workspaceId,
    uploadStatus: { $in: ['pending_upload', 'uploading'] },
    ...(data.paperId ? { _id: data.paperId } : {}),
  };
  const pending = await Paper.findOneAndDelete(filter);
  if (pending && (pending as any).blobUrl) {
    await deleteBlobSafely((pending as any).blobUrl);
  }
  return res.json({ ok: true, cleaned: Boolean(pending) });
}));

// Durable Async Paper Analysis & Job Management Endpoints
router.post('/papers/:paperId/analyze', requireDatabase, authenticate, userAiLimit, wrap(async (req, res) => {
  const { paperId } = req.params;
  if (!/^[a-f\d]{24}$/i.test(paperId)) return res.status(400).json({ error: 'Invalid paper identifier.' });
  const paper = await Paper.findOne({ _id: paperId, ownerId: req.userId, workspaceId: req.workspaceId })
    .select('_id blobUrl blobPathname fileName extractedText abstract uploadStatus processingStatus hasPdf uploadId')
    .lean() as any;
  if (!paper) return res.status(404).json({ error: 'Paper not found.' });

  const body = z.object({
    analysisPreferences: z.record(z.string(), z.unknown()).optional(),
    idempotencyKey: z.string().max(120).optional(),
  }).parse(req.body || {});

  const readiness = evaluatePaperAnalysisReadiness(paper);
  if (readiness.status === 'upload_pending' || readiness.status === 'upload_failed') {
    return res.status(409).json({ error: readiness.reason });
  }
  if (!readiness.ready && !readiness.hasPdfSource) {
    return res.status(422).json({ error: readiness.reason });
  }

  const jobType: 'pdf_pipeline' | 'paper_analysis' = readiness.ready ? 'paper_analysis' : 'pdf_pipeline';

  const { job, deduplicated } = await enqueuePaperJob({
    userId: String(req.userId),
    workspaceId: String(req.workspaceId),
    paperId: String(paper._id),
    fileId: paper.blobPathname || paper.fileName || '',
    jobType,
    autoAnalyze: jobType === 'pdf_pipeline',
    analysisPreferences: body.analysisPreferences as any,
    idempotencyKey: body.idempotencyKey,
  });

  return res.status(202).json({ job, deduplicated });
}));

router.post('/papers/:paperId/re-extract', requireDatabase, authenticate, wrap(async (req, res) => {
  const { paperId } = req.params;
  if (!/^[a-f\d]{24}$/i.test(paperId)) return res.status(400).json({ error: 'Invalid paper identifier.' });
  const paper = await Paper.findOne({ _id: paperId, ownerId: req.userId, workspaceId: req.workspaceId })
    .select('_id blobUrl blobPathname fileName uploadStatus processingStatus hasPdf uploadId');
  if (!paper) return res.status(404).json({ error: 'Paper not found.' });

  if (paper.uploadStatus === 'pending_upload' || paper.uploadStatus === 'uploading' || paper.uploadStatus === 'failed') {
    return res.status(409).json({ error: 'This PDF upload did not complete. Please upload the PDF again.' });
  }

  const hasStoredPdf = Boolean(paper.blobUrl || paper.blobPathname || paper.hasPdf || paper.uploadId);
  if (!hasStoredPdf) {
    return res.status(422).json({ error: 'No original PDF file is attached to this paper. Please upload the PDF again.' });
  }

  paper.processingStatus = 'processing';
  await paper.save();

  const { job, deduplicated } = await enqueuePaperJob({
    userId: String(req.userId),
    workspaceId: String(req.workspaceId),
    paperId: String(paper._id),
    fileId: paper.blobPathname || paper.fileName || '',
    jobType: 'pdf_pipeline',
  });

  return res.status(202).json({ job, deduplicated, paper: paperUploadResponse(paper) });
}));

router.get('/papers/jobs/recover', requireDatabase, wrap(async (req, res) => {
  const cronSecret = (process.env.CRON_SECRET || '').trim();
  const authHeader = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!cronSecret || authHeader !== cronSecret) {
    return res.status(401).json({ error: 'Unauthorized cron request.' });
  }
  const now = new Date();
  const candidates = await ProcessingJob.find({
    status: { $in: ACTIVE_JOB_STATUSES },
    $and: [
      { $or: [{ lockExpiresAt: null }, { lockExpiresAt: { $lte: now } }] },
      { $or: [{ nextRetryAt: null }, { nextRetryAt: { $lte: now } }] },
    ],
  })
    .sort({ updatedAt: 1 })
    .limit(5)
    .select('jobId')
    .lean();

  const processed: string[] = [];
  for (const item of candidates) {
    await advanceProcessingJobStep(item.jobId, 'cron-recover').catch(() => {});
    processed.push(item.jobId);
  }
  return res.json({ recovered: processed.length, jobIds: processed });
}));

router.get('/papers/:paperId/jobs/active', requireDatabase, authenticate, wrap(async (req, res) => {
  const { paperId } = req.params;
  if (!/^[a-f\d]{24}$/i.test(paperId)) return res.status(400).json({ error: 'Invalid paper identifier.' });
  const job = await ProcessingJob.findOne({
    userId: req.userId,
    workspaceId: req.workspaceId,
    paperId,
    status: { $in: [...ACTIVE_JOB_STATUSES, 'FAILED'] },
  })
    .sort({ createdAt: -1 })
    .lean();
  return res.json({ job: job || null });
}));

router.get('/papers/jobs/:jobId', requireDatabase, authenticate, wrap(async (req, res) => {
  const job = await ProcessingJob.findOne({
    jobId: req.params.jobId,
    userId: req.userId,
    workspaceId: req.workspaceId,
  }).lean() as any;
  if (!job) return res.status(404).json({ error: 'Processing job not found.' });

  let analysis = null;
  let paper = null;
  if (job.status === 'COMPLETED') {
    const [foundAnalysis, foundPaper] = await Promise.all([
      job.processingMetadata?.analysisId
        ? Analysis.findOne({
            _id: job.processingMetadata.analysisId,
            ownerId: req.userId,
            workspaceId: req.workspaceId,
          }).lean()
        : Promise.resolve(null),
      Paper.findOne({
        _id: job.paperId,
        ownerId: req.userId,
        workspaceId: req.workspaceId,
      })
        .select('-pdfData -citingWorks -metadataCandidates')
        .lean(),
    ]);
    analysis = foundAnalysis;
    paper = foundPaper ? paperUploadResponse(foundPaper) : null;
  }
  return res.json({ job, ...(analysis ? { analysis } : {}), ...(paper ? { paper } : {}) });
}));

router.post('/papers/jobs/:jobId/step', requireDatabase, authenticate, wrap(async (req, res) => {
  const existing = await ProcessingJob.findOne({
    jobId: req.params.jobId,
    userId: req.userId,
    workspaceId: req.workspaceId,
  }).lean() as any;
  if (!existing) return res.status(404).json({ error: 'Processing job not found.' });

  const job = await advanceProcessingJobStep(req.params.jobId, String(req.headers['x-request-id'] || ''));
  let analysis = null;
  let paper = null;
  if (job?.status === 'COMPLETED') {
    const [foundAnalysis, foundPaper] = await Promise.all([
      job?.processingMetadata?.analysisId
        ? Analysis.findOne({
            _id: job.processingMetadata.analysisId,
            ownerId: req.userId,
            workspaceId: req.workspaceId,
          }).lean()
        : Promise.resolve(null),
      Paper.findOne({
        _id: job.paperId,
        ownerId: req.userId,
        workspaceId: req.workspaceId,
      })
        .select('-pdfData -citingWorks -metadataCandidates')
        .lean(),
    ]);
    analysis = foundAnalysis;
    paper = foundPaper ? paperUploadResponse(foundPaper) : null;
  }
  return res.json({ job, ...(analysis ? { analysis } : {}), ...(paper ? { paper } : {}) });
}));

router.post('/papers/jobs/:jobId/process', requireDatabase, wrap(async (req, res) => {
  const workerSecret = (process.env.CRON_SECRET || process.env.WORKER_SECRET || '').trim();
  const provided = String(req.headers['x-worker-secret'] || req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  const hasQStashSig = Boolean(req.headers['upstash-signature'] && process.env.QSTASH_CURRENT_SIGNING_KEY);
  if (!hasQStashSig && (!workerSecret || provided !== workerSecret)) {
    return res.status(401).json({ error: 'Unauthorized worker invocation.' });
  }
  const job = await advanceProcessingJobStep(req.params.jobId, 'worker');
  return res.json({ job });
}));

router.post('/papers/jobs/:jobId/retry', requireDatabase, authenticate, wrap(async (req, res) => {
  const job = await retryProcessingJob(req.params.jobId, String(req.userId), String(req.workspaceId));
  return res.status(202).json({ job });
}));

router.post('/papers/jobs/:jobId/cancel', requireDatabase, authenticate, wrap(async (req, res) => {
  const job = await cancelProcessingJob(req.params.jobId, String(req.userId), String(req.workspaceId));
  return res.json({ job });
}));


router.post('/papers/upload/authorize', requireDatabase, authenticate, wrap(async (req, res) => {
  const schema = z.object({
    uploadId: z.string().min(8).max(120),
    fileName: z.string().min(1).max(260),
    fileSize: z.number().int().positive().max(25 * 1024 * 1024),
    mimeType: z.literal('application/pdf'),
    title: z.string().max(500).optional(),
    projectId: z.string().min(1).optional(),
  });

  const data = schema.parse(req.body);

  if (!data.fileName.toLowerCase().endsWith('.pdf')) {
    return res.status(415).json({
      error: 'Only PDF files are supported.',
    });
  }

  const blobToken = process.env.BLOB_READ_WRITE_TOKEN;
  const blobStoreId = process.env.BLOB_STORE_ID;

  if (!blobToken) {
    return res.status(503).json({
      error: 'Private PDF storage is not configured.',
    });
  }

  if (
    data.projectId &&
    !await Project.exists({
      _id: data.projectId,
      ownerId: req.userId,
      workspaceId: req.workspaceId,
    })
  ) {
    return res.status(404).json({
      error: 'Project not found.',
    });
  }

  const existing = await Paper.findOne({
    ownerId: req.userId,
    workspaceId: req.workspaceId,
    uploadId: data.uploadId,
  });

  if (existing) {
    return res.status(409).json({
      error: 'This upload ID has already been used. Please start a new upload.',
    });
  }

  const fallbackTitle = (
    data.title || data.fileName.replace(/\.pdf$/i, '')
  ).slice(0, 500);

  const paper = new Paper({
    title: fallbackTitle,
    authors: [],
    source: 'PDF upload',
    fileName: data.fileName,
    fileSize: data.fileSize,
    mimeType: 'application/pdf',
    storageProvider: 'vercel_blob',
    uploadId: data.uploadId,
    uploadStatus: 'pending_upload',
    processingStatus: 'pending_upload',
    metadataStatus: 'pending',
    metadataAttempts: 0,
    extractedText: '',
    hasPdf: false,
    ...(data.projectId ? { projectId: data.projectId } : {}),
    workspaceId: req.workspaceId,
    ownerId: req.userId,
  });

  const safeFileName = data.fileName.replace(
    /[^a-zA-Z0-9._-]/g,
    '_',
  );

  const pathname =
    `researchlens/${String(req.workspaceId)}/${String(paper._id)}/${safeFileName}`;

  const validUntil = Date.now() + 15 * 60 * 1000;

  const signedToken = await issueSignedToken({
    token: blobToken,
    ...(blobStoreId ? { storeId: blobStoreId } : {}),
    pathname,
    operations: ['put'],
    allowedContentTypes: ['application/pdf'],
    maximumSizeInBytes: data.fileSize,
    validUntil,
  });

  const { presignedUrl } = await presignUrl(signedToken, {
    pathname,
    operation: 'put',
    access: 'private',
    validUntil,
    allowedContentTypes: ['application/pdf'],
    maximumSizeInBytes: data.fileSize,
    addRandomSuffix: false,
    allowOverwrite: false,
  });

  paper.blobPathname = pathname;

  await paper.save();

  return res.status(201).json({
    paperId: String(paper._id),
    pathname,
    presignedUrl,
    uploadId: data.uploadId,
  });
}));

router.post('/papers/upload/complete', requireDatabase, authenticate, wrap(async (req, res) => {
  const schema = z.object({
    uploadId: z.string().min(8).max(120),
    paperId: z.string().regex(/^[a-f\d]{24}$/i),
  });

  const data = schema.parse(req.body);

  const paper = await Paper.findOne({
    _id: data.paperId,
    uploadId: data.uploadId,
    ownerId: req.userId,
    workspaceId: req.workspaceId,
    storageProvider: 'vercel_blob',
  });

  if (!paper) {
    return res.status(404).json({ error: 'Upload record not found.' });
  }

  if (!paper.blobPathname) {
    return res.status(400).json({ error: 'The PDF Blob pathname is missing.' });
  }

  // Return the existing result if this upload was already completed.
  if (paper.uploadStatus === 'uploaded' && paper.blobUrl) {
    const existingJob = await ProcessingJob.findOne({
      paperId: paper._id,
      userId: req.userId,
      jobType: 'pdf_pipeline',
    }).sort({ createdAt: -1 }).lean() as any;

    return res.status(200).json({
      paper: paperUploadResponse(paper),
      job: existingJob,
      deduplicated: true,
      ocrPending: Boolean(
        existingJob &&
        !['COMPLETED', 'FAILED', 'CANCELLED'].includes(existingJob.status)
      ),
      characters: paper.extractedText?.length || 0,
      pages: paper.pageCount || 1,
    });
  }

  const blobToken = process.env.BLOB_READ_WRITE_TOKEN;
  const blobStoreId = process.env.BLOB_STORE_ID;

  if (!blobToken) {
    return res.status(503).json({
      error: 'Private PDF storage is not configured.',
    });
  }

  // Verify that the uploaded object exists in the expected store.
  let blobInfo;

  try {
    blobInfo = await head(paper.blobPathname, {
      token: blobToken,
      ...(blobStoreId ? { storeId: blobStoreId } : {}),
    });
  } catch {
    return res.status(409).json({
      error: 'The PDF has not reached private storage yet. Please retry completion.',
    });
  }

  if (blobInfo.pathname !== paper.blobPathname) {
    return res.status(400).json({ error: 'The uploaded PDF pathname does not match.' });
  }

  if (blobInfo.size !== paper.fileSize || blobInfo.size > 25 * 1024 * 1024) {
    return res.status(400).json({ error: 'The uploaded PDF size does not match.' });
  }

  if (blobInfo.contentType !== 'application/pdf') {
    return res.status(415).json({ error: 'The uploaded file is not a PDF.' });
  }

  // Validate only the PDF magic bytes header without downloading up to 25 MB twice into serverless memory.
  await verifyBlobPdfHeader(paper.blobPathname);

  // Save the verified Blob details to the Paper record.
  paper.blobUrl = blobInfo.url;
  paper.blobPathname = blobInfo.pathname;
  paper.hasPdf = true;
  paper.uploadStatus = 'uploaded';
  paper.uploadedAt = new Date();
  paper.processingStatus = 'processing';
  paper.pageCount = 1;
  paper.metadataStatus = 'pending';

  await paper.save();

  // Start the existing PDF extraction and processing pipeline.
  const { job } = await enqueuePaperJob({
    userId: String(req.userId),
    workspaceId: String(req.workspaceId),
    paperId: String(paper._id),
    fileId: paper.fileName,
    jobType: 'pdf_pipeline',
  });

  return res.status(202).json({
    paper: paperUploadResponse(paper),
    job,
    ocrPending: true,
    extractionPending: true,
    characters: 0,
    pages: 1,
    ocrApplied: false,
  });
}));

router.post('/papers/upload/abort', requireDatabase, authenticate, wrap(async (req, res) => {
  const schema = z.object({
    uploadId: z.string().min(8).max(120),
    paperId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  });
  const data = schema.parse(req.body || {});
  const filter: Record<string, unknown> = {
    uploadId: data.uploadId,
    ownerId: req.userId,
    workspaceId: req.workspaceId,
    uploadStatus: { $in: ['pending_upload', 'uploading'] },
    ...(data.paperId ? { _id: data.paperId } : {}),
  };
  const pending = await Paper.findOneAndDelete(filter);
  if (pending && (pending as any).blobUrl) {
    await deleteBlobSafely((pending as any).blobUrl);
  }
  return res.json({ ok: true, cleaned: Boolean(pending) });
}));


router.post('/papers/upload', requireDatabase, authenticate, pdfUpload.single('file'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Attach a PDF file.' });
  if (req.file.mimetype !== 'application/pdf' && !req.file.originalname.toLowerCase().endsWith('.pdf')) {
    return res.status(415).json({ error: 'Only PDF files are supported.' });
  }
  const projectId = req.body.projectId ? z.string().min(1).parse(req.body.projectId) : undefined;
  if (projectId && !await Project.exists({ _id: projectId, ownerId: req.userId, workspaceId: req.workspaceId })) {
    return res.status(404).json({ error: 'Project not found.' });
  }
  assertValidPdfBuffer(req.file.buffer, PDF_LIMITS.maxSizeBytes);
  const uploadId = req.body.uploadId
    ? z.string().min(8).max(120).parse(req.body.uploadId)
    : randomBytes(16).toString('hex');
  const existing = await Paper.findOne({ ownerId: req.userId, workspaceId: req.workspaceId, uploadId }).lean() as any;
  if (existing) {
    const job = await ProcessingJob.findOne({ paperId: existing._id, userId: req.userId, jobType: 'pdf_pipeline' }).sort({ createdAt: -1 }).lean() as any;
    return res.status(200).json({ paper: existing, job, ocrPending: Boolean(job && !['COMPLETED', 'FAILED', 'CANCELLED'].includes(job.status)), deduplicated: true, characters: existing.extractedText?.length || 0, pages: existing.pageCount || 1 });
  }

  const title = (String(req.body.title || req.file.originalname.replace(/\.pdf$/i, '')).trim() || 'Uploaded research paper').slice(0, 500);
  const storePdfBinary = req.file.buffer.length <= 14 * 1024 * 1024;
  if (!storePdfBinary) {
    const chunkSize = 4 * 1024 * 1024;
    const totalChunks = Math.ceil(req.file.buffer.length / chunkSize);
    await PdfUploadChunk.insertMany(Array.from({ length: totalChunks }, (_, chunkIndex) => ({
      uploadId,
      ownerId: req.userId,
      workspaceId: req.workspaceId,
      chunkIndex,
      totalChunks,
      data: req.file!.buffer.subarray(chunkIndex * chunkSize, Math.min(req.file!.buffer.length, (chunkIndex + 1) * chunkSize)),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    })));
  }
  const paper = await Paper.create({
    title,
    authors: [],
    source: 'PDF upload',
    fileName: req.file.originalname,
    fileSize: req.file.buffer.length,
    mimeType: 'application/pdf',
    storageProvider: 'mongodb',
    uploadId,
    uploadStatus: 'uploaded',
    uploadedAt: new Date(),
    processingStatus: 'processing',
    metadataStatus: 'pending',
    metadataAttempts: 0,
    extractedText: '',
    ...(storePdfBinary ? { pdfData: req.file.buffer } : {}),
    hasPdf: storePdfBinary,
    pageCount: 1,
    ...(projectId ? { projectId } : {}),
    workspaceId: req.workspaceId,
    ownerId: req.userId,
  });
  const { job } = await enqueuePaperJob({
    userId: String(req.userId),
    workspaceId: String(req.workspaceId),
    paperId: String(paper._id),
    fileId: req.file.originalname,
    jobType: 'pdf_pipeline',
  });
  return res.status(202).json({ paper: paperUploadResponse(paper), job, ocrPending: true, extractionPending: true, characters: 0, pages: 1, ocrApplied: false });
}));
router.get('/papers', requireDatabase, authenticate, wrap(async (req, res) => {
  
const items = await Paper.find({
  ownerId: req.userId,
  workspaceId: req.workspaceId,
  uploadStatus: { $nin: ['pending_upload', 'uploading', 'failed'] },
})
  .select({
    pdfData: 0,
    citingWorks: 0,
    metadataCandidates: 0,
  })
  .sort({ createdAt: -1 })
  .limit(100)
  .allowDiskUse(true)
  .lean();

  const compactItems = items.map((item: any) => ({
    ...item,
    ...(typeof item.extractedText === 'string' && item.extractedText.length > 1500
      ? { extractedText: item.extractedText.slice(0, 1500) }
      : {}),
  }));
  return res.json({ items: compactItems });
}));
router.get('/papers/count', requireDatabase, authenticate, wrap(async (req, res) => {
  const count = await Paper.countDocuments({
    ownerId: req.userId,
    workspaceId: req.workspaceId,
    uploadStatus: { $nin: ['pending_upload', 'uploading', 'failed'] },
  });

  return res.json({ count });
}));

router.delete('/papers/:id', requireDatabase, authenticate, wrap(async (req, res) => {
  const paper = await Paper.findOneAndDelete({ _id: req.params.id, ownerId: req.userId, workspaceId: req.workspaceId });
  if (!paper) return res.status(404).json({ error: 'Paper not found.' });
  await Promise.all([
    deleteBlobSafely((paper as any).blobUrl),
    paper.uploadId ? PdfUploadChunk.deleteMany({ uploadId: paper.uploadId, ownerId: req.userId }) : Promise.resolve(),
    Analysis.deleteMany({ paperId: paper._id, ownerId: req.userId, workspaceId: req.workspaceId }),
    AiFeatureResult.deleteMany({ paperId: paper._id, ownerId: req.userId, workspaceId: req.workspaceId }),
    Question.updateMany({ ownerId: req.userId, workspaceId: req.workspaceId }, { $pull: { supportingPaperIds: String(paper._id) } }),
    LiteratureReviewDocument.updateMany(
      {
        ownerId: req.userId,
        workspaceId: req.workspaceId,
        $or: [{ selectedPaperIds: paper._id }, { 'history.selectedPaperIds': paper._id }],
      },
      {
        $pull: { selectedPaperIds: paper._id, 'history.$[].selectedPaperIds': paper._id },
        $inc: { revision: 1 },
      },
    ),
  ]);
  return res.json({ ok: true });
 
}));




router.get('/papers/download-pdf', authenticate, wrap(async (req, res) => {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  const altUrl = typeof req.query.altUrl === 'string' ? req.query.altUrl.trim() : '';
  const doi = typeof req.query.doi === 'string' ? normalizeDoi(req.query.doi.trim()) : '';
  const title = typeof req.query.title === 'string' ? req.query.title.trim() : 'research-paper';

  const pdfCandidates: string[] = [];
  const htmlCandidates: string[] = [];
  const seenAdded = new Set<string>();

  const looksLikePdfUrl = (u: string) =>
    /\.pdf([?#]|$)|\/pdf(\/|$|\?)|\/content\/pdf\/|\/download\b|type=printable/i.test(u);

  const addCandidate = (u?: string | null, forcePdf = false) => {
    if (!u) return;
    const trimmed = u.trim();
    if (!trimmed || !isPublicHttpUrl(trimmed) || seenAdded.has(trimmed)) return;
    seenAdded.add(trimmed);
    if (forcePdf || looksLikePdfUrl(trimmed)) {
      pdfCandidates.push(trimmed);
    } else {
      htmlCandidates.push(trimmed);
    }
  };

  const addDerivedPdfUrls = (inputUrl: string) => {
    if (!inputUrl || !isPublicHttpUrl(inputUrl)) return;
    try {
      const parsed = new URL(inputUrl);
      const host = parsed.hostname.toLowerCase();
      const path = parsed.pathname;

      // arXiv abstract or HTML view -> direct PDF
      const arxivMatch = inputUrl.match(/^https?:\/\/(?:www\.)?arxiv\.org\/(?:abs|html|pdf)\/([^?#]+?)(?:\.pdf)?(?:[?#]|$)/i);
      if (arxivMatch?.[1]) {
        addCandidate(`https://arxiv.org/pdf/${arxivMatch[1]}.pdf`, true);
      }

      // PubMed Central -> direct PDF
      const pmcMatch = path.match(/\/(?:pmc\/)?articles\/(PMC\d+)/i);
      if (pmcMatch?.[1] && (host.includes('ncbi.nlm.nih.gov') || host.includes('europepmc.org'))) {
        addCandidate(`https://pmc.ncbi.nlm.nih.gov/articles/${pmcMatch[1]}/pdf/`, true);
        addCandidate(`https://europepmc.org/backend/ptpmcrender.fcgi?accid=${pmcMatch[1]}&blobtype=pdf`, true);
      }

      // bioRxiv / medRxiv -> .full.pdf
      if ((host.includes('biorxiv.org') || host.includes('medrxiv.org')) && path.includes('/content/') && !/\.full\.pdf$/i.test(path)) {
        addCandidate(`${parsed.origin}${path.replace(/\.full(?:\\.html)?$/i, '')}.full.pdf`, true);
      }

      // Springer Nature / SpringerLink -> content/pdf/<doi>.pdf
      if (host === 'link.springer.com' && path.startsWith('/article/')) {
        const springerDoi = path.replace(/^\/article\//, '');
        if (springerDoi) addCandidate(`https://link.springer.com/content/pdf/${springerDoi}.pdf`, true);
      }

      // Nature -> <url>.pdf
      if (host.endsWith('nature.com') && path.startsWith('/articles/') && !/\.pdf$/i.test(path)) {
        addCandidate(`${parsed.origin}${path}.pdf`, true);
      }

      // MDPI -> <url>/pdf
      if (host.endsWith('mdpi.com') && !/\/pdf\/?$/i.test(path) && /^\/\d/.test(path)) {
        addCandidate(`${parsed.origin}${path.replace(/\/$/, '')}/pdf`, true);
      }

      // Frontiers -> replace /full with /pdf
      if (host.endsWith('frontiersin.org') && /\/full\/?$/i.test(path)) {
        addCandidate(`${parsed.origin}${path.replace(/\/full\/?$/i, '/pdf')}`, true);
      }

      // PLOS -> printable PDF
      if (host.endsWith('plos.org') && parsed.searchParams.get('id')) {
        const plosId = parsed.searchParams.get('id')!;
        addCandidate(`${parsed.origin}${path.replace(/\/article.*$/, '/article/file')}?id=${encodeURIComponent(plosId)}&type=printable`, true);
      }

      // ACM Digital Library -> /doi/pdf/<doi>
      if (host === 'dl.acm.org' && path.startsWith('/doi/') && !path.startsWith('/doi/pdf/')) {
        addCandidate(`https://dl.acm.org/doi/pdf/${path.replace(/^\/doi\/(?:abs\/|full\/|epdf\/)?/, '')}`, true);
      }
    } catch {
      // Ignore malformed URLs
    }
  };

  if (rawUrl) {
    addDerivedPdfUrls(rawUrl);
    addCandidate(rawUrl);
  }
  if (altUrl && altUrl !== rawUrl) {
    addDerivedPdfUrls(altUrl);
    addCandidate(altUrl);
  }

  // If a DOI is present, resolve all open-access PDF mirrors in parallel from OpenAlex, Unpaywall, Semantic Scholar, and Europe PMC.
  if (doi) {
    addDerivedPdfUrls(`https://link.springer.com/article/${doi}`);
    const politeEmail = (process.env.OPENALEX_EMAIL || process.env.ADMIN_EMAIL || process.env.EMAIL_FROM || 'support@researchlens.app').trim();
    const [oaResult, unpaywallResult, s2Result, epmcResult] = await Promise.allSettled([
      fetch(`https://api.openalex.org/works/https://doi.org/${encodeURIComponent(doi)}`, {
        headers: { Accept: 'application/json', 'User-Agent': 'ResearchLens/1.0' },
        signal: AbortSignal.timeout(5000),
      }).then((r) => (r.ok ? r.json() : null)),
      fetch(`https://api.unpaywall.org/v2/${encodeURIComponent(doi)}?email=${encodeURIComponent(politeEmail)}`, {
        headers: { Accept: 'application/json', 'User-Agent': 'ResearchLens/1.0' },
        signal: AbortSignal.timeout(5000),
      }).then((r) => (r.ok ? r.json() : null)),
      fetch(`https://api.semanticscholar.org/graph/v1/paper/DOI:${encodeURIComponent(doi)}?fields=openAccessPdf`, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'ResearchLens/1.0',
          ...(process.env.SEMANTIC_SCHOLAR_API_KEY ? { 'x-api-key': process.env.SEMANTIC_SCHOLAR_API_KEY } : {}),
        },
        signal: AbortSignal.timeout(5000),
      }).then((r) => (r.ok ? r.json() : null)),
      fetch(`https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(`DOI:"${doi}"`)}&format=json&pageSize=1`, {
        headers: { Accept: 'application/json', 'User-Agent': 'ResearchLens/1.0' },
        signal: AbortSignal.timeout(5000),
      }).then((r) => (r.ok ? r.json() : null)),
    ]);

    if (oaResult.status === 'fulfilled' && oaResult.value) {
      const w = oaResult.value as {
        best_oa_location?: { pdf_url?: string; landing_page_url?: string };
        primary_location?: { pdf_url?: string; landing_page_url?: string };
        locations?: Array<{ pdf_url?: string; landing_page_url?: string }>;
        open_access?: { oa_url?: string };
      };
      addCandidate(w.best_oa_location?.pdf_url, true);
      addCandidate(w.primary_location?.pdf_url, true);
      for (const loc of w.locations || []) {
        if (loc.pdf_url) {
          addDerivedPdfUrls(loc.pdf_url);
          addCandidate(loc.pdf_url, true);
        }
        if (loc.landing_page_url) {
          addDerivedPdfUrls(loc.landing_page_url);
        }
      }
      addCandidate(w.open_access?.oa_url);
      if (w.open_access?.oa_url) addDerivedPdfUrls(w.open_access.oa_url);
    }
    if (unpaywallResult.status === 'fulfilled' && unpaywallResult.value) {
      const u = unpaywallResult.value as {
        best_oa_location?: { url_for_pdf?: string; url?: string };
        oa_locations?: Array<{ url_for_pdf?: string; url?: string }>;
      };
      addCandidate(u.best_oa_location?.url_for_pdf, true);
      for (const loc of u.oa_locations || []) {
        if (loc.url_for_pdf) {
          addDerivedPdfUrls(loc.url_for_pdf);
          addCandidate(loc.url_for_pdf, true);
        }
        if (loc.url) addDerivedPdfUrls(loc.url);
      }
    }
    if (s2Result.status === 'fulfilled' && s2Result.value) {
      const s = s2Result.value as { openAccessPdf?: { url?: string } };
      if (s.openAccessPdf?.url) {
        addDerivedPdfUrls(s.openAccessPdf.url);
        addCandidate(s.openAccessPdf.url, true);
      }
    }
    if (epmcResult.status === 'fulfilled' && epmcResult.value) {
      const e = epmcResult.value as { resultList?: { result?: Array<{ pmcid?: string; isOpenAccess?: string }> } };
      const hit = e.resultList?.result?.[0];
      if (hit?.pmcid && hit.isOpenAccess === 'Y') {
        addCandidate(`https://europepmc.org/backend/ptpmcrender.fcgi?accid=${hit.pmcid}&blobtype=pdf`, true);
        addCandidate(`https://pmc.ncbi.nlm.nih.gov/articles/${hit.pmcid}/pdf/`, true);
      }
    }
    addCandidate(`https://doi.org/${doi}`);
  }

  // Always try direct PDF-like URLs before HTML landing pages.
  const candidates = [...pdfCandidates, ...htmlCandidates];

  if (!candidates.length) {
    return res.status(400).json({ error: 'No valid external PDF or source URL was provided for this paper.' });
  }

  const visited = new Set<string>();
  const browserUserAgent =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

  for (let i = 0; i < candidates.length && i < 16; i += 1) {
    const target = candidates[i];
    if (visited.has(target)) continue;
    visited.add(target);
    try {
      const origin = new URL(target).origin;
      const response = await fetch(target, {
        headers: {
          Accept: 'application/pdf,application/octet-stream;q=0.9,text/html;q=0.8,*/*;q=0.7',
          'Accept-Language': 'en-US,en;q=0.9',
          'User-Agent': browserUserAgent,
          Referer: origin + '/',
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(12000),
      });
      if (!response.ok) continue;

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      const arrayBuf = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      const isPdfMagic = buffer.subarray(0, 5).toString('ascii') === '%PDF-';

      if (isPdfMagic || (contentType.includes('application/pdf') && buffer.length > 100)) {
        const safeName = title.replace(/[^a-z0-9._-]+/gi, '_').replace(/^_+|_+$/g, '').slice(0, 80) || 'research-paper';
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}.pdf"`);
        res.setHeader('Cache-Control', 'private, no-store');
        return res.send(buffer);
      }

      if (contentType.includes('text/html') && candidates.length < 16) {
        const html = buffer.subarray(0, 250000).toString('utf8');
        for (const extracted of extractHtmlPdfUrls(html, response.url || target)) {
          if (isPublicHttpUrl(extracted) && !visited.has(extracted) && !candidates.includes(extracted)) {
            candidates.push(extracted);
          }
        }
      }
    } catch {
      // Try next candidate URL
    }
  }

  return res.status(422).json({
    error: 'Direct PDF download is unavailable from this publisher (it may require institutional access). Use View Source instead.',
  });
}));

router.get('/papers/:id', requireDatabase, authenticate, wrap(async (req, res) => {
  const paper = await Paper.findOne({ _id: req.params.id, ownerId: req.userId, workspaceId: req.workspaceId });
  return paper ? res.json(paper) : res.status(404).json({ error: 'Paper not found.' });
}));
router.patch('/papers/:id/abstract', requireDatabase, authenticate, wrap(async (req, res) => {
  if (!/^[a-f\d]{24}$/i.test(req.params.id)) return res.status(400).json({ error: 'Invalid paper identifier.' });
  const body = z.object({ abstract: z.string().trim().min(80, 'Add at least 80 characters of verified abstract text.').max(50000) }).strict().safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: body.error.issues[0]?.message || 'Enter valid abstract text.' });
  const paper = await Paper.findOneAndUpdate(
    { _id: req.params.id, ownerId: req.userId, workspaceId: req.workspaceId },
    { $set: { abstract: body.data.abstract } },
    { new: true, runValidators: true },
  );
  return paper ? res.json(paper) : res.status(404).json({ error: 'Paper not found in this workspace.' });
}));
router.get('/analysis/history', requireDatabase, authenticate, wrap(async (req, res) => {
  const items: any[] = await Analysis.find({ ownerId: req.userId, workspaceId: req.workspaceId })
    .sort({ createdAt: -1 }).limit(100).lean();
  const paperIds = [...new Set(items.map((item) => String(item.paperId)))];
  const papers: any[] = paperIds.length ? await Paper.find({ _id: { $in: paperIds }, ownerId: req.userId, workspaceId: req.workspaceId })
    .select('title authors publicationYear venue source fileName hasPdf publicationUrl').lean() : [];
  const paperById = new Map(papers.map((paper) => [String(paper._id), paper]));
  return res.json({ items: items.map((item) => ({ ...item, paper: paperById.get(String(item.paperId)) || null })) });
}));
router.delete('/analysis/history/:id', requireDatabase, authenticate, wrap(async (req, res) => {
  if (!/^[a-f\d]{24}$/i.test(req.params.id)) return res.status(400).json({ error: 'Invalid analysis identifier.' });
  const deleted = await Analysis.findOneAndDelete({ _id: req.params.id, ownerId: req.userId, workspaceId: req.workspaceId });
  return deleted ? res.json({ ok: true }) : res.status(404).json({ error: 'Analysis history item not found.' });
}));
router.get('/papers/:id/analysis', requireDatabase, authenticate, wrap(async (req, res) =>
  res.json({ items: await Analysis.find({ paperId: req.params.id, ownerId: req.userId, workspaceId: req.workspaceId }).sort({ createdAt: -1 }).limit(20) })));
router.get('/papers/:id/visual-analysis', requireDatabase, authenticate, wrap(async (req, res) => {
  if (!/^[a-f\d]{24}$/i.test(req.params.id)) return res.status(400).json({ error: 'Invalid paper identifier.' });
  const requestedAnalysisId = typeof req.query.analysisId === 'string' && /^[a-f\d]{24}$/i.test(req.query.analysisId) ? req.query.analysisId : undefined;
  const latest = await Analysis.findOne({ paperId: req.params.id, ownerId: req.userId, workspaceId: req.workspaceId, ...(requestedAnalysisId ? { _id: requestedAnalysisId } : {}) })
    .sort({ createdAt: -1 })
    .select('visualAnalysis deepAnalysis.visualAnalysis createdAt aiModel')
    .lean() as any;
  if (!latest) return res.status(404).json({ error: 'No analysis found for this paper yet.' });
  return res.json({ visualAnalysis: latest.visualAnalysis ?? latest.deepAnalysis?.visualAnalysis ?? null });
}));
router.get('/papers/:id/file', requireDatabase, authenticate, wrap(async (req, res) => {
  if (!/^[a-f\d]{24}$/i.test(req.params.id)) return res.status(400).json({ error: 'Invalid paper identifier.' });
  const paper = await Paper.findOne({ _id: req.params.id, ownerId: req.userId, workspaceId: req.workspaceId })
    .select('+pdfData blobUrl blobPathname fileName mimeType uploadId ownerId')
    .lean() as any;
  if (!paper) return res.status(404).json({ error: 'Paper not found.' });
  const buf = await fetchPdfBufferFromPaper(paper).catch(() => null);
  if (!buf || !buf.length) return res.status(404).json({ error: 'Original PDF binary is not stored for this paper.' });

  const total = buf.length;
  const maxChunk = 2 * 1024 * 1024; // Stay well below Vercel's 4.5 MB response payload limit
  const safeName = String(paper.fileName || 'paper.pdf').replace(/[^a-z0-9._-]+/gi, '_').slice(0, 120) || 'paper.pdf';
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const rangeHeader = typeof req.headers.range === 'string' ? req.headers.range.trim() : '';
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader);
  if (match) {
    const start = match[1] ? Number.parseInt(match[1], 10) : 0;
    const requestedEnd = match[2] ? Number.parseInt(match[2], 10) : Math.min(total - 1, start + maxChunk - 1);
    if (!Number.isFinite(start) || !Number.isFinite(requestedEnd) || start < 0 || start >= total || requestedEnd < start) {
      res.setHeader('Content-Range', `bytes */${total}`);
      return res.status(416).end();
    }
    const end = Math.min(total - 1, requestedEnd, start + maxChunk - 1);
    const slice = buf.subarray(start, end + 1);
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
    res.setHeader('Content-Length', String(slice.length));
    return res.end(slice);
  }

  // If the full PDF exceeds Vercel's safe response size, advertise range support via a 206 first chunk for range-capable clients (pdf.js).
  if (process.env.VERCEL && total > 3.8 * 1024 * 1024) {
    const end = Math.min(total - 1, maxChunk - 1);
    const slice = buf.subarray(0, end + 1);
    res.status(206);
    res.setHeader('Content-Range', `bytes 0-${end}/${total}`);
    res.setHeader('Content-Length', String(slice.length));
    return res.end(slice);
  }

  res.setHeader('Content-Length', String(total));
  return res.end(buf);
}));
router.get('/papers/:id/pages/:page', requireDatabase, authenticate, wrap(async (req, res) => {
  if (!/^[a-f\d]{24}$/i.test(req.params.id)) return res.status(400).json({ error: 'Invalid paper identifier.' });
  const pageNumber = Number(req.params.page);
  if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > 500) {
    return res.status(400).json({ error: 'Invalid page number.' });
  }
  const paper = await Paper.findOne({ _id: req.params.id, ownerId: req.userId, workspaceId: req.workspaceId })
    .select('+pdfData blobUrl blobPathname pageCount uploadId ownerId')
    .lean() as any;
  if (!paper) return res.status(404).json({ error: 'Paper not found.' });
  const buf = await fetchPdfBufferFromPaper(paper).catch(() => null);
  if (!buf) return res.status(404).json({ error: 'Original PDF binary is not stored for this paper.' });
  let dataUrl: string | null = null;
  try {
    dataUrl = await renderPdfPageImage(buf, pageNumber);
  } catch (error) {
    console.warn(`Server PDF page render unavailable for page ${pageNumber}; client renderer will handle it.`, error);
    return res.status(503).json({
      error: 'Server-side page rendering is unavailable in this environment.',
      code: 'SERVER_RENDER_UNAVAILABLE',
    });
  }
  if (!dataUrl) return res.status(404).json({ error: 'Requested PDF page was not found.' });
  return res.json({ page: pageNumber, totalPages: paper.pageCount ?? null, dataUrl });
}));
router.post('/compare', requireDatabase, authenticate, userAiLimit, wrap(async (req, res) => {
  const parsed = compareRequestSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Select between two and six distinct publications.' });
  const result = await compareSavedPapers(parsed.data.paperIds, req.userId!, req.workspaceId!);
  return res.status(201).json(result);
}));

// Questions and reports
router.get('/questions', requireDatabase, authenticate, wrap(async (req, res) => {
  const query = z.object({ projectId: projectIdSchema.optional(), status: z.enum(['draft', 'saved', 'archived']).optional() }).parse(req.query);
  const base: Record<string, unknown> = { ownerId: req.userId, workspaceId: req.workspaceId };
  const filter: Record<string, unknown> = { ...base };
  if (query.projectId) filter.projectId = query.projectId;
  if (query.status) filter.status = query.status;
  const [items, unassigned] = await Promise.all([
    Question.find(filter).sort({ updatedAt: -1, createdAt: -1 }).limit(200).lean(),
    query.projectId ? Question.find({ ...base, projectId: { $in: [null] }, ...(query.status ? { status: query.status } : {}) }).sort({ updatedAt: -1, createdAt: -1 }).limit(100).lean() : Promise.resolve([]),
  ]);
  return res.json({ items, unassigned });
}));
router.get('/questions/context', requireDatabase, authenticate, wrap(async (req, res) => {
  const projectId = projectIdSchema.parse(req.query.projectId);
  const project: any = await Project.findOne({ _id: projectId, ownerId: req.userId, workspaceId: req.workspaceId }).lean();
  if (!project) return res.status(404).json({ error: 'Project not found in this workspace.' });
  const [papers, gaps] = await Promise.all([
    Paper.find({ projectId, ownerId: req.userId, workspaceId: req.workspaceId }).select('title authors publicationYear venue doi abstract publicationUrl').sort({ updatedAt: -1 }).limit(30).lean(),
    ResearchGap.find({ projectId, ownerId: req.userId, workspaceId: req.workspaceId }).select('title description category supportingPaperIds').sort({ updatedAt: -1 }).limit(30).lean(),
  ]);
  const analyses = papers.length ? await Analysis.find({ paperId: { $in: papers.map((paper: any) => paper._id) }, ownerId: req.userId, workspaceId: req.workspaceId }).select('paperId researchObjective findings limitations futureWork').sort({ updatedAt: -1 }).lean() : [];
  const analysisByPaper = new Map(analyses.map((analysis: any) => [String(analysis.paperId), analysis]));
  return res.json({
    project: { id: String(project._id), title: project.title, topic: project.topic || '', problem: project.description || '', objectives: (project.objectives || []).join('\n') },
    gaps: gaps.map((gap: any) => ({ id: String(gap._id), title: gap.title, description: gap.description, category: gap.category || '' })),
    publications: papers.map((paper: any) => {
      const analysis: any = analysisByPaper.get(String(paper._id));
      return { id: String(paper._id), title: paper.title, authors: paper.authors || [], year: paper.publicationYear, venue: paper.venue || '', doi: paper.doi || '', url: paper.publicationUrl || '', abstract: paper.abstract || '', findings: analysis?.findings || '', limitations: analysis?.limitations || '', futureWork: analysis?.futureWork || '', researchObjective: analysis?.researchObjective || '' };
    }),
  });
}));
router.post('/questions', requireDatabase, authenticate, wrap(async (req, res) => {
  const body = z.object({
    projectId: projectIdSchema, question: z.string().trim().min(10).max(2000),
    researchObjective: z.string().trim().max(500).optional(), relatedGapId: projectIdSchema.optional(),
    supportingPaperIds: z.array(projectIdSchema).max(20).default([]),
    motivation: z.string().trim().max(5000).optional(), proposedMethodology: z.string().trim().max(5000).optional(),
    status: z.enum(['draft', 'saved']).default('saved'), origin: z.enum(['researcher', 'gemini']).default('researcher'),
  }).strict().parse(req.body);
  const project = await Project.exists({ _id: body.projectId, ownerId: req.userId, workspaceId: req.workspaceId });
  if (!project) return res.status(404).json({ error: 'Project not found in this workspace.' });
  if (body.relatedGapId && !await ResearchGap.exists({ _id: body.relatedGapId, projectId: body.projectId, ownerId: req.userId, workspaceId: req.workspaceId })) return res.status(400).json({ error: 'The selected research gap is not part of this project.' });
  if (body.supportingPaperIds.length) {
    const count = await Paper.countDocuments({ _id: { $in: body.supportingPaperIds }, projectId: body.projectId, ownerId: req.userId, workspaceId: req.workspaceId });
    if (count !== new Set(body.supportingPaperIds).size) return res.status(400).json({ error: 'One or more supporting publications are unavailable in this project.' });
  }
  const duplicate = await Question.findOne({ projectId: body.projectId, ownerId: req.userId, workspaceId: req.workspaceId, question: body.question }).lean();
  if (duplicate) return res.json({ question: duplicate, alreadyExists: true });
  const question = await Question.create({ ...body, ownerId: req.userId, workspaceId: req.workspaceId });
  return res.status(201).json({ question });
}));
router.patch('/questions/:id', requireDatabase, authenticate, wrap(async (req, res) => {
  const id = projectIdSchema.parse(req.params.id);
  const body = z.object({
    projectId: projectIdSchema.optional(),
    question: z.string().trim().min(10).max(2000).optional(),
    researchObjective: z.string().trim().max(500).nullable().optional(), relatedGapId: projectIdSchema.nullable().optional(),
    supportingPaperIds: z.array(projectIdSchema).max(20).optional(), motivation: z.string().trim().max(5000).nullable().optional(),
    proposedMethodology: z.string().trim().max(5000).nullable().optional(), status: z.enum(['draft', 'saved', 'archived']).optional(),
  }).strict().refine((value) => Object.keys(value).length > 0, 'Provide at least one question field to update.').parse(req.body);
  const current = await Question.findOne({ _id: id, ownerId: req.userId, workspaceId: req.workspaceId });
  if (!current) return res.status(404).json({ error: 'Research question not found.' });
  if (body.projectId && !await Project.exists({ _id: body.projectId, ownerId: req.userId, workspaceId: req.workspaceId })) return res.status(404).json({ error: 'Project not found in this workspace.' });
  if (body.projectId && current.projectId && String(current.projectId) !== body.projectId) return res.status(409).json({ error: 'A question already linked to a project cannot be moved.' });
  const projectId = String(body.projectId || current.projectId || '');
  if (body.projectId && !current.projectId) {
    const duplicate = await Question.exists({ _id: { $ne: id }, projectId: body.projectId, ownerId: req.userId, workspaceId: req.workspaceId, question: current.question });
    if (duplicate) return res.status(409).json({ error: 'This project already contains the same question. Review that record before assigning the unassigned question.' });
    const legacyGapId = current.relatedGapId ? projectIdSchema.safeParse(String(current.relatedGapId)) : null;
    if (current.relatedGapId && (!legacyGapId?.success || !await ResearchGap.exists({ _id: legacyGapId.data, projectId, ownerId: req.userId, workspaceId: req.workspaceId }))) return res.status(400).json({ error: 'This unassigned question links to a research gap outside the selected project. Review its evidence before assigning it.' });
    const legacyPaperIds: string[] = Array.isArray(current.supportingPaperIds) ? current.supportingPaperIds.map((paperId: unknown) => String(paperId)) : [];
    if (legacyPaperIds.length) {
      const validIds = legacyPaperIds.map(paperId => projectIdSchema.safeParse(paperId));
      if (validIds.some(result => !result.success)) return res.status(400).json({ error: 'This unassigned question contains an invalid publication link. Review its evidence before assigning it.' });
      const count = await Paper.countDocuments({ _id: { $in: legacyPaperIds }, projectId, ownerId: req.userId, workspaceId: req.workspaceId });
      if (count !== new Set(legacyPaperIds).size) return res.status(400).json({ error: 'One or more linked publications do not belong to this project. Review the evidence before assigning this question.' });
    }
  }
  if ((body.relatedGapId || body.supportingPaperIds?.length) && !projectId) return res.status(400).json({ error: 'Link the question to a project before adding project evidence.' });
  if (body.relatedGapId && !await ResearchGap.exists({ _id: body.relatedGapId, projectId, ownerId: req.userId, workspaceId: req.workspaceId })) return res.status(400).json({ error: 'The selected research gap is not part of this project.' });
  if (body.supportingPaperIds) {
    const count = await Paper.countDocuments({ _id: { $in: body.supportingPaperIds }, projectId, ownerId: req.userId, workspaceId: req.workspaceId });
    if (count !== new Set(body.supportingPaperIds).size) return res.status(400).json({ error: 'One or more supporting publications are unavailable in this project.' });
  }
  Object.assign(current, body);
  await current.save();
  return res.json({ question: current });
}));
router.delete('/questions/:id', requireDatabase, authenticate, wrap(async (req, res) => {
  const id = projectIdSchema.parse(req.params.id);
  const result = await Question.deleteOne({ _id: id, ownerId: req.userId, workspaceId: req.workspaceId });
  return result.deletedCount ? res.json({ ok: true }) : res.status(404).json({ error: 'Research question not found.' });
}));
router.post('/questions/ai', requireDatabase, authenticate, userAiLimit, wrap(async (req, res) => {
  const body = z.object({
    projectId: projectIdSchema,
    action: z.enum(['generate', 'evaluate', 'refine', 'compare']),
    question: z.string().trim().max(2000).optional(), questionIds: z.array(projectIdSchema).max(6).optional(),
  }).strict().parse(req.body);
  const project: any = await Project.findOne({ _id: body.projectId, ownerId: req.userId, workspaceId: req.workspaceId }).lean();
  if (!project) return res.status(404).json({ error: 'Project not found in this workspace.' });
  const [papers, gaps, analyses] = await Promise.all([
    Paper.find({ projectId: project._id, ownerId: req.userId, workspaceId: req.workspaceId }).select('title authors publicationYear venue doi abstract').limit(20).lean(),
    ResearchGap.find({ projectId: project._id, ownerId: req.userId, workspaceId: req.workspaceId }).select('title description category supportingPaperIds').limit(20).lean(),
    Analysis.find({ ownerId: req.userId, workspaceId: req.workspaceId }).select('paperId researchObjective findings limitations futureWork').limit(100).lean(),
  ]);
  const paperIds = new Set(papers.map((paper: any) => String(paper._id)));
  const findings = analyses.filter((analysis: any) => paperIds.has(String(analysis.paperId))).map((analysis: any) => ({ paperId: String(analysis.paperId), researchObjective: analysis.researchObjective, findings: analysis.findings, limitations: analysis.limitations, futureWork: analysis.futureWork }));
  let comparedQuestions: any[] = [];
  if (body.questionIds?.length) {
    comparedQuestions = await Question.find({ _id: { $in: body.questionIds }, projectId: project._id, ownerId: req.userId, workspaceId: req.workspaceId }).select('question researchObjective relatedGapId supportingPaperIds status').lean();
    if (comparedQuestions.length !== new Set(body.questionIds).size) return res.status(404).json({ error: 'One or more selected questions are unavailable in this project.' });
  }
  const context = JSON.stringify({
    project: { title: project.title, topic: project.topic, problem: project.description, objectives: project.objectives, keywords: project.keywords },
    gaps, publications: papers.map((paper: any) => ({ id: String(paper._id), title: paper.title, authors: paper.authors, year: paper.publicationYear, venue: paper.venue, doi: paper.doi, abstract: paper.abstract })),
    literatureFindingsAndLimitations: findings, researcherQuestion: body.question, questionsToCompare: comparedQuestions,
  });
  const instructions: Record<typeof body.action, string> = {
    generate: 'Generate 3 to 5 alternative candidate research questions from the supplied project objectives, documented gaps, and publication evidence. Put each complete candidate question as its own recommendation. In sections, explain evidence alignment, likely scope, and feasibility. Do not claim novelty unless the supplied evidence supports it. Label all suggestions as Gemini-generated proposals requiring researcher approval.',
    evaluate: 'Evaluate the supplied researcher question qualitatively across clarity, specificity, researchability, feasibility, and alignment with the supplied project evidence. For each dimension, state what works, what is uncertain, and a practical improvement. Do not provide numerical scores. Clearly separate source-supported observations from your interpretation.',
    refine: 'Refine the supplied research question for clarity, precision, focused scope, and academic wording while preserving its original research intent. Include the proposed revised question as the first recommendation, then explain the edits and any assumptions. Do not add unsupported constructs or claims.',
    compare: 'Compare only the supplied candidate questions on relevance to the project, originality relative to the supplied evidence (state when it cannot be established), feasibility, scope, and evidence availability. Explain tradeoffs and identify the most researchable option with caveats. Do not invent scores or evidence.',
  };
  const evidenceIntegrity = 'Check that each supplied publication is actually relevant to the project topic before using it as support. Project assignment alone does not prove topical relevance. If sources conflict with the project topic, flag the mismatch, keep those sources separate, and do not claim they support the project question. Distinguish source-reported findings from your interpretation.';
  const generated = await generateFeatureResult('research-questions', context, `${instructions[body.action]} ${evidenceIntegrity}`);
  return res.json({ action: body.action, result: generated.result, aiProvider: 'Google Gemini', aiModel: generated.model, requiresResearcherReview: true });
}));
router.get('/reports', requireDatabase, authenticate, wrap(async (req, res) => {
  const querySchema = z.object({
    projectId: projectIdSchema.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  });
  const query = querySchema.parse(req.query);
  const filter: Record<string, unknown> = { ownerId: req.userId, workspaceId: req.workspaceId };
  if (query.projectId) filter.projectId = query.projectId;
  const [items, total] = await Promise.all([
    Report.find(filter).sort({ updatedAt: -1 }).skip((query.page - 1) * query.limit).limit(query.limit),
    Report.countDocuments(filter),
  ]);
  return res.json({ items, total, page: query.page, limit: query.limit });
}));
router.post('/reports', requireDatabase, authenticate, wrap(async (req, res) => {
  const input = reportCreateSchema.parse(req.body);
  const project: any = await Project.findOne({
    _id: input.projectId, ownerId: req.userId, workspaceId: req.workspaceId,
  }).lean() as any;
  if (!project) return res.status(404).json({ error: 'Project not found.' });
  const paperFilter: Record<string, unknown> = {
    projectId: input.projectId, ownerId: req.userId, workspaceId: req.workspaceId,
  };
  if (input.paperIds) paperFilter._id = { $in: input.paperIds };
  const foundPapers: any[] = await Paper.find(paperFilter).limit(101).lean() as any;
  if (!foundPapers.length) return res.status(400).json({ error: 'Select at least one saved publication for this project.' });
  if (foundPapers.length > 100) return res.status(400).json({ error: 'A report can use at most 100 publications.' });
  if (input.paperIds && foundPapers.length !== input.paperIds.length) {
    return res.status(400).json({ error: 'One or more selected publications are unavailable in this project.' });
  }
  const paperIds = input.paperIds?.map((paperId) => paperId.toLowerCase())
    || foundPapers.map((paper) => String(paper._id));
  const report = await Report.create({
    projectId: String(project._id),
    title: input.title || `${input.type === 'project' ? 'Research report' : input.type.replaceAll('-', ' ')}: ${project.title}`,
    type: input.type, status: 'Draft', depth: input.depth, scope: input.scope || 'selected-papers',
    citationStyle: input.citationStyle, language: input.language, format: input.format,
    paperIds, modules: input.modules, reportContent: '', references: [], versions: [],
    workspaceId: req.workspaceId, ownerId: req.userId,
  });
  return res.status(201).json(report);
}));
router.post('/reports/:id/generate', requireDatabase, authenticate, wrap(async (req, res) => {
  const id = projectIdSchema.parse(req.params.id);
  const filter = { _id: id, ownerId: req.userId, workspaceId: req.workspaceId };
  const original = await Report.findOne(filter);
  if (!original) return res.status(404).json({ error: 'Report not found.' });
  if (original.status === 'Archived') return res.status(409).json({ error: 'Archived reports cannot be generated.' });
  if (!original.type || !original.projectId || !Array.isArray(original.paperIds) || !original.paperIds.length) {
    return res.status(400).json({ error: 'This legacy report has no saved draft configuration to generate.' });
  }
  if (original.status === 'Generating') {
    if (!isReportGenerationStale(original.generationStartedAt)) {
      return res.status(409).json({ error: 'This report is already generating.' });
    }
    const staleFailure = {
      code: 'GENERATION_STALE',
      message: 'The previous generation attempt stopped before finishing. Retry generation to continue.',
      retryable: true,
      failedAt: new Date(),
    };
    const staleFilter: Record<string, unknown> = { ...filter, status: 'Generating' };
    if (original.generationStartedAt) staleFilter.generationStartedAt = original.generationStartedAt;
    else staleFilter.$or = [{ generationStartedAt: { $exists: false } }, { generationStartedAt: null }];
    const recovered = await Report.findOneAndUpdate(
      staleFilter,
      { $set: { status: 'Failed', failure: staleFailure }, $unset: { generationRunId: 1 }, $currentDate: { updatedAt: true } },
      { new: true },
    );
    if (!recovered) return res.status(409).json({ error: 'The report generation state changed. Retry the request.' });
  }
  const generationStartedAt = new Date();
  const generationRunId = randomBytes(16).toString('hex');
  const lock = await Report.updateOne({ ...filter, status: { $ne: 'Generating' } }, {
    $set: { status: 'Generating', generationStartedAt, generationRunId },
    $unset: { failure: 1 },
    $currentDate: { updatedAt: true },
  });
  if (!lock.modifiedCount) {
    const current = await Report.findOne(filter).select('status');
    return current ? res.status(409).json({ error: 'This report is already generating.' }) : res.status(404).json({ error: 'Report not found.' });
  }

  let failureCode = 'SOURCE_LOAD_FAILED';
  let failureMessage = 'Saved report sources could not be loaded. Check project and publication availability, then retry.';
  try {
    const project: any = await Project.findOne({
      _id: original.projectId, ownerId: req.userId, workspaceId: req.workspaceId,
    }).lean() as any;
    if (!project) {
      failureCode = 'PROJECT_UNAVAILABLE';
      failureMessage = 'The saved project is no longer available. Restore it or create a new report.';
      throw new Error('project-unavailable');
    }
    const loadedPapers: any[] = await Paper.find({
      _id: { $in: original.paperIds }, projectId: original.projectId,
      ownerId: req.userId, workspaceId: req.workspaceId,
    }).lean() as any;
    const paperById = new Map<string, any>(loadedPapers.map((paper) => [String(paper._id).toLowerCase(), paper]));
    const papers: any[] = original.paperIds
      .map((paperId: string) => paperById.get(paperId.toLowerCase()))
      .filter((paper: any) => paper !== undefined);
    if (!papers.length || papers.length !== original.paperIds.length) {
      failureCode = 'PUBLICATIONS_UNAVAILABLE';
      failureMessage = 'One or more selected publications are no longer available in this project.';
      throw new Error('publications-unavailable');
    }
    const paperIds = papers.map((paper) => String(paper._id));
    const modules: string[] = original.modules || [];
    const includeAnalyses = modules.some((module) => ['paper-summary', 'methodology', 'literature-comparison'].includes(module));
    const includeGaps = modules.includes('research-gap');
    const includeQuestions = modules.includes('research-questions');
    const includeCitations = modules.includes('citation-analysis');
    const includeLiteratureReview = modules.includes('literature-review');
    const selectedIds = new Set(paperIds.map((paperId) => paperId.toLowerCase()));
    const requestedFeatureNames = [
      ...(modules.includes('literature-comparison') ? ['literature-comparison'] : []),
      ...(includeGaps ? ['research-gap'] : []),
      ...(includeQuestions ? ['research-questions'] : []),
    ];
    const [analyses, aiFeatureResults, savedGaps, storedQuestions, citationRecords, savedReview] = await Promise.all([
      includeAnalyses
        ? Analysis.find({ paperId: { $in: paperIds }, ownerId: req.userId, workspaceId: req.workspaceId }).sort({ createdAt: -1 }).limit(300).lean()
        : Promise.resolve([]),
      requestedFeatureNames.length
        ? AiFeatureResult.find({
          projectId: original.projectId, ownerId: req.userId, workspaceId: req.workspaceId,
          feature: { $in: requestedFeatureNames },
        }).sort({ createdAt: -1 }).limit(40).lean()
        : Promise.resolve([]),
      includeGaps
        ? ResearchGap.find({ projectId: original.projectId, ownerId: req.userId, workspaceId: req.workspaceId }).sort({ createdAt: -1 }).limit(100).lean()
        : Promise.resolve([]),
      includeQuestions
        ? Question.find({ ownerId: req.userId, workspaceId: req.workspaceId }).sort({ createdAt: -1 }).limit(200).lean()
        : Promise.resolve([]),
      includeCitations
        ? Citation.find({ paperId: { $in: paperIds }, ownerId: req.userId, workspaceId: req.workspaceId }).sort({ createdAt: -1 }).limit(500).lean()
        : Promise.resolve([]),
      includeLiteratureReview
        ? LiteratureReviewDocument.findOne({
          projectId: original.projectId, ownerId: req.userId, workspaceId: req.workspaceId,
        }).select('-history').lean()
        : Promise.resolve(null),
    ]);
    const questions = storedQuestions.filter((question) =>
      (question.supportingPaperIds || []).some((paperId: string) => selectedIds.has(String(paperId).toLowerCase())));
    const relevantAiFeatureResults = aiFeatureResults.filter((item: any) =>
      item.feature !== 'literature-comparison'
      || (item.paperIds || []).length > 0
        && (item.paperIds || []).every((paperId: unknown) => selectedIds.has(String(paperId).toLowerCase())));
    const relevantGaps = savedGaps.filter((gap) => {
      const supportingIds = (gap.supportingPaperIds || []).map((paperId: unknown) => String(paperId).toLowerCase());
      return !supportingIds.length || supportingIds.some((paperId: string) => selectedIds.has(paperId));
    });
    const sourceTypes = ['project-metadata', 'selected-publication-metadata'];
    if (includeAnalyses) sourceTypes.push('stored-paper-analyses');
    if (includeGaps) sourceTypes.push('saved-research-gaps');
    if (includeQuestions) sourceTypes.push('saved-research-questions');
    if (includeCitations) sourceTypes.push('saved-citations', 'paper-citation-metadata');
    if (modules.includes('literature-comparison')) sourceTypes.push('saved-literature-comparisons');

    const paperSources = papers.map((paper) => {
      const source: Record<string, unknown> = {
        paperId: String(paper._id), title: paper.title, authors: paper.authors || [],
        publicationYear: paper.publicationYear, venue: paper.venue, doi: paper.doi,
        publicationUrl: paper.publicationUrl, abstract: paper.abstract, keywords: paper.keywords || [],
        identifiers: paper.identifiers, discoveredIdentifiers: paper.discoveredIdentifiers,
      };
      if (includeCitations) {
        Object.assign(source, {
          metadataStatus: paper.metadataStatus, metadataProvider: paper.metadataProvider,
          metadataVerificationMethod: paper.metadataVerificationMethod,
          citationMetadataSource: paper.citationMetadataSource, citationRetrievedAt: paper.citationRetrievedAt,
          citationMetadataError: paper.citationMetadataError, citationCount: paper.citationCount,
          referenceCount: paper.referenceCount, referencedWorks: paper.referencedWorks,
          citingWorks: paper.citingWorks, citingSource: paper.citingSource,
        });
      }
      if (includeAnalyses) {
        source.analyses = analyses.filter((analysis: any) => String(analysis.paperId) === String(paper._id)).map((analysis: any) => ({
          researchObjective: analysis.researchObjective, methodology: analysis.methodology,
          datasets: analysis.datasets, findings: analysis.findings, limitations: analysis.limitations,
          futureWork: analysis.futureWork, contributions: analysis.contributions,
          sourceReferences: analysis.sourceReferences, analysisStatus: analysis.analysisStatus,
          confidence: analysis.confidence, deepAnalysis: analysis.deepAnalysis,
        }));
      }
      return source;
    });
    const sourceReferencesByPaper = new Map<string, string[]>(
      paperSources.map((source: any) => [
        String(source.paperId),
        (source.analyses || []).flatMap((analysis: any) => analysis.sourceReferences || [])
          .filter((reference: unknown): reference is string => typeof reference === 'string'),
      ]),
    );
    const review = savedReview as any;
    const reviewPaperIds = (review?.selectedPaperIds || []).map((paperId: unknown) => String(paperId));
    const reviewMatchesSelection = reviewPaperIds.length > 0
      && reviewPaperIds.every((paperId: string) => selectedIds.has(paperId.toLowerCase()));
    if (includeLiteratureReview && reviewMatchesSelection) sourceTypes.push('saved-literature-review');
    const sourceReview = review ? {
      included: reviewMatchesSelection,
      ...(reviewMatchesSelection ? {
        title: review.title, revision: review.revision, selectedPaperIds: reviewPaperIds,
        sections: review.sections, notes: review.notes, themes: review.themes, analyses: review.analyses,
      } : {
        title: review.title, selectedPaperIds: reviewPaperIds,
        reason: 'Saved synthesis has no selected source IDs or references publications outside this report’s selected source set.',
      }),
    } : null;
    const sources = {
      project: {
        projectId: String(project._id), title: project.title, topic: project.topic,
        description: project.description, objectives: project.objectives, keywords: project.keywords,
        domain: project.domain, status: project.status,
      },
      sourcePaperIds: paperIds,
      papers: paperSources,
      includedModules: modules,
      includedSourceTypes: sourceTypes,
      ...(includeGaps ? {
        researchGaps: relevantGaps.map((gap: any) => ({
          gapId: String(gap._id), title: gap.title, description: gap.description,
          category: gap.category, strength: gap.strength,
          supportingPaperIds: (gap.supportingPaperIds || []).map((paperId: unknown) => String(paperId))
            .filter((paperId: string) => selectedIds.has(paperId.toLowerCase())),
        })),
      } : {}),
      ...(relevantAiFeatureResults.length ? {
        aiFeatureResults: relevantAiFeatureResults.map((item: any) => ({
          feature: item.feature, paperIds: (item.paperIds || []).map((paperId: unknown) => String(paperId)),
          result: item.result, createdAt: item.createdAt,
        })),
      } : {}),
      ...(includeQuestions ? {
        storedQuestions: questions.map((item: any) => ({
          question: item.question, motivation: item.motivation, relatedGapId: item.relatedGapId,
          supportingPaperIds: item.supportingPaperIds, proposedMethodology: item.proposedMethodology,
          feasibility: item.feasibility, status: item.status,
        })),
      } : {}),
      ...(includeCitations ? {
        citations: citationRecords.map((item: any) => ({
          paperId: String(item.paperId), citedPaperId: item.citedPaperId ? String(item.citedPaperId) : undefined,
          style: item.style, formattedText: item.formattedText, createdAt: item.createdAt,
        })),
      } : {}),
      ...(includeLiteratureReview ? { literatureReview: sourceReview } : {}),
      generation: { generationStartedAt, includedModules: modules, includedSourceTypes: sourceTypes },
    };
    failureCode = 'MODEL_GENERATION_FAILED';
    failureMessage = 'AI report generation failed. Please retry; the saved source bundle is retained.';
    if (!await Report.exists({ ...filter, status: 'Generating', generationRunId })) {
      return res.status(409).json({ error: 'This generation attempt is no longer active.' });
    }
    const sourceUpdate = await Report.updateOne(
      { ...filter, status: 'Generating', generationRunId }, { $set: { sources } },
    );
    if (!sourceUpdate.matchedCount) {
      return res.status(409).json({ error: 'This generation attempt is no longer active.' });
    }
    const type = original.type as ReportType;
    const { report: generated, model } = await generateStructuredReport({
      type, depth: original.depth || 'standard', scope: original.scope || undefined,
      language: original.language || 'English', modules, sources,
    });
    failureCode = 'OUTPUT_VALIDATION_FAILED';
    failureMessage = 'Generated report did not meet the evidence requirements. Retry with a narrower source selection.';
    validateGeneratedReport(generated, type, paperIds, sourceReferencesByPaper);
    const generatedAt = new Date();
    const provenance = {
      ...sources,
      generation: { generationStartedAt, provider: 'Google Gemini', model, generatedAt, includedModules: modules, includedSourceTypes: sourceTypes },
    };
    const references = formatReportReferences(papers.map((paper) => ({
      paperId: String(paper._id), title: paper.title, authors: paper.authors,
      publicationYear: paper.publicationYear, venue: paper.venue, doi: paper.doi,
      publicationUrl: paper.publicationUrl,
      identifiers: paper.identifiers as Record<string, string | undefined> | undefined,
    })), original.citationStyle || 'APA');
    const reportContent = renderReportMarkdown(generated, references, paperIds);
    failureCode = 'REPORT_SAVE_FAILED';
    failureMessage = 'The generated report could not be saved. Please retry.';
    const report = await Report.findOne({ ...filter, status: 'Generating', generationRunId });
    if (!report) {
      const exists = await Report.exists(filter);
      return exists
        ? res.status(409).json({ error: 'This generation attempt is no longer active.' })
        : res.status(404).json({ error: 'Report not found.' });
    }
    if (report.reportContent && report.reportContent !== reportContent) {
      report.versions.push({
        title: report.title, status: report.status, reportContent: report.reportContent,
        references: report.references || [], sources: report.sources,
        generatedAt: report.generatedAt, savedAt: new Date(),
      });
    }
    report.reportContent = reportContent;
    report.references = references;
    report.sources = provenance;
    report.status = 'Completed';
    report.generatedAt = generatedAt;
    report.failure = undefined;
    await report.save();
    await Report.updateOne({ ...filter, status: 'Completed', generationRunId }, { $unset: { generationRunId: 1 } });
    return res.json(report);
  } catch (error) {
    const failure = {
      code: failureCode, message: failureMessage, retryable: true, failedAt: new Date(),
    };
    console.error('Report generation failed.', {
      reportId: id, phase: failureCode,
      errorName: error instanceof Error ? error.name : 'UnknownError',
    });
    const report = await Report.findOneAndUpdate(
      { ...filter, status: 'Generating', generationRunId },
      { $set: { status: 'Failed', failure }, $unset: { generationRunId: 1 }, $currentDate: { updatedAt: true } },
      { new: true },
    );
    if (!report) {
      const exists = await Report.exists(filter);
      return exists
        ? res.status(409).json({ error: 'This generation attempt is no longer active.' })
        : res.status(404).json({ error: 'Report not found.' });
    }
    return res.status(502).json({ error: failure.message, report });
  }
}));
router.get('/reports/:id', requireDatabase, authenticate, wrap(async (req, res) => {
  const report = await Report.findOne({
    _id: projectIdSchema.parse(req.params.id), ownerId: req.userId, workspaceId: req.workspaceId,
  });
  return report ? res.json(report) : res.status(404).json({ error: 'Report not found.' });
}));
router.patch('/reports/:id', requireDatabase, authenticate, wrap(async (req, res) => {
  const id = projectIdSchema.parse(req.params.id);
  const changes = reportPatchSchema.parse(req.body);
  const report = await Report.findOne({ _id: id, ownerId: req.userId, workspaceId: req.workspaceId });
  if (!report) return res.status(404).json({ error: 'Report not found.' });
  if (report.status === 'Generating') return res.status(409).json({ error: 'A generating report cannot be edited.' });
  if (changes.reportContent !== undefined && changes.reportContent !== report.reportContent) {
    report.versions.push({
      title: report.title, status: report.status, reportContent: report.reportContent || '',
      references: report.references || [], sources: report.sources,
      generatedAt: report.generatedAt, savedAt: new Date(),
    });
  }
  if (changes.title !== undefined) report.title = changes.title;
  if (changes.status !== undefined) report.status = changes.status;
  if (changes.reportContent !== undefined) report.reportContent = changes.reportContent;
  await report.save();
  return res.json(report);
}));
router.post('/reports/:id/duplicate', requireDatabase, authenticate, wrap(async (req, res) => {
  const source = await Report.findOne({
    _id: projectIdSchema.parse(req.params.id), ownerId: req.userId, workspaceId: req.workspaceId,
  });
  if (!source) return res.status(404).json({ error: 'Report not found.' });
  const duplicate = await Report.create({
    projectId: source.projectId, title: `${source.title || 'Research report'} (Copy)`,
    reportContent: source.reportContent || '', references: source.references || [],
    type: source.type, status: 'Draft', depth: source.depth, scope: source.scope,
    citationStyle: source.citationStyle, language: source.language, format: source.format,
    paperIds: source.paperIds || [], modules: source.modules || [],
    sources: source.sources, generatedAt: source.generatedAt, versions: [],
    workspaceId: req.workspaceId, ownerId: req.userId,
  });
  return res.status(201).json(duplicate);
}));
router.delete('/reports/:id', requireDatabase, authenticate, wrap(async (req, res) => {
  const report = await Report.findOneAndDelete({
    _id: projectIdSchema.parse(req.params.id), ownerId: req.userId, workspaceId: req.workspaceId,
  });
  return report ? res.json({ success: true }) : res.status(404).json({ error: 'Report not found.' });
}));

router.use('/citations', requireDatabase, citationRoutes);
router.use('/research-gaps', requireDatabase, researchGapRoutes);
router.use('/quizzes', requireDatabase, quizRoutes);
router.use('/ai', aiRoutes);
router.use(supportRoutes);
router.use(reviewRoutes);
export default router;
