import { z } from 'zod';
import { asyncHandler } from '../../Utils/asyncHandler.js';
import { AppError } from '../../Utils/AppError.js';
import { analyzeSavedPaper, analyzeSavedPaperVisuals } from '../Services/paperAnalysis.service.js';
import { DEFAULT_ANALYSIS_PREFERENCES } from '../Types/paper.types.js';
import { aiFeatureNames } from '../Types/feature.types.js';
import { validateAiFeatureRequest } from '../Validators/ai.validator.js';
import { runAiFeature } from '../Services/aiFeatureOrchestrator.service.js';
import { AiFeatureResult } from '../../model/index.js';

const paperParamsSchema = z.object({
  paperId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid paper identifier.'),
});

const analysisPreferencesSchema = z.object({
  writingStyle: z.enum([
    'standard',
    'formal_academic',
    'professional',
    'detailed_analysis',
    'comprehensive_research',
    'simplified_explanation',
  ]).default('standard'),
  analysisDepth: z.enum(['concise', 'balanced', 'extensive']).default('balanced'),
  outputFormat: z.enum([
    'structured_report',
    'executive_summary',
    'academic_review',
    'bullet_point',
    'section_by_section',
    'critical_evaluation',
    'comparative_insights',
  ]).default('structured_report'),
  customInstructions: z.string().trim().max(1500, 'Custom instructions must be 1500 characters or fewer.').optional().default(''),
});

export const runAiFeatureController = asyncHandler(async (req, res) => {
  const feature = req.params.feature;
  if (!aiFeatureNames.includes(feature as typeof aiFeatureNames[number])) {
    throw new AppError(404, 'Unknown AI feature.');
  }
  const parsed = validateAiFeatureRequest(req.body);
  if (!parsed.success) throw new AppError(400, parsed.error.issues[0]?.message || 'Invalid AI feature request.');
  if (!req.userId) throw new AppError(401, 'Authentication required.');
  const { saveResult, ...request } = parsed.data;
  const result = await runAiFeature(
    feature as typeof aiFeatureNames[number],
    request,
    req.userId,
    req.workspaceId!,
    { persistResult: saveResult !== false },
  );
  res.status(saveResult === false ? 200 : 201).json({ result });
});

export const listAiFeatureResultsController = asyncHandler(async (req, res) => {
  const feature = req.params.feature;
  if (!aiFeatureNames.includes(feature as typeof aiFeatureNames[number])) throw new AppError(404, 'Unknown AI feature.');
  if (!req.userId) throw new AppError(401, 'Authentication required.');
  const items = await AiFeatureResult.find({ feature, ownerId: req.userId, workspaceId: req.workspaceId }).sort({ createdAt: -1 }).limit(20).lean();
  res.json({ items });
});

export const analyzePaperController = asyncHandler(async (req, res) => {
  const parsed = paperParamsSchema.safeParse(req.params);
  if (!parsed.success) throw new AppError(400, 'Invalid paper identifier.');
  if (!req.userId) throw new AppError(401, 'Authentication required.');
  const prefsParsed = analysisPreferencesSchema.safeParse(req.body?.analysisPreferences ?? {});
  if (!prefsParsed.success) {
    throw new AppError(400, prefsParsed.error.issues[0]?.message || 'Invalid analysis configuration.');
  }
  const analysisPreferences = { ...DEFAULT_ANALYSIS_PREFERENCES, ...prefsParsed.data };

  let analysis: Awaited<ReturnType<typeof analyzeSavedPaper>>;
  try {
    analysis = await analyzeSavedPaper(parsed.data.paperId, req.userId, req.workspaceId!, analysisPreferences);
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error('Unexpected paper analysis pipeline failure:', error);
    throw new AppError(502, 'Paper analysis failed unexpectedly. Check the API function logs for details, then try again.');
  }
  res.status(201).json({ analysis });
});

export const analyzePaperVisualController = asyncHandler(async (req, res) => {
  const parsed = paperParamsSchema.safeParse(req.params);
  if (!parsed.success) throw new AppError(400, 'Invalid paper identifier.');
  if (!req.userId) throw new AppError(401, 'Authentication required.');
  const analysisId = typeof req.body?.analysisId === 'string' && /^[a-f\d]{24}$/i.test(req.body.analysisId)
    ? req.body.analysisId
    : undefined;

  const visualAnalysis = await analyzeSavedPaperVisuals(parsed.data.paperId, req.userId, req.workspaceId!, analysisId);
  res.json({ visualAnalysis });
});
