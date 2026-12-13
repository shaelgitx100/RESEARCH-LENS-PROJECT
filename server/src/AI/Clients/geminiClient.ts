import { getGeminiClient } from '../../Config/gemini.js';
import { AppError } from '../../Utils/AppError.js';
import { paperAnalysisResponseSchema, paperAnalysisSchema, type PaperAnalysisResult } from '../Types/analysis.types.js';
import type { PaperAnalysisInput } from '../Types/paper.types.js';
import { buildPaperAnalysisPrompt } from '../Prompts/paperAnalysis.prompt.js';
import { RESEARCH_ASSISTANT_SYSTEM_PROMPT } from '../Prompts/system.prompt.js';
import { validateEvidenceQuotes } from '../Utils/evidenceValidator.js';
import { parseStructuredResponse } from '../Utils/responseParser.js';
import { estimateTokens } from '../Utils/textChunker.js';
import { generateWithGeminiFallback, geminiErrorStatus } from './geminiRequest.js';

export interface PaperAnalysisGenerationResult {
  analysis: PaperAnalysisResult;
  model: string;
  estimatedInputTokens: number;
  usageMetadata?: unknown;
}

export async function summarizeChunkForSynthesis(
  chunkText: string,
  chunkIndex: number,
  totalChunks: number,
  pageRange: string,
  paperTitle: string,
  timeoutMs = 28_000,
): Promise<{ summary: string; model: string }> {
  const prompt = [
    `You are analyzing part ${chunkIndex + 1} of ${totalChunks} (${pageRange}) of the academic paper "${paperTitle}".`,
    'Extract all concrete academic details present in this excerpt: objectives, hypotheses, methodology, datasets, models/algorithms, evaluation metrics, quantitative results, limitations, and exact short verbatim quotations with their [Page N] reference.',
    'Do NOT invent or extrapolate anything not explicitly in this excerpt. Keep the summary dense and factual (max 700 words).',
    '',
    chunkText,
  ].join('\n');

  const { result: response, model } = await generateWithGeminiFallback(
    (selectedModel) =>
      getGeminiClient().models.generateContent({
        model: selectedModel,
        contents: prompt,
        config: {
          systemInstruction: RESEARCH_ASSISTANT_SYSTEM_PROMPT,
          temperature: 0.15,
          maxOutputTokens: 1600,
          abortSignal: AbortSignal.timeout(timeoutMs),
        },
      }),
    { retryAttempts: 2, baseDelayMs: 250, maxBudgetMs: timeoutMs },
  );

  return {
    summary: `[${pageRange} Summary]\n${(response.text || '').trim()}`,
    model,
  };
}

export async function generatePaperAnalysis(
  input: PaperAnalysisInput,
  options: { timeoutMs?: number; maxBudgetMs?: number } = {},
): Promise<PaperAnalysisGenerationResult> {
  const isServerless = Boolean(process.env.VERCEL);
  const perAttemptTimeoutMs = options.timeoutMs ?? (isServerless ? 38_000 : 90_000);
  const maxBudgetMs = options.maxBudgetMs ?? (isServerless ? 48_000 : 180_000);
  const depth = input.analysisPreferences?.analysisDepth || 'balanced';
  const maxOutputTokens =
    depth === 'concise'
      ? isServerless ? 4200 : 5000
      : depth === 'extensive'
        ? isServerless ? 9500 : 12000
        : isServerless ? 7200 : 9500;
  const prompt = buildPaperAnalysisPrompt(input);
  const estimatedInputTokens = estimateTokens(prompt);
  try {
    const { result: response, model } = await generateWithGeminiFallback(
      (model) => getGeminiClient().models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction: RESEARCH_ASSISTANT_SYSTEM_PROMPT,
          responseMimeType: 'application/json',
          responseSchema: paperAnalysisResponseSchema,
          temperature: 0.2,
          maxOutputTokens,
          abortSignal: AbortSignal.timeout(perAttemptTimeoutMs),
        },
      }),
      isServerless ? { retryAttempts: 2, baseDelayMs: 250, maxBudgetMs } : { maxBudgetMs },
    );

    const parsed = parseStructuredResponse(response.text, paperAnalysisSchema, 'paper analysis');
    return {
      analysis: validateEvidenceQuotes(parsed, input.sourceText),
      model,
      estimatedInputTokens,
      usageMetadata: (response as { usageMetadata?: unknown }).usageMetadata,
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      throw new AppError(504, 'Gemini took too long to analyze this paper. Please try again.');
    }
    const status = geminiErrorStatus(error);
    if (status === 429) throw new AppError(429, 'Gemini is rate limited. Please wait a moment and try again.');
    if (status === 401 || status === 403) throw new AppError(503, 'Gemini rejected the deployment credentials. Set a valid GEMINI_API_KEY in Vercel and redeploy.');
    if (status === 404) throw new AppError(503, 'Gemini could not find a configured model. Check the model IDs in Vercel GEMINI_MODELS.');
    if ([500, 502, 503, 504].includes(status ?? 0)) throw new AppError(503, 'Gemini is temporarily unavailable due to high demand. Please try again in a moment.');
    console.error('Gemini paper analysis request failed.', { status: status || 'unknown' });
    throw new AppError(502, 'Gemini could not complete the paper analysis. Please try again.');
  }
}
