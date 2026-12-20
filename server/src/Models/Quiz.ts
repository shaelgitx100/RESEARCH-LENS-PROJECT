import mongoose, { Schema } from 'mongoose';

export const QUIZ_QUESTION_TYPES = ['single', 'multiple', 'true_false', 'reasoning'] as const;
export type QuizQuestionType = (typeof QUIZ_QUESTION_TYPES)[number];

export const QUIZ_DIFFICULTIES = ['Easy', 'Intermediate', 'Advanced'] as const;
export type QuizDifficulty = (typeof QUIZ_DIFFICULTIES)[number];

export interface IQuizQuestion {
  id: string;
  type: QuizQuestionType;
  statement: string;
  options: string[];
  correctIndices: number[];
  explanation: string;
  optionExplanations?: string[];
  hint?: string;
  difficulty: QuizDifficulty;
  topic?: string;
  sectionRef?: string;
}

const quizQuestionSchema = new Schema<IQuizQuestion>(
  {
    id: { type: String, required: true },
    type: { type: String, enum: QUIZ_QUESTION_TYPES, required: true },
    statement: { type: String, required: true, trim: true, maxlength: 1200 },
    options: { type: [String], required: true },
    correctIndices: { type: [Number], required: true },
    explanation: { type: String, required: true, trim: true, maxlength: 2000 },
    optionExplanations: { type: [String], default: undefined },
    hint: { type: String, trim: true, maxlength: 500, default: '' },
    difficulty: { type: String, enum: QUIZ_DIFFICULTIES, required: true },
    topic: { type: String, trim: true, maxlength: 160, default: '' },
    sectionRef: { type: String, trim: true, maxlength: 160, default: '' },
  },
  { _id: false },
);

const quizSchema = new Schema(
  {
    quizId: { type: String, required: true, unique: true, index: true },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    workspaceId: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
    paperId: { type: Schema.Types.ObjectId, ref: 'Paper', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 240 },
    passingThreshold: { type: Number, min: 10, max: 100, default: 80 },
    timedMode: { type: Boolean, default: false },
    timeLimitMinutes: { type: Number, min: 1, max: 120, default: null },
    questions: { type: [quizQuestionSchema], required: true },
    difficultyDistribution: {
      Easy: { type: Number, default: 0 },
      Intermediate: { type: Number, default: 0 },
      Advanced: { type: Number, default: 0 },
    },
    generationMetadata: {
      model: { type: String, default: '' },
      sourceChars: { type: Number, default: 0 },
      sourceType: {
        type: String,
        enum: ['extracted_text', 'abstract', 'combined'],
        default: 'extracted_text',
      },
      previousQuestionCount: { type: Number, default: 0 },
      generatedAt: { type: Date, default: Date.now },
    },
  },
  { timestamps: true },
);

quizSchema.index({ ownerId: 1, workspaceId: 1, paperId: 1, createdAt: -1 });
quizSchema.index({ ownerId: 1, workspaceId: 1, createdAt: -1 });

const quizAttemptSchema = new Schema(
  {
    attemptId: { type: String, required: true, unique: true, index: true },
    quizId: { type: String, required: true, index: true },
    quizObjectId: { type: Schema.Types.ObjectId, ref: 'Quiz' },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    workspaceId: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
    paperId: { type: Schema.Types.ObjectId, ref: 'Paper', required: true, index: true },
    quizTitle: { type: String, required: true, maxlength: 240 },
    paperTitle: { type: String, default: '', maxlength: 500 },
    passingThreshold: { type: Number, min: 10, max: 100, default: 80 },
    timedMode: { type: Boolean, default: false },
    timeLimitMinutes: { type: Number, default: null },
    questionSnapshots: { type: [quizQuestionSchema], required: true },
    selectedAnswers: { type: Schema.Types.Mixed, default: {} },
    flaggedQuestionIds: { type: [String], default: [] },
    score: { type: Number, min: 0, max: 100, default: 0 },
    correctCount: { type: Number, default: 0 },
    incorrectCount: { type: Number, default: 0 },
    unansweredCount: { type: Number, default: 0 },
    totalQuestions: { type: Number, default: 10 },
    passed: { type: Boolean, default: false },
    status: { type: String, enum: ['in_progress', 'completed'], default: 'in_progress', index: true },
    difficultyBreakdown: { type: Schema.Types.Mixed, default: {} },
    topicBreakdown: { type: [Schema.Types.Mixed], default: [] },
    startedAt: { type: Date, default: Date.now },
    submittedAt: { type: Date, default: null },
    timeTakenSeconds: { type: Number, default: null },
  },
  { timestamps: true },
);

quizAttemptSchema.index({ ownerId: 1, workspaceId: 1, quizId: 1, createdAt: -1 });
quizAttemptSchema.index({ ownerId: 1, workspaceId: 1, paperId: 1, createdAt: -1 });
quizAttemptSchema.index({ ownerId: 1, workspaceId: 1, status: 1, submittedAt: -1 });

export const Quiz = mongoose.models.Quiz || mongoose.model('Quiz', quizSchema);
export const QuizAttempt =
  mongoose.models.QuizAttempt || mongoose.model('QuizAttempt', quizAttemptSchema);
