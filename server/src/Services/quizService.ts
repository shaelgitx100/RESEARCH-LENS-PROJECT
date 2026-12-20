import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { getGeminiClient } from '../Config/gemini.js';
import { generateWithGeminiFallback, geminiErrorStatus } from '../AI/Clients/geminiRequest.js';
import { Paper } from '../model/index.js';
import {
  QUIZ_DIFFICULTIES,
  QUIZ_QUESTION_TYPES,
  Quiz,
  type IQuizQuestion,
  type QuizDifficulty,
  type QuizQuestionType,
} from '../Models/Quiz.js';
import { AppError } from '../Utils/AppError.js';
import { evaluatePaperAnalysisReadiness, MIN_ANALYSIS_TEXT_CHARS } from '../Utils/paperTextValidation.js';

export const QUIZ_QUESTION_COUNT = 10;
export const DEFAULT_PASSING_THRESHOLD = 80;

const rawQuestionSchema = z.object({
  type: z.enum(QUIZ_QUESTION_TYPES),
  statement: z.string().trim().min(12).max(1200),
  options: z.array(z.string().trim().min(1).max(500)).min(2).max(4),
  correctIndices: z.array(z.number().int().min(0).max(3)).min(1).max(4),
  explanation: z.string().trim().min(15).max(2000),
  optionExplanations: z.array(z.string().trim().max(500)).optional(),
  hint: z.string().trim().max(500).optional(),
  difficulty: z.enum(QUIZ_DIFFICULTIES),
  topic: z.string().trim().max(160).optional(),
  sectionRef: z.string().trim().max(160).optional(),
});

const rawQuizPayloadSchema = z.object({
  title: z.string().trim().min(4).max(240).optional(),
  questions: z.array(rawQuestionSchema).length(QUIZ_QUESTION_COUNT),
});

function normalizeTokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((token) => token.length > 2),
  );
}

export function questionSimilarity(a: string, b: string): number {
  const tokensA = normalizeTokens(a);
  const tokensB = normalizeTokens(b);
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let intersection = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) intersection += 1;
  }
  const union = tokensA.size + tokensB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function validateAndNormalizeQuestions(
  rawQuestions: z.infer<typeof rawQuestionSchema>[],
  priorStatements: string[] = [],
): IQuizQuestion[] {
  if (rawQuestions.length !== QUIZ_QUESTION_COUNT) {
    throw new AppError(502, `Expected ${QUIZ_QUESTION_COUNT} questions from AI, received ${rawQuestions.length}.`);
  }

  const normalized: IQuizQuestion[] = [];
  const seenStatements: string[] = [];

  for (let i = 0; i < rawQuestions.length; i += 1) {
    const q = rawQuestions[i];
    const statementLower = q.statement.toLowerCase().trim();

    // Detect duplicate or near-duplicate questions inside this quiz
    for (const existing of seenStatements) {
      if (existing === statementLower || questionSimilarity(existing, statementLower) >= 0.8) {
        throw new AppError(502, 'AI generated duplicate questions. Please retry generation.');
      }
    }

    // Warn/reject exact duplicate with prior quiz on the same paper
    for (const prior of priorStatements) {
      if (prior.toLowerCase().trim() === statementLower) {
        throw new AppError(502, 'AI repeated a question from a previous quiz. Please retry generation.');
      }
    }

    let options = [...q.options];
    if (q.type === 'true_false') {
      options = ['True', 'False'];
    } else if (options.length !== 4) {
      throw new AppError(502, `Question ${i + 1} (${q.type}) must provide exactly 4 options.`);
    }

    const uniqueOptions = new Set(options.map((opt) => opt.toLowerCase().trim()));
    if (uniqueOptions.size !== options.length) {
      throw new AppError(502, `Question ${i + 1} contains duplicate answer options.`);
    }

    const uniqueCorrect = [...new Set(q.correctIndices)].sort((a, b) => a - b);
    if (uniqueCorrect.some((idx) => idx < 0 || idx >= options.length)) {
      throw new AppError(502, `Question ${i + 1} has an out-of-range answer index.`);
    }

    if (q.type === 'multiple') {
      if (uniqueCorrect.length < 2 || uniqueCorrect.length >= options.length) {
        throw new AppError(502, `Multiple-answer question ${i + 1} must have 2 or 3 correct answers.`);
      }
    } else if (uniqueCorrect.length !== 1) {
      throw new AppError(502, `Question ${i + 1} (${q.type}) must have exactly 1 correct answer.`);
    }

    const optionExplanations =
      Array.isArray(q.optionExplanations) && q.optionExplanations.length === options.length
        ? q.optionExplanations
        : undefined;

    seenStatements.push(statementLower);
    normalized.push({
      id: `q${i + 1}-${randomUUID().slice(0, 6)}`,
      type: q.type as QuizQuestionType,
      statement: q.statement,
      options,
      correctIndices: uniqueCorrect,
      explanation: q.explanation,
      ...(optionExplanations ? { optionExplanations } : {}),
      hint: q.hint || '',
      difficulty: q.difficulty as QuizDifficulty,
      topic: q.topic || 'Core Concepts',
      sectionRef: q.sectionRef || 'Paper Content',
    });
  }

  return normalized;
}

export function computeDifficultyDistribution(questions: IQuizQuestion[]) {
  const dist = { Easy: 0, Intermediate: 0, Advanced: 0 };
  for (const q of questions) {
    dist[q.difficulty] += 1;
  }
  return dist;
}

/** Strip answer keys and explanations before sending quizzes or in-progress attempts to the client. */
export function sanitizeQuestionForClient(question: IQuizQuestion) {
  return {
    id: question.id,
    type: question.type,
    statement: question.statement,
    options: question.options,
    hint: question.hint || '',
    difficulty: question.difficulty,
    topic: question.topic || 'Core Concepts',
    sectionRef: question.sectionRef || '',
  };
}

export function sanitizeQuizForClient(quiz: any) {
  return {
    quizId: quiz.quizId,
    paperId: String(quiz.paperId),
    title: quiz.title,
    passingThreshold: quiz.passingThreshold ?? DEFAULT_PASSING_THRESHOLD,
    timedMode: Boolean(quiz.timedMode),
    timeLimitMinutes: quiz.timeLimitMinutes ?? null,
    questionCount: Array.isArray(quiz.questions) ? quiz.questions.length : QUIZ_QUESTION_COUNT,
    questions: Array.isArray(quiz.questions) ? quiz.questions.map(sanitizeQuestionForClient) : [],
    difficultyDistribution: quiz.difficultyDistribution || { Easy: 0, Intermediate: 0, Advanced: 0 },
    generationMetadata: quiz.generationMetadata || {},
    createdAt: quiz.createdAt,
    updatedAt: quiz.updatedAt,
  };
}

export function sanitizeAttemptForClient(attempt: any) {
  const isCompleted = attempt.status === 'completed';
  return {
    attemptId: attempt.attemptId,
    quizId: attempt.quizId,
    paperId: String(attempt.paperId),
    quizTitle: attempt.quizTitle,
    paperTitle: attempt.paperTitle,
    passingThreshold: attempt.passingThreshold ?? DEFAULT_PASSING_THRESHOLD,
    timedMode: Boolean(attempt.timedMode),
    timeLimitMinutes: attempt.timeLimitMinutes ?? null,
    questions: isCompleted
      ? attempt.questionSnapshots
      : (attempt.questionSnapshots || []).map(sanitizeQuestionForClient),
    selectedAnswers: attempt.selectedAnswers || {},
    flaggedQuestionIds: attempt.flaggedQuestionIds || [],
    score: attempt.score ?? 0,
    correctCount: attempt.correctCount ?? 0,
    incorrectCount: attempt.incorrectCount ?? 0,
    unansweredCount: attempt.unansweredCount ?? 0,
    totalQuestions: attempt.totalQuestions ?? (attempt.questionSnapshots?.length || QUIZ_QUESTION_COUNT),
    passed: Boolean(attempt.passed),
    status: attempt.status,
    difficultyBreakdown: attempt.difficultyBreakdown || {},
    topicBreakdown: attempt.topicBreakdown || [],
    startedAt: attempt.startedAt,
    submittedAt: attempt.submittedAt ?? null,
    timeTakenSeconds: attempt.timeTakenSeconds ?? null,
    createdAt: attempt.createdAt,
  };
}

export interface QuizEvaluationResult {
  score: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  totalQuestions: number;
  passed: boolean;
  difficultyBreakdown: Record<string, { total: number; correct: number; percentage: number }>;
  topicBreakdown: Array<{ topic: string; total: number; correct: number; percentage: number }>;
  normalizedAnswers: Record<string, number[]>;
}

/**
 * Evaluate submitted answers strictly on the backend.
 * Multiple-answer questions require an exact match of the full correct index set (no partial credit).
 */
export function evaluateAttemptAnswers(
  questions: IQuizQuestion[],
  rawSelectedAnswers: Record<string, unknown>,
  passingThreshold = DEFAULT_PASSING_THRESHOLD,
): QuizEvaluationResult {
  let correctCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;

  const normalizedAnswers: Record<string, number[]> = {};
  const difficultyMap: Record<string, { total: number; correct: number }> = {
    Easy: { total: 0, correct: 0 },
    Intermediate: { total: 0, correct: 0 },
    Advanced: { total: 0, correct: 0 },
  };
  const topicMap = new Map<string, { total: number; correct: number }>();

  for (const question of questions) {
    const rawVal = rawSelectedAnswers?.[question.id];
    const selected = Array.isArray(rawVal)
      ? [...new Set(rawVal.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < question.options.length))].sort(
          (a, b) => a - b,
        )
      : [];
    normalizedAnswers[question.id] = selected;

    const correctSet = [...new Set(question.correctIndices)].sort((a, b) => a - b);
    const isAnswered = selected.length > 0;
    const isCorrect =
      isAnswered &&
      selected.length === correctSet.length &&
      selected.every((val, idx) => val === correctSet[idx]);

    if (!difficultyMap[question.difficulty]) {
      difficultyMap[question.difficulty] = { total: 0, correct: 0 };
    }
    difficultyMap[question.difficulty].total += 1;

    const topicKey = (question.topic || 'Core Concepts').trim();
    const topicStats = topicMap.get(topicKey) || { total: 0, correct: 0 };
    topicStats.total += 1;

    if (!isAnswered) {
      unansweredCount += 1;
    } else if (isCorrect) {
      correctCount += 1;
      difficultyMap[question.difficulty].correct += 1;
      topicStats.correct += 1;
    } else {
      incorrectCount += 1;
    }

    topicMap.set(topicKey, topicStats);
  }

  const totalQuestions = questions.length;
  const score = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
  const passed = score >= passingThreshold;

  const difficultyBreakdown: Record<string, { total: number; correct: number; percentage: number }> = {};
  for (const [level, stats] of Object.entries(difficultyMap)) {
    difficultyBreakdown[level] = {
      total: stats.total,
      correct: stats.correct,
      percentage: stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0,
    };
  }

  const topicBreakdown = [...topicMap.entries()].map(([topic, stats]) => ({
    topic,
    total: stats.total,
    correct: stats.correct,
    percentage: stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0,
  }));

  return {
    score,
    correctCount,
    incorrectCount,
    unansweredCount,
    totalQuestions,
    passed,
    difficultyBreakdown,
    topicBreakdown,
    normalizedAnswers,
  };
}

function buildQuizPrompt(params: {
  title: string;
  authors: string[];
  year?: number;
  venue?: string;
  sourceText: string;
  priorStatements: string[];
  quizNumber: number;
}): string {
  const avoidBlock =
    params.priorStatements.length > 0
      ? [
          '',
          'PREVIOUSLY ASKED QUESTIONS (DO NOT REPEAT OR CLOSELY PARAPHRASE THESE):',
          ...params.priorStatements.slice(-30).map((s, idx) => `${idx + 1}. ${s}`),
        ].join('\n')
      : '';

  return [
    `You are an expert academic assessment designer creating Quiz #${params.quizNumber} for the following research paper.`,
    '',
    `Paper Title: ${params.title}`,
    params.authors.length ? `Authors: ${params.authors.slice(0, 10).join(', ')}` : '',
    params.year ? `Year: ${params.year}` : '',
    params.venue ? `Venue: ${params.venue}` : '',
    '',
    'REQUIREMENTS:',
    `- Generate EXACTLY ${QUIZ_QUESTION_COUNT} high-quality, paper-specific questions testing genuine comprehension, NOT copying sentences verbatim.`,
    '- Balance question types: roughly 4 "single" (single-answer MCQ), 2 "multiple" (multi-select with 2 or 3 correct answers), 2 "true_false", and 2 "reasoning" (application/analytical MCQ with 1 correct answer).',
    '- Balance difficulties: 3 "Easy", 4 "Intermediate", 3 "Advanced".',
    '- Cover diverse dimensions grounded in the source text: core concepts, research objectives, methodology, technical approaches/algorithms, datasets & metrics, experimental findings, contributions, limitations, and future directions.',
    '- For "single", "multiple", and "reasoning": provide EXACTLY 4 distinct, plausible options.',
    '- For "true_false": provide EXACTLY ["True", "False"].',
    '- correctIndices are 0-based indices into options. "multiple" MUST have 2 or 3 indices; all other types MUST have EXACTLY 1 index.',
    '- Provide a clear, detailed "explanation" grounded in the paper explaining why the correct answer is right and why wrong options are wrong.',
    '- Include a brief "hint" (without giving away the answer), a concise "topic" label, and a "sectionRef" (e.g. "Methodology", "Results", "Abstract", "Page 4").',
    '- NEVER fabricate statistics, datasets, methods, or findings not present in the paper text below.',
    avoidBlock,
    '',
    'Return ONLY valid JSON matching this exact shape:',
    '{',
    '  "title": "Concise quiz title",',
    '  "questions": [',
    '    {',
    '      "type": "single" | "multiple" | "true_false" | "reasoning",',
    '      "statement": "Question text",',
    '      "options": ["Option A", "Option B", "Option C", "Option D"],',
    '      "correctIndices": [0],',
    '      "explanation": "Detailed explanation grounded in the paper",',
    '      "hint": "Optional subtle hint",',
    '      "difficulty": "Easy" | "Intermediate" | "Advanced",',
    '      "topic": "Methodology",',
    '      "sectionRef": "Section or page reference"',
    '    }',
    '  ]',
    '}',
    '',
    'SOURCE PAPER CONTENT:',
    params.sourceText,
  ]
    .filter(Boolean)
    .join('\n');
}

function parseJsonPayload(rawText?: string): unknown {
  if (!rawText) throw new AppError(502, 'Gemini returned an empty quiz response.');
  const trimmed = rawText.trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '');
  try {
    return JSON.parse(trimmed);
  } catch {
    throw new AppError(502, 'Gemini returned malformed quiz JSON. Please retry generation.');
  }
}

const inFlightGenerations = new Map<string, Promise<any>>();

export async function generateQuizForPaper(params: {
  ownerId: string;
  workspaceId: string;
  paperId: string;
  passingThreshold?: number;
  timedMode?: boolean;
  timeLimitMinutes?: number | null;
}) {
  const lockKey = `${params.ownerId}:${params.workspaceId}:${params.paperId}`;
  const active = inFlightGenerations.get(lockKey);
  if (active) return active;

  const task = (async () => {
    const paper = (await Paper.findOne({
      _id: params.paperId,
      ownerId: params.ownerId,
      workspaceId: params.workspaceId,
    })
      .select('title authors abstract publicationYear venue extractedText uploadStatus processingStatus hasPdf blobUrl blobPathname fileName uploadId')
      .lean()) as any;

    if (!paper) {
      throw new AppError(404, 'Research paper not found in this workspace.');
    }

    const readiness = evaluatePaperAnalysisReadiness(paper);
    if (!readiness.ready) {
      throw new AppError(
        422,
        readiness.reason ||
          'This paper does not have enough readable extracted text or an abstract (minimum 80 characters) to generate a reliable quiz. Complete PDF extraction or add a verified abstract first.',
      );
    }

    const maxChars = process.env.VERCEL ? 45_000 : 60_000;
    const hasExtracted = readiness.extractedChars >= MIN_ANALYSIS_TEXT_CHARS;
    const hasAbstract = readiness.abstractChars >= MIN_ANALYSIS_TEXT_CHARS;
    const sourceType: 'extracted_text' | 'abstract' | 'combined' =
      hasExtracted && hasAbstract ? 'combined' : hasExtracted ? 'extracted_text' : 'abstract';

    const combinedText =
      sourceType === 'combined'
        ? `ABSTRACT:\n${paper.abstract}\n\nPAPER CONTENT:\n${paper.extractedText}`
        : hasExtracted
          ? paper.extractedText
          : paper.abstract;

    const sourceText = String(combinedText || '').trim().slice(0, maxChars);

    // Gather existing quizzes for this paper to prevent repetition
    const existingQuizzes = (await Quiz.find({
      ownerId: params.ownerId,
      workspaceId: params.workspaceId,
      paperId: paper._id,
    })
      .select('questions.statement')
      .sort({ createdAt: -1 })
      .limit(6)
      .lean()) as Array<{ questions?: Array<{ statement?: string }> }>;

    const priorStatements = existingQuizzes.flatMap((q) =>
      (q.questions || []).map((item) => item.statement || '').filter(Boolean),
    );
    const quizNumber = existingQuizzes.length + 1;

    const prompt = buildQuizPrompt({
      title: paper.title,
      authors: Array.isArray(paper.authors) ? paper.authors : [],
      year: paper.publicationYear,
      venue: paper.venue,
      sourceText,
      priorStatements,
      quizNumber,
    });

    const isServerless = Boolean(process.env.VERCEL);
    const timeoutMs = isServerless ? 38_000 : 75_000;

    let lastError: unknown;
    let validatedQuestions: IQuizQuestion[] | null = null;
    let quizTitle = `Quiz ${quizNumber}: ${String(paper.title).slice(0, 120)}`;
    let usedModel = '';

    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const { result: response, model } = await generateWithGeminiFallback(
          (selectedModel) =>
            getGeminiClient().models.generateContent({
              model: selectedModel,
              contents: prompt,
              config: {
                responseMimeType: 'application/json',
                temperature: attempt === 0 ? 0.35 : 0.2,
                maxOutputTokens: 6000,
                abortSignal: AbortSignal.timeout(timeoutMs),
              },
            }),
          isServerless ? { retryAttempts: 2, baseDelayMs: 300, maxBudgetMs: 48_000 } : { maxBudgetMs: 90_000 },
        );

        const raw = parseJsonPayload(response.text);
        const parsed = rawQuizPayloadSchema.safeParse(raw);
        if (!parsed.success) {
          throw new AppError(
            502,
            `AI quiz output did not pass validation: ${parsed.error.issues[0]?.message || 'invalid format'}.`,
          );
        }

        validatedQuestions = validateAndNormalizeQuestions(parsed.data.questions, priorStatements);
        if (parsed.data.title) {
          quizTitle = `Quiz ${quizNumber} — ${parsed.data.title.slice(0, 180)}`;
        }
        usedModel = model;
        break;
      } catch (err) {
        lastError = err;
        const status = geminiErrorStatus(err);
        if (status === 429) {
          throw new AppError(429, 'Gemini is temporarily rate limited. Please wait a moment and try again.');
        }
        if (status === 401 || status === 403) {
          throw new AppError(503, 'Gemini rejected the deployment credentials. Check GEMINI_API_KEY.');
        }
        if (err instanceof AppError && err.status === 502 && attempt === 0) {
          continue;
        }
        throw err;
      }
    }

    if (!validatedQuestions) {
      throw lastError instanceof AppError
        ? lastError
        : new AppError(502, 'Could not generate a validated 10-question quiz. Please retry.');
    }

    const passingThreshold = DEFAULT_PASSING_THRESHOLD;
    const timedMode = Boolean(params.timedMode);
    const timeLimitMinutes = timedMode
      ? Math.min(120, Math.max(1, Number(params.timeLimitMinutes) || 15))
      : null;

    const created = await Quiz.create({
      quizId: randomUUID(),
      ownerId: params.ownerId,
      workspaceId: params.workspaceId,
      paperId: paper._id,
      title: quizTitle,
      passingThreshold,
      timedMode,
      timeLimitMinutes,
      questions: validatedQuestions,
      difficultyDistribution: computeDifficultyDistribution(validatedQuestions),
      generationMetadata: {
        model: usedModel,
        sourceChars: sourceText.length,
        sourceType,
        previousQuestionCount: priorStatements.length,
        generatedAt: new Date(),
      },
    });

    return sanitizeQuizForClient(created.toObject());
  })();

  inFlightGenerations.set(lockKey, task);
  try {
    return await task;
  } finally {
    inFlightGenerations.delete(lockKey);
  }
}
