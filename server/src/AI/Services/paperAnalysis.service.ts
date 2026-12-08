import { Analysis, Paper } from '../../model/index.js';
import { AppError } from '../../Utils/AppError.js';
import { fetchPdfBufferFromPaper } from '../../Services/blobPdfService.js';
import { DEFAULT_ANALYSIS_PREFERENCES, type AnalysisPreferences } from '../Types/paper.types.js';
import { runPaperAnalysis } from './aiOrchestrator.service.js';
import { analyzeVisualElements } from './visualIntelligence.service.js';

export async function analyzeSavedPaper(
  paperId: string,
  ownerId: string,
  workspaceId: string,
  analysisPreferences: AnalysisPreferences = DEFAULT_ANALYSIS_PREFERENCES,
) {
  const paper = await Paper.findOne({ _id: paperId, ownerId, workspaceId })
    .select('title authors abstract publicationYear venue extractedText fileName publicationUrl')
    .lean().exec() as any;
  if (!paper) throw new AppError(404, 'Paper not found.');

  const maxSourceChars = process.env.VERCEL ? 60_000 : 80_000;
  const sourceText = (paper.extractedText || paper.abstract || '').trim().slice(0, maxSourceChars);
  if (sourceText.length < 80) {
    throw new AppError(422, 'This paper needs an abstract or extracted text of at least 80 characters before analysis.');
  }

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
    .select('title abstract extractedText +pdfData blobUrl hasPdf')
    .lean().exec() as any;
  if (!paper) throw new AppError(404, 'Paper not found.');

  const pdfBuffer = await fetchPdfBufferFromPaper(paper).catch(() => null);
  const sourceText = (paper.extractedText || paper.abstract || '').trim().slice(0, 60_000);
  const visualFallback = {
    hasVisualElements: false,
    summary: pdfBuffer
      ? 'Visual extraction timed out; text-based paper analysis completed.'
      : 'No uploaded PDF binary is attached to this record; text-based paper analysis completed.',
    totalFigures: 0,
    totalTables: 0,
    figures: [],
    tables: [],
    integratedFindings: [],
    limitations: [
      pdfBuffer
        ? 'Visual figure extraction exceeded the serverless time budget.'
        : 'Upload a PDF to enable visual figure and table extraction.',
    ],
  };

  const visualAnalysis = pdfBuffer
    ? await Promise.race([
        analyzeVisualElements(pdfBuffer, paper.title, sourceText),
        new Promise<Awaited<ReturnType<typeof analyzeVisualElements>>>((resolve) =>
          setTimeout(() => resolve(visualFallback), process.env.VERCEL ? 45_000 : 60_000),
        ),
      ])
    : visualFallback;

  const filter = analysisId
    ? { _id: analysisId, paperId, ownerId, workspaceId }
    : { paperId, ownerId, workspaceId };
  await Analysis.findOneAndUpdate(
    filter,
    { $set: { visualAnalysis, 'deepAnalysis.visualAnalysis': visualAnalysis } },
    { sort: { createdAt: -1 } },
  );

  return visualAnalysis;
}
