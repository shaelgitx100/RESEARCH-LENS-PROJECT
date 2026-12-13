import mongoose, { Schema } from 'mongoose';

export const JOB_STATUSES = [
  'UPLOADED',
  'QUEUED',
  'EXTRACTING',
  'OCR_REQUIRED',
  'OCR_PROCESSING',
  'ANALYZING',
  'VALIDATING',
  'SAVING',
  'COMPLETED',
  'RETRYING',
  'FAILED',
  'CANCELLED',
] as const;

export type JobStatus = (typeof JOB_STATUSES)[number];

export const TERMINAL_JOB_STATUSES = new Set<JobStatus>(['COMPLETED', 'FAILED', 'CANCELLED']);
export const ACTIVE_JOB_STATUSES: JobStatus[] = [
  'UPLOADED',
  'QUEUED',
  'EXTRACTING',
  'OCR_REQUIRED',
  'OCR_PROCESSING',
  'ANALYZING',
  'VALIDATING',
  'SAVING',
  'RETRYING',
];

const processingJobSchema = new Schema(
  {
    jobId: { type: String, required: true, unique: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    workspaceId: { type: Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
    paperId: { type: Schema.Types.ObjectId, ref: 'Paper', required: true, index: true },
    fileId: { type: String, default: '' },
    jobType: { type: String, enum: ['pdf_pipeline', 'paper_analysis'], default: 'paper_analysis' },
    idempotencyKey: { type: String, index: true },
    status: { type: String, enum: JOB_STATUSES, default: 'QUEUED', index: true },
    currentStage: { type: String, default: 'queued' },
    progress: { type: Number, min: 0, max: 100, default: 0 },
    attempts: { type: Number, default: 0 },
    maximumAttempts: { type: Number, default: 5 },
    lastError: {
      code: String,
      category: String,
      message: String,
      retryable: Boolean,
      stage: String,
      at: Date,
    },
    lockOwner: { type: String, default: null },
    lockExpiresAt: { type: Date, default: null, index: true },
    nextRetryAt: { type: Date, default: null, index: true },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    processingMetadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true },
);

processingJobSchema.index({ userId: 1, paperId: 1, status: 1 });
processingJobSchema.index({ status: 1, lockExpiresAt: 1, nextRetryAt: 1 });
processingJobSchema.index({ createdAt: -1 });

export const ProcessingJob =
  mongoose.models.ProcessingJob || mongoose.model('ProcessingJob', processingJobSchema);
