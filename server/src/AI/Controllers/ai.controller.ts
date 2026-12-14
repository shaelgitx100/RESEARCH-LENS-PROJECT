import { z } from 'zod';
import { asyncHandler } from '../../Utils/asyncHandler.js';
import { AppError } from '../../Utils/AppError.js';
import { analyzeSavedPaper, analyzeSavedPaperVisuals } from '../Services/paperAnalysis.service.js';
import { DEFAULT_ANALYSIS_PREFERENCES } from '../Types/paper.types.js';
import { aiFeatureNames } from '../Types/feature.types.js';
import { validateAiFeatureRequest } from '../Validators/ai.validator.js';
import { runAiFeature } from '../Services/aiFeatureOrchestrator.service.js';
import { AiFeatureResult, Analysis, Paper } from '../../model/index.js';
import { fetchPdfBufferFromPaper } from '../../Services/blobPdfService.js';
import { createPdfParser } from '../../Utils/pdfParser.js';
import { renderPdfPageImage } from '../Services/visualIntelligence.service.js';
import { getGeminiClient } from '../../Config/gemini.js';
import { generateWithGeminiFallback } from '../Clients/geminiRequest.js';
import { RESEARCH_ASSISTANT_SYSTEM_PROMPT } from '../Prompts/system.prompt.js';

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

const visualFigureParams = paperParamsSchema.extend({ figureId: z.string().min(1).max(60) });
const visualFigureQuestionSchema = z.object({ analysisId: z.string().regex(/^[a-f\d]{24}$/i), question: z.string().trim().min(3).max(1000) });

export const askVisualFigureController = asyncHandler(async (req, res) => {
  const params = visualFigureParams.safeParse(req.params);
  const body = visualFigureQuestionSchema.safeParse(req.body);
  if (!params.success || !body.success) throw new AppError(400, 'Provide a valid figure and a question of 3–1000 characters.');
  const scope = { _id: body.data.analysisId, paperId: params.data.paperId, ownerId: req.userId, workspaceId: req.workspaceId };
  const [analysis, paper] = await Promise.all([
    Analysis.findOne(scope).select('visualAnalysis deepAnalysis.visualAnalysis').lean() as Promise<any>,
    Paper.findOne({ _id: params.data.paperId, ownerId: req.userId, workspaceId: req.workspaceId }).select('title +pdfData blobUrl extractedText uploadId ownerId').lean() as Promise<any>,
  ]);
  if (!analysis || !paper) throw new AppError(404, 'Paper analysis not found.');
  const visual = analysis.visualAnalysis ?? analysis.deepAnalysis?.visualAnalysis;
  const figure = visual?.figures?.find((item: any) => item.figureId === params.data.figureId);
  if (!figure) throw new AppError(404, 'The figure is not part of this saved analysis.');

  const pdf = await fetchPdfBufferFromPaper(paper).catch(() => null);
  let pageText = '';
  let pageImage: string | null = null;
  if (pdf) {
    const parser = await createPdfParser(pdf);
    try { pageText = (await parser.getText({ partial: [figure.sourcePage] })).pages[0]?.text?.slice(0, 5000) || ''; }
    finally { await parser.destroy().catch(() => {}); }
    pageImage = await renderPdfPageImage(pdf, figure.sourcePage).catch(() => null);
  }

  const prompt = `Answer a researcher follow-up about ${figure.figureNumber}, page ${figure.sourcePage}, in "${paper.title}". Ground the answer in the actual source-page image/text and validated figure record below. Clearly distinguish explicit source statements from interpretation; say when evidence is insufficient. Never invent values, statistical significance, citations, or causation.\n\nFIGURE RECORD:\n${JSON.stringify({ figureNumber: figure.figureNumber, title: figure.title, figureType: figure.figureType, caption: figure.caption, interpretation: figure.interpretation, extractedData: figure.extractedData }).slice(0, 8000)}\n\nPAGE TEXT:\n${pageText || '(No selectable text on source page)'}\n\nQUESTION:\n${body.data.question}`;
  const contents: Array<Record<string, unknown>> = [{ text: prompt }];
  const imageMatch = pageImage && /^data:([^;]+);base64,(.+)$/s.exec(pageImage);
  if (imageMatch) contents.push({ inlineData: { mimeType: imageMatch[1], data: imageMatch[2] } });
  const { result, model } = await generateWithGeminiFallback((selectedModel) => getGeminiClient().models.generateContent({
    model: selectedModel, contents: contents as any,
    config: { systemInstruction: RESEARCH_ASSISTANT_SYSTEM_PROMPT, temperature: 0.2, maxOutputTokens: 1200 },
  }));
  const answer = (result.text || '').trim();
  if (!answer) throw new AppError(502, 'Gemini returned no figure answer.');
  res.json({ answer, model, page: figure.sourcePage });
});

export const saveVisualFigureNotesController = asyncHandler(async (req, res) => {
  const params = visualFigureParams.safeParse(req.params);
  const body = z.object({ analysisId: z.string().regex(/^[a-f\d]{24}$/i), notes: z.string().max(5000) }).safeParse(req.body);
  if (!params.success || !body.success) throw new AppError(400, 'Invalid figure notes request.');
  const scope = { _id: body.data.analysisId, paperId: params.data.paperId, ownerId: req.userId, workspaceId: req.workspaceId };
  const analysis = await Analysis.findOne(scope).select('visualAnalysis deepAnalysis.visualAnalysis').lean() as any;
  if (!analysis) throw new AppError(404, 'Paper analysis not found.');
  const visual = analysis.visualAnalysis ?? analysis.deepAnalysis?.visualAnalysis;
  if (!visual?.figures?.some((item: any) => item.figureId === params.data.figureId)) throw new AppError(404, 'The figure is not part of this saved analysis.');
  const nextVisual = { ...visual, figures: visual.figures.map((item: any) => item.figureId === params.data.figureId ? { ...item, researcherNotes: body.data.notes } : item) };
  await Analysis.updateOne(scope, { $set: { visualAnalysis: nextVisual, 'deepAnalysis.visualAnalysis': nextVisual } });
  res.json({ researcherNotes: body.data.notes });
});
