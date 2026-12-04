import { Analysis, Paper } from '../../model/index.js';
import { AppError } from '../../Utils/AppError.js';
import { runPaperAnalysis } from './aiOrchestrator.service.js';
import { analyzeVisualElements } from './visualIntelligence.service.js';

export async function analyzeSavedPaper(paperId: string, ownerId: string, workspaceId: string) {
  const paper = await Paper.findOne({ _id: paperId, ownerId, workspaceId })
    .select('title authors abstract publicationYear venue extractedText fileName publicationUrl +pdfData')
    .lean().exec() as any;
  if (!paper) throw new AppError(404, 'Paper not found.');

  const maxSourceChars = process.env.VERCEL ? 36_000 : 80_000;
  const sourceText = (paper.extractedText || paper.abstract || '').trim().slice(0, maxSourceChars);
  if (sourceText.length < 80) {
    throw new AppError(422, 'This paper needs an abstract or extracted text of at least 80 characters before analysis.');
  }

  const visualFallback = {
    hasVisualElements: false,
    summary: paper.pdfData
      ? 'Visual extraction timed out; text-based paper analysis completed.'
      : 'No uploaded PDF binary is attached to this record; text-based paper analysis completed.',
    totalFigures: 0,
    totalTables: 0,
    figures: [],
    tables: [],
    integratedFindings: [],
    limitations: [
      paper.pdfData
        ? 'Visual figure extraction exceeded the serverless time budget.'
        : 'Upload a PDF to enable visual figure and table extraction.',
    ],
  };

  const visualPromise = paper.pdfData
    ? Promise.race([
        analyzeVisualElements(paper.pdfData, paper.title, sourceText),
        new Promise<Awaited<ReturnType<typeof analyzeVisualElements>>>((resolve) =>
          setTimeout(() => resolve(visualFallback), process.env.VERCEL ? 14_000 : 45_000),
        ),
      ])
    : Promise.resolve(visualFallback);

  const [{ analysis, model }, visualAnalysis] = await Promise.all([
    runPaperAnalysis({
      title: paper.title,
      authors: paper.authors || [],
      abstract: paper.abstract,
      publicationYear: paper.publicationYear,
      venue: paper.venue,
      sourceText,
    }),
    visualPromise,
  ]);

  const enrichedDeepAnalysis = {
    ...analysis,
    visualAnalysis,
  };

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
    deepAnalysis: enrichedDeepAnalysis,
    visualAnalysis,
    aiProvider: 'Google Gemini',
    aiModel: model,
  });

  return savedAnalysis;
}
