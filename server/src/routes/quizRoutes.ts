import { randomUUID } from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { Paper } from '../model/index.js';
import { Quiz, QuizAttempt } from '../Models/Quiz.js';
import { resolveWorkspace } from '../Services/workspaceService.js';
import {
  DEFAULT_PASSING_THRESHOLD,
  evaluateAttemptAnswers,
  generateQuizForPaper,
  sanitizeAttemptForClient,
  sanitizeQuizForClient,
} from '../Services/quizService.js';
import { evaluatePaperAnalysisReadiness } from '../Utils/paperTextValidation.js';
import { userAiLimit } from '../AI/Routes/ai.routes.js';

type QuizAuthRequest = Request & { userId?: string; workspaceId?: string };
type AsyncRoute = (req: QuizAuthRequest, res: Response) => Promise<unknown>;

const router = Router();
const objectIdRegex = /^[a-f\d]{24}$/i;

const authenticate = (req: Request, res: Response, next: NextFunction) => {
  let userId: string;
  try {
    const key = process.env.JWT_SECRET;
    if (!key || key.length < 32) throw new Error('JWT secret is not configured.');
    const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
    userId = (jwt.verify(token || '', key) as { sub: string }).sub;
  } catch {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  const requestedWorkspace = req.headers['x-workspace-id'];
  void resolveWorkspace(userId, typeof requestedWorkspace === 'string' ? requestedWorkspace : undefined)
    .then((workspace) => {
      (req as QuizAuthRequest).userId = userId;
      (req as QuizAuthRequest).workspaceId = String(workspace._id);
      next();
    })
    .catch(next);
};

const wrap = (handler: AsyncRoute) => (req: Request, res: Response, next: NextFunction) =>
  Promise.resolve(handler(req as QuizAuthRequest, res)).catch(next);

router.use(authenticate);

// Real database overview statistics & recent activity
router.get('/overview', wrap(async (req, res) => {
  const filter = { ownerId: req.userId, workspaceId: req.workspaceId };
  const [totalQuizzes, totalAttempts, completedAttempts, recentAttempts] = await Promise.all([
    Quiz.countDocuments(filter),
    QuizAttempt.countDocuments(filter),
    QuizAttempt.find({ ...filter, status: 'completed' })
      .select('score passed')
      .lean() as Promise<Array<{ score: number; passed: boolean }>>,
    QuizAttempt.find(filter)
      .sort({ updatedAt: -1 })
      .limit(8)
      .select('attemptId quizId paperId quizTitle paperTitle score passed status totalQuestions correctCount passingThreshold submittedAt startedAt')
      .lean(),
  ]);

  const completedCount = completedAttempts.length;
  const passedCount = completedAttempts.filter((a) => a.passed).length;
  const averageScore =
    completedCount > 0
      ? Math.round(completedAttempts.reduce((sum, a) => sum + (a.score || 0), 0) / completedCount)
      : 0;

  return res.json({
    totalQuizzes,
    totalAttempts,
    completedCount,
    passedCount,
    averageScore,
    recentAttempts,
  });
}));

// Authenticated user's papers enriched with quiz counts and readiness status
router.get('/papers', wrap(async (req, res) => {
  const filter = {
    ownerId: req.userId,
    workspaceId: req.workspaceId,
    uploadStatus: { $nin: ['pending_upload', 'uploading', 'failed'] },
  };

  const [papers, quizCounts, attemptStats] = await Promise.all([
    Paper.find(filter)
      .select('title authors abstract publicationYear venue source fileName hasPdf blobUrl blobPathname uploadId uploadStatus processingStatus extractedText createdAt')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean() as Promise<any[]>,
    Quiz.aggregate([
      { $match: { ownerId: papersMatchId(req.userId), workspaceId: papersMatchId(req.workspaceId) } },
      { $group: { _id: '$paperId', count: { $sum: 1 }, latestQuizAt: { $max: '$createdAt' } } },
    ]).catch(() => []),
    QuizAttempt.aggregate([
      {
        $match: {
          ownerId: papersMatchId(req.userId),
          workspaceId: papersMatchId(req.workspaceId),
          status: 'completed',
        },
      },
      {
        $group: {
          _id: '$paperId',
          bestScore: { $max: '$score' },
          attempts: { $sum: 1 },
          lastAttemptAt: { $max: '$submittedAt' },
        },
      },
    ]).catch(() => []),
  ]);

  const quizCountMap = new Map<string, { count: number; latestQuizAt?: Date }>(
    (quizCounts as any[]).map((item) => [String(item._id), item]),
  );
  const attemptMap = new Map<string, { bestScore: number; attempts: number; lastAttemptAt?: Date }>(
    (attemptStats as any[]).map((item) => [String(item._id), item]),
  );

  const items = papers.map((paper) => {
    const id = String(paper._id);
    const readiness = evaluatePaperAnalysisReadiness(paper);
    const quizMeta = quizCountMap.get(id);
    const attemptMeta = attemptMap.get(id);

    return {
      _id: id,
      title: paper.title,
      authors: Array.isArray(paper.authors) ? paper.authors : [],
      publicationYear: paper.publicationYear,
      venue: paper.venue || '',
      source: paper.source || '',
      abstractPreview: typeof paper.abstract === 'string' ? paper.abstract.slice(0, 260) : '',
      hasPdf: Boolean(paper.hasPdf || paper.blobUrl || paper.blobPathname || paper.fileName),
      fileName: paper.fileName || '',
      quizCount: quizMeta?.count || 0,
      latestQuizAt: quizMeta?.latestQuizAt || null,
      bestScore: attemptMeta?.bestScore ?? null,
      completedAttempts: attemptMeta?.attempts || 0,
      readiness,
    };
  });

  return res.json({ items });
}));

function papersMatchId(value?: string) {
  return value && objectIdRegex.test(value) ? new (Paper.db.base.Types.ObjectId)(value) : value;
}

// Quiz history and attempt summaries for a single paper
router.get('/paper/:paperId', wrap(async (req, res) => {
  const { paperId } = req.params;
  if (!objectIdRegex.test(paperId)) {
    return res.status(400).json({ error: 'Invalid paper identifier.' });
  }

  const paper = (await Paper.findOne({
    _id: paperId,
    ownerId: req.userId,
    workspaceId: req.workspaceId,
  })
    .select('title authors abstract publicationYear venue source fileName hasPdf blobUrl blobPathname uploadId uploadStatus processingStatus extractedText')
    .lean()) as any;
  if (!paper) return res.status(404).json({ error: 'Paper not found in this workspace.' });

  const [quizzes, attempts] = await Promise.all([
    Quiz.find({ ownerId: req.userId, workspaceId: req.workspaceId, paperId })
      .sort({ createdAt: -1 })
      .lean() as Promise<any[]>,
    QuizAttempt.find({ ownerId: req.userId, workspaceId: req.workspaceId, paperId })
      .sort({ createdAt: -1 })
      .select('attemptId quizId score correctCount incorrectCount unansweredCount totalQuestions passed status passingThreshold startedAt submittedAt timeTakenSeconds')
      .lean() as Promise<any[]>,
  ]);

  const attemptsByQuiz = new Map<string, any[]>();
  for (const attempt of attempts) {
    const list = attemptsByQuiz.get(attempt.quizId) || [];
    list.push(attempt);
    attemptsByQuiz.set(attempt.quizId, list);
  }

  return res.json({
    paper: {
      _id: String(paper._id),
      title: paper.title,
      authors: paper.authors || [],
      publicationYear: paper.publicationYear,
      venue: paper.venue || '',
      readiness: evaluatePaperAnalysisReadiness(paper),
    },
    quizzes: quizzes.map((quiz) => ({
      ...sanitizeQuizForClient(quiz),
      questions: undefined, // Omit question bodies from history list payload
      attempts: attemptsByQuiz.get(quiz.quizId) || [],
    })),
  });
}));

// Generate a fresh 10-question AI quiz for a paper
const generateSchema = z.object({
  paperId: z.string().regex(objectIdRegex, 'Invalid paper identifier.'),
  passingThreshold: z.number().int().min(10).max(100).optional(),
  timedMode: z.boolean().optional(),
  timeLimitMinutes: z.number().int().min(1).max(120).nullable().optional(),
});

router.post('/generate', userAiLimit, wrap(async (req, res) => {
  const parsed = generateSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid quiz request.' });
  }

  const quiz = await generateQuizForPaper({
    ownerId: String(req.userId),
    workspaceId: String(req.workspaceId),
    paperId: parsed.data.paperId,
    passingThreshold: DEFAULT_PASSING_THRESHOLD,
    timedMode: parsed.data.timedMode,
    timeLimitMinutes: parsed.data.timeLimitMinutes ?? null,
  });

  return res.status(201).json({ quiz });
}));

// Delete/reset ALL quiz attempts & scores for the authenticated user in this workspace (keeps saved quizzes intact)
router.delete('/attempts', wrap(async (req, res) => {
  const result = await QuizAttempt.deleteMany({
    ownerId: req.userId,
    workspaceId: req.workspaceId,
  });
  return res.json({ ok: true, deletedCount: result.deletedCount || 0 });
}));

// Delete a single quiz attempt / result
router.delete('/attempts/:attemptId', wrap(async (req, res) => {
  const deleted = await QuizAttempt.findOneAndDelete({
    attemptId: req.params.attemptId,
    ownerId: req.userId,
    workspaceId: req.workspaceId,
  });
  if (!deleted) return res.status(404).json({ error: 'Quiz attempt not found.' });
  return res.json({ ok: true });
}));

// Get an attempt (sanitized if in_progress; includes full answer review if completed)
router.get('/attempts/:attemptId', wrap(async (req, res) => {
  const attempt = await QuizAttempt.findOne({
    attemptId: req.params.attemptId,
    ownerId: req.userId,
    workspaceId: req.workspaceId,
  }).lean();
  if (!attempt) return res.status(404).json({ error: 'Quiz attempt not found.' });
  return res.json({ attempt: sanitizeAttemptForClient(attempt) });
}));

// Save in-progress answers and flags so users can resume later
const progressSchema = z.object({
  selectedAnswers: z.record(z.string(), z.array(z.number().int().min(0).max(3))).default({}),
  flaggedQuestionIds: z.array(z.string()).max(20).default([]),
});

router.patch('/attempts/:attemptId/progress', wrap(async (req, res) => {
  const parsed = progressSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid progress payload.' });
  }

  const updated = await QuizAttempt.findOneAndUpdate(
    {
      attemptId: req.params.attemptId,
      ownerId: req.userId,
      workspaceId: req.workspaceId,
      status: 'in_progress',
    },
    {
      $set: {
        selectedAnswers: parsed.data.selectedAnswers,
        flaggedQuestionIds: parsed.data.flaggedQuestionIds,
      },
    },
    { new: true },
  ).lean();

  if (!updated) return res.status(404).json({ error: 'Active quiz attempt not found.' });
  return res.json({ attempt: sanitizeAttemptForClient(updated) });
}));

// Submit and grade quiz strictly on the backend
router.post('/attempts/:attemptId/submit', wrap(async (req, res) => {
  const parsed = progressSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid submission payload.' });
  }

  const attempt = (await QuizAttempt.findOne({
    attemptId: req.params.attemptId,
    ownerId: req.userId,
    workspaceId: req.workspaceId,
  })) as any;
  if (!attempt) return res.status(404).json({ error: 'Quiz attempt not found.' });

  if (attempt.status === 'completed') {
    return res.json({ attempt: sanitizeAttemptForClient(attempt.toObject()) });
  }

  const submittedAt = new Date();
  const timeTakenSeconds = Math.max(
    1,
    Math.round((submittedAt.getTime() - new Date(attempt.startedAt).getTime()) / 1000),
  );

  const evaluation = evaluateAttemptAnswers(
    attempt.questionSnapshots || [],
    parsed.data.selectedAnswers,
    DEFAULT_PASSING_THRESHOLD,
  );

  attempt.selectedAnswers = evaluation.normalizedAnswers;
  attempt.flaggedQuestionIds = parsed.data.flaggedQuestionIds;
  attempt.score = evaluation.score;
  attempt.correctCount = evaluation.correctCount;
  attempt.incorrectCount = evaluation.incorrectCount;
  attempt.unansweredCount = evaluation.unansweredCount;
  attempt.totalQuestions = evaluation.totalQuestions;
  attempt.passingThreshold = DEFAULT_PASSING_THRESHOLD;
  attempt.passed = evaluation.passed;
  attempt.difficultyBreakdown = evaluation.difficultyBreakdown;
  attempt.topicBreakdown = evaluation.topicBreakdown;
  attempt.status = 'completed';
  attempt.submittedAt = submittedAt;
  attempt.timeTakenSeconds = timeTakenSeconds;

  await attempt.save();
  return res.json({ attempt: sanitizeAttemptForClient(attempt.toObject()) });
}));

// Get single quiz (sanitized — NO answer keys) + user's attempt history
router.get('/:quizId', wrap(async (req, res) => {
  const quiz = await Quiz.findOne({
    quizId: req.params.quizId,
    ownerId: req.userId,
    workspaceId: req.workspaceId,
  }).lean();
  if (!quiz) return res.status(404).json({ error: 'Quiz not found.' });

  const attempts = await QuizAttempt.find({
    quizId: req.params.quizId,
    ownerId: req.userId,
    workspaceId: req.workspaceId,
  })
    .sort({ createdAt: -1 })
    .select('attemptId score correctCount incorrectCount unansweredCount totalQuestions passed status passingThreshold startedAt submittedAt timeTakenSeconds')
    .lean();

  return res.json({ quiz: sanitizeQuizForClient(quiz), attempts });
}));

// Clear all attempts/scores for a specific quiz (keeps the quiz itself)
router.delete('/:quizId/attempts', wrap(async (req, res) => {
  const quizExists = await Quiz.exists({
    quizId: req.params.quizId,
    ownerId: req.userId,
    workspaceId: req.workspaceId,
  });
  if (!quizExists) return res.status(404).json({ error: 'Quiz not found.' });

  const result = await QuizAttempt.deleteMany({
    quizId: req.params.quizId,
    ownerId: req.userId,
    workspaceId: req.workspaceId,
  });
  return res.json({ ok: true, deletedCount: result.deletedCount || 0 });
}));

// List attempts for a quiz
router.get('/:quizId/attempts', wrap(async (req, res) => {
  const quizExists = await Quiz.exists({
    quizId: req.params.quizId,
    ownerId: req.userId,
    workspaceId: req.workspaceId,
  });
  if (!quizExists) return res.status(404).json({ error: 'Quiz not found.' });

  const attempts = (await QuizAttempt.find({
    quizId: req.params.quizId,
    ownerId: req.userId,
    workspaceId: req.workspaceId,
  })
    .sort({ createdAt: -1 })
    .lean()) as any[];

  return res.json({
    attempts: attempts.map((a) => sanitizeAttemptForClient(a)),
  });
}));

// Start or resume an attempt for a quiz (always snapshots questions so history is immutable)
router.post('/:quizId/attempts', wrap(async (req, res) => {
  const body = z
    .object({
      resume: z.boolean().optional(),
      passingThreshold: z.number().int().min(10).max(100).optional(),
      timedMode: z.boolean().optional(),
      timeLimitMinutes: z.number().int().min(1).max(120).nullable().optional(),
    })
    .safeParse(req.body || {});
  if (!body.success) {
    return res.status(400).json({ error: 'Invalid attempt options.' });
  }

  const quiz = (await Quiz.findOne({
    quizId: req.params.quizId,
    ownerId: req.userId,
    workspaceId: req.workspaceId,
  }).lean()) as any;
  if (!quiz) return res.status(404).json({ error: 'Quiz not found.' });

  if (body.data.resume !== false) {
    const inProgress = await QuizAttempt.findOne({
      quizId: quiz.quizId,
      ownerId: req.userId,
      workspaceId: req.workspaceId,
      status: 'in_progress',
    })
      .sort({ updatedAt: -1 })
      .lean();
    if (inProgress) {
      return res.status(200).json({ attempt: sanitizeAttemptForClient(inProgress), resumed: true });
    }
  }

  const paper = (await Paper.findOne({
    _id: quiz.paperId,
    ownerId: req.userId,
    workspaceId: req.workspaceId,
  })
    .select('title')
    .lean()) as any;

  const timedMode = body.data.timedMode ?? Boolean(quiz.timedMode);
  const timeLimitMinutes = timedMode
    ? body.data.timeLimitMinutes ?? quiz.timeLimitMinutes ?? 15
    : null;

  const created = await QuizAttempt.create({
    attemptId: randomUUID(),
    quizId: quiz.quizId,
    quizObjectId: quiz._id,
    ownerId: req.userId,
    workspaceId: req.workspaceId,
    paperId: quiz.paperId,
    quizTitle: quiz.title,
    paperTitle: paper?.title || '',
    passingThreshold: DEFAULT_PASSING_THRESHOLD,
    timedMode,
    timeLimitMinutes,
    questionSnapshots: quiz.questions,
    selectedAnswers: {},
    flaggedQuestionIds: [],
    totalQuestions: quiz.questions.length,
    status: 'in_progress',
    startedAt: new Date(),
  });

  return res.status(201).json({ attempt: sanitizeAttemptForClient(created.toObject()), resumed: false });
}));

// Delete a quiz (preserves completed attempt snapshots for accurate historical stats)
router.delete('/:quizId', wrap(async (req, res) => {
  const deleted = await Quiz.findOneAndDelete({
    quizId: req.params.quizId,
    ownerId: req.userId,
    workspaceId: req.workspaceId,
  });
  if (!deleted) return res.status(404).json({ error: 'Quiz not found.' });

  await QuizAttempt.deleteMany({
    quizId: req.params.quizId,
    ownerId: req.userId,
    workspaceId: req.workspaceId,
    status: 'in_progress',
  });

  return res.json({ ok: true });
}));

export default router;
