import { getGeminiClient } from '../../Config/gemini.js';
import { AppError } from '../../Utils/AppError.js';
import { paperAnalysisResponseSchema, paperAnalysisSchema, type PaperAnalysisResult } from '../Types/analysis.types.js';
import type { PaperAnalysisInput } from '../Types/paper.types.js';
import { buildPaperAnalysisPrompt } from '../Prompts/paperAnalysis.prompt.js';
import { RESEARCH_ASSISTANT_SYSTEM_PROMPT } from '../Prompts/system.prompt.js';
import { validateEvidenceQuotes } from '../Utils/evidenceValidator.js';
import { parseStructuredResponse } from '../Utils/responseParser.js';
import { generateWithGeminiFallback, geminiErrorStatus } from './geminiRequest.js';

export async function generatePaperAnalysis(input: PaperAnalysisInput): Promise<{ analysis: PaperAnalysisResult; model: string }> {
  const isServerless = Boolean(process.env.VERCEL);
  const perAttemptTimeoutMs = isServerless ? 48_000 : 90_000;
  const depth = input.analysisPreferences?.analysisDepth || 'balanced';
  const maxOutputTokens =
    depth === 'concise'
      ? isServerless ? 4200 : 5000
      : depth === 'extensive'
        ? isServerless ? 9500 : 12000
        : isServerless ? 7200 : 9500;
  try {
    const { result: response, model } = await generateWithGeminiFallback(
      (model) => getGeminiClient().models.generateContent({
        model,
        contents: buildPaperAnalysisPrompt(input),
        config: {
          systemInstruction: RESEARCH_ASSISTANT_SYSTEM_PROMPT,
          responseMimeType: 'application/json',
          responseSchema: paperAnalysisResponseSchema,
          temperature: 0.2,
          maxOutputTokens,
          abortSignal: AbortSignal.timeout(perAttemptTimeoutMs),
        },
      }),
      isServerless ? { retryAttempts: 1, baseDelayMs: 200 } : {},
    );

    const parsed = parseStructuredResponse(response.text, paperAnalysisSchema, 'paper analysis');
    return { analysis: validateEvidenceQuotes(parsed, input.sourceText), model };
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
