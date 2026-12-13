import { AppError } from './AppError.js';

export type PipelineErrorCategory =
  | 'UPLOAD_ERROR'
  | 'FILE_VALIDATION_ERROR'
  | 'PDF_EXTRACTION_ERROR'
  | 'OCR_ERROR'
  | 'GEMINI_TIMEOUT'
  | 'GEMINI_RATE_LIMIT'
  | 'GEMINI_UNAVAILABLE'
  | 'GEMINI_INVALID_RESPONSE'
  | 'DATABASE_ERROR'
  | 'JOB_PROCESSING_ERROR'
  | 'STORAGE_ERROR'
  | 'INTERNAL_SERVER_ERROR';

export class PipelineError extends AppError {
  readonly category: PipelineErrorCategory;
  readonly retryable: boolean;

  constructor(
    statusCode: number,
    category: PipelineErrorCategory,
    message: string,
    retryable = false,
  ) {
    super(statusCode, message);
    this.name = 'PipelineError';
    this.category = category;
    this.retryable = retryable;
  }
}

export function maskUserId(userId?: string | null): string {
  if (!userId) return 'anon';
  const str = String(userId);
  return str.length <= 6 ? '***' : `${str.slice(0, 3)}***${str.slice(-3)}`;
}

export function classifyPipelineError(error: unknown): {
  category: PipelineErrorCategory;
  statusCode: number;
  message: string;
  retryable: boolean;
} {
  if (error instanceof PipelineError) {
    return {
      category: error.category,
      statusCode: error.status,
      message: error.message,
      retryable: error.retryable,
    };
  }
  if (error instanceof AppError) {
    const status = error.status;
    const category: PipelineErrorCategory =
      status === 429
        ? 'GEMINI_RATE_LIMIT'
        : status === 504
          ? 'GEMINI_TIMEOUT'
          : status === 503
            ? 'GEMINI_UNAVAILABLE'
            : status === 502
              ? 'GEMINI_INVALID_RESPONSE'
              : status === 415 || status === 422 || status === 400
                ? 'FILE_VALIDATION_ERROR'
                : 'JOB_PROCESSING_ERROR';
    return {
      category,
      statusCode: status,
      message: error.message,
      retryable: [429, 500, 502, 503, 504].includes(status),
    };
  }

  const msg = error instanceof Error ? error.message : String(error);
  const lower = msg.toLowerCase();
  if (lower.includes('timeout') || lower.includes('abort')) {
    return { category: 'GEMINI_TIMEOUT', statusCode: 504, message: 'Processing timed out. Retry will resume from the last completed step.', retryable: true };
  }
  if (lower.includes('429') || lower.includes('rate limit') || lower.includes('quota')) {
    return { category: 'GEMINI_RATE_LIMIT', statusCode: 429, message: 'AI service is temporarily rate-limited. Retrying automatically.', retryable: true };
  }
  if (lower.includes('503') || lower.includes('unavailable')) {
    return { category: 'GEMINI_UNAVAILABLE', statusCode: 503, message: 'AI service is temporarily unavailable. Retrying automatically.', retryable: true };
  }
  if (lower.includes('mongo') || lower.includes('topology') || lower.includes('econn')) {
    return { category: 'DATABASE_ERROR', statusCode: 503, message: 'Database connection was interrupted. Please retry.', retryable: true };
  }
  if (lower.includes('blob') || lower.includes('storage')) {
    return { category: 'STORAGE_ERROR', statusCode: 502, message: 'Could not retrieve stored PDF from cloud storage.', retryable: true };
  }
  return {
    category: 'INTERNAL_SERVER_ERROR',
    statusCode: 500,
    message: msg || 'Unexpected pipeline failure.',
    retryable: false,
  };
}

export function logPipelineEvent(
  level: 'info' | 'warn' | 'error',
  event: string,
  meta: {
    requestId?: string;
    jobId?: string;
    userId?: string;
    paperId?: string;
    stage?: string;
    durationMs?: number;
    attempt?: number;
    model?: string;
    category?: PipelineErrorCategory;
    httpStatus?: number;
    recoveryStatus?: string;
    detail?: string;
  },
) {
  const safePayload = {
    ts: new Date().toISOString(),
    event,
    ...(meta.requestId ? { requestId: meta.requestId } : {}),
    ...(meta.jobId ? { jobId: meta.jobId } : {}),
    ...(meta.userId ? { userId: maskUserId(meta.userId) } : {}),
    ...(meta.paperId ? { paperId: String(meta.paperId) } : {}),
    ...(meta.stage ? { stage: meta.stage } : {}),
    ...(meta.durationMs !== undefined ? { durationMs: meta.durationMs } : {}),
    ...(meta.attempt !== undefined ? { attempt: meta.attempt } : {}),
    ...(meta.model ? { model: meta.model } : {}),
    ...(meta.category ? { category: meta.category } : {}),
    ...(meta.httpStatus !== undefined ? { httpStatus: meta.httpStatus } : {}),
    ...(meta.recoveryStatus ? { recoveryStatus: meta.recoveryStatus } : {}),
    ...(meta.detail ? { detail: meta.detail.slice(0, 240) } : {}),
  };
  if (level === 'error') console.error('[Pipeline]', JSON.stringify(safePayload));
  else if (level === 'warn') console.warn('[Pipeline]', JSON.stringify(safePayload));
  else console.info('[Pipeline]', JSON.stringify(safePayload));
}
