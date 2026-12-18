import { createHash } from 'node:crypto';
import { Analysis, Paper } from '../../model/index.js';
import { AppError } from '../../Utils/AppError.js';
import { fetchPdfBufferFromPaper } from '../../Services/blobPdfService.js';
import {
  evaluatePaperAnalysisReadiness,
  MIN_ANALYSIS_TEXT_CHARS,
} from '../../Utils/paperTextValidation.js';
import { DEFAULT_ANALYSIS_PREFERENCES, type AnalysisPreferences } from '../Types/paper.types.js';
import { runPaperAnalysis } from './aiOrchestrator.service.js';
import { analyzeVisualElements, type VisualProcessingStage } from './visualIntelligence.service.js';

const VISUAL_PROMPT_VERSION = 'visual-intelligence-v3';

export async function analyzeSavedPaper(
  paperId: string,
  ownerId: string,
  workspaceId: string,
  analysisPreferences: AnalysisPreferences = DEFAULT_ANALYSIS_PREFERENCES,
) {
  const paper = await Paper.findOne({ _id: paperId, ownerId, workspaceId })
    .select('title authors abstract publicationYear venue extractedText fileName publicationUrl uploadStatus processingStatus hasPdf blobUrl blobPathname uploadId')
    .lean().exec() as any;
  if (!paper) throw new AppError(404, 'Paper not found.');

  const readiness = evaluatePaperAnalysisReadiness(paper);
  if (!readiness.ready) {
    throw new AppError(422, readiness.reason || 'This paper needs an abstract or extracted text of at least 80 characters before analysis.');
  }

  const maxSourceChars = process.env.VERCEL ? 60_000 : 80_000;
  const preferredText = readiness.extractedChars >= MIN_ANALYSIS_TEXT_CHARS ? paper.extractedText : paper.abstract;
  const sourceText = (preferredText || '').trim().slice(0, maxSourceChars);

  const normalizedPrefs: AnalysisPreferences = {
    ...DEFAULT_ANALYSIS_PREFERENCES,
    ...analysisPreferences,
    customInstructions: analysisPreferences.customInstructions?.trim() || '',
  };

  const { analysis, model } = await runPaperAnalysis({
    title: paper.title,
    authors: paper.authors || [],
    abstract: paper.abstract,
    publicationYear: paper.publicationYear,
    venue: paper.venue,
    sourceText,
    analysisPreferences: normalizedPrefs,
  });

  const savedAnalysis = await Analysis.create({
    paperId: paper._id,
    workspaceId,
    ownerId,
    researchObjective: analysis.objective,
    methodology: analysis.methodology,
    datasets: analysis.datasets,
    findings: analysis.findings,
    limitations: analysis.limitations,
    futureWork: analysis.futureWork,
    contributions: analysis.contributions,
    sourceReferences: [paper.fileName || paper.publicationUrl || paper.title],
    analysisStatus: 'Gemini-assisted; researcher review required',
    confidence: analysis.overallConfidence,
    deepAnalysis: { ...analysis, analysisPreferences: normalizedPrefs },
    aiProvider: 'Google Gemini',
    aiModel: model,
  });

  return savedAnalysis;
}

export async function analyzeSavedPaperVisuals(
  paperId: string,
  ownerId: string,
  workspaceId: string,
  analysisId?: string,
) {
  const paper = await Paper.findOne({ _id: paperId, ownerId, workspaceId })
    .select('title abstract extractedText +pdfData blobUrl blobPathname hasPdf uploadId ownerId')
    .lean().exec() as any;
  if (!paper) throw new AppError(404, 'Paper not found.');

  const pdfBuffer = await fetchPdfBufferFromPaper(paper).catch(() => null);
  const sourceText = (paper.extractedText || paper.abstract || '').trim().slice(0, 60_000);
  const filter = analysisId ? { _id: analysisId, paperId, ownerId, workspaceId } : { paperId, ownerId, workspaceId };
  const current = await Analysis.findOne(filter).select('visualAnalysis deepAnalysis.summary deepAnalysis.researchArea deepAnalysis.objective deepAnalysis.methodology deepAnalysis.findings deepAnalysis.resultsDetails deepAnalysis.implications deepAnalysis.limitations').sort({ createdAt: -1 }).lean() as any;
  if (!current) throw new AppError(404, 'Run a paper analysis before requesting visual analysis.');

  const sourceFingerprint = pdfBuffer ? createHash('sha256').update(pdfBuffer).digest('hex') : '';
  const currentVisual = current.visualAnalysis ?? current.deepAnalysis?.visualAnalysis;
  if (currentVisual?.status === 'processing' && currentVisual.sourceFingerprint === sourceFingerprint && Date.now() - Date.parse(currentVisual.startedAt || '') < 3 * 60_000) return currentVisual;
  if (currentVisual?.status === 'complete' && currentVisual.sourceFingerprint === sourceFingerprint && currentVisual.promptVersion === VISUAL_PROMPT_VERSION) return currentVisual;

  if (pdfBuffer) {
    const previous = await Analysis.find({ paperId, ownerId, workspaceId, _id: { $ne: current._id } })
      .select('visualAnalysis deepAnalysis.visualAnalysis').sort({ createdAt: -1 }).limit(20).lean() as any[];
    const reusable = previous.map((item) => item.visualAnalysis ?? item.deepAnalysis?.visualAnalysis)
      .find((visual) => visual?.status === 'complete' && visual.sourceFingerprint === sourceFingerprint && visual.promptVersion === VISUAL_PROMPT_VERSION);
    if (reusable) {
      await Analysis.findOneAndUpdate(filter, { $set: { visualAnalysis: reusable, 'deepAnalysis.visualAnalysis': reusable } }, { sort: { createdAt: -1 } });
      return reusable;
    }
  }

  const visualFallback = {
    hasVisualElements: false,
    summary: pdfBuffer ? 'Visual extraction did not finish within the request window; text-based analysis remains available.' : 'No uploaded PDF binary is attached to this record; text-based analysis remains available.',
    totalFigures: 0,
    totalTables: 0,
    totalCharts: 0,
    totalDiagrams: 0,
    figures: [],
    tables: [],
    integratedFindings: [],
    limitations: [
      pdfBuffer
        ? 'Visual processing exceeded the available request window. Retry the visual analysis or use a smaller PDF.'
        : 'Upload a PDF to enable visual figure and table extraction.',
    ],
  };

  const processingState = {
    status: 'processing', stage: 'reading_pdf', completedStages: [], startedAt: new Date().toISOString(),
    sourceFingerprint: sourceFingerprint || undefined, promptVersion: VISUAL_PROMPT_VERSION,
    summary: 'Reading the original PDF before extracting visual evidence.', hasVisualElements: false,
    totalFigures: 0, totalTables: 0, totalCharts: 0, totalDiagrams: 0,
    figures: [], tables: [], integratedFindings: [], limitations: [],
  };
  await Analysis.findOneAndUpdate(filter, { $set: { visualAnalysis: processingState, 'deepAnalysis.visualAnalysis': processingState } }, { sort: { createdAt: -1 } });

  const analysisContext = current.deepAnalysis ? JSON.stringify({
    summary: current.deepAnalysis.summary, researchArea: current.deepAnalysis.researchArea,
    objective: current.deepAnalysis.objective, methodology: current.deepAnalysis.methodology,
    findings: current.deepAnalysis.findings, resultsDetails: current.deepAnalysis.resultsDetails,
    implications: current.deepAnalysis.implications, limitations: current.deepAnalysis.limitations,
  }).slice(0, 10_000) : '';

  const completedStages = new Set<VisualProcessingStage>();
  let didTimeOut = false;
  const reportStage = async (stage: VisualProcessingStage) => {
    if (didTimeOut) return;
    const order: VisualProcessingStage[] = ['reading_pdf', 'extracting_text', 'detecting_visual_pages', 'rendering_pages', 'interpreting_with_gemini', 'integrating_findings'];
    const index = order.indexOf(stage);
    order.slice(0, index).forEach((completed) => completedStages.add(completed));
    const progress = [...completedStages];
    await Analysis.findOneAndUpdate(filter, { $set: {
      'visualAnalysis.status': 'processing', 'visualAnalysis.stage': stage, 'visualAnalysis.completedStages': progress,
      'deepAnalysis.visualAnalysis.status': 'processing', 'deepAnalysis.visualAnalysis.stage': stage,
      'deepAnalysis.visualAnalysis.completedStages': progress,
    } }, { sort: { createdAt: -1 } });
  };
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<Awaited<ReturnType<typeof analyzeVisualElements>>>((resolve) => {
    timeoutId = setTimeout(() => { didTimeOut = true; resolve({
      ...visualFallback,
      limitations: [...visualFallback.limitations, 'The visual analysis exceeded the serverless request window and can be retried.'],
    } as Awaited<ReturnType<typeof analyzeVisualElements>>); }, process.env.VERCEL ? 48_000 : 60_000);
  });
  const visualResult = pdfBuffer
    ? await Promise.race([analyzeVisualElements(pdfBuffer, paper.title, sourceText, analysisContext, reportStage), timedOut])
    : visualFallback;
  if (timeoutId) clearTimeout(timeoutId);
  const visualAnalysis = {
    ...visualResult,
    status: pdfBuffer && !visualResult.limitations.some((item) => /request window|could not complete/i.test(item)) ? 'complete' : 'failed',
    stage: pdfBuffer && !visualResult.limitations.some((item) => /request window|could not complete/i.test(item)) ? 'complete' : 'failed',
    completedStages: pdfBuffer && !visualResult.limitations.some((item) => /request window|could not complete/i.test(item)) ? [...completedStages, 'saving_results'] : [...completedStages],
    sourceFingerprint: sourceFingerprint || undefined,
    promptVersion: VISUAL_PROMPT_VERSION,
  };
  const storedVisualAnalysis = {
    ...visualAnalysis,
    figures: visualAnalysis.figures.map(({ imageDataUrl: _imageDataUrl, pageImageDataUrl: _pageImageDataUrl, ...figure }) => figure),
  };
  await Analysis.findOneAndUpdate(
    filter,
    { $set: { visualAnalysis: storedVisualAnalysis, 'deepAnalysis.visualAnalysis': storedVisualAnalysis } },
    { sort: { createdAt: -1 } },
  );

  return visualAnalysis;
}
