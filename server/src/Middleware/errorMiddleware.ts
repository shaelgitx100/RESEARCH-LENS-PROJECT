import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../Utils/AppError.js';

function sanitizeErrorMessage(raw: unknown): string {
  const text = typeof raw === 'string' ? raw : raw instanceof Error ? raw.message : String(raw || '');
  return text
    .replace(/mongodb(?:\+srv)?:\/\/[^\s]+/gi, '[database-uri]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [redacted]')
    .replace(/AIza[A-Za-z0-9_-]{10,}/g, '[api-key]')
    .replace(/[A-Za-z]:\\[^\s]+|\/(?:Users|home|var|app)\/[^\s]+/g, '[path]')
    .trim()
    .slice(0, 220);
}

export const errorMiddleware: ErrorRequestHandler = (error, req, res, _next) => {
  if (error instanceof ZodError) {
    const first = error.issues?.[0];
    const detail = first
      ? `${first.path.length ? `${first.path.join('.')}: ` : ''}${first.message}`
      : 'Invalid input.';
    res.status(400).json({ error: detail, details: error.flatten() });
    return;
  }

  if (error instanceof AppError) {
    const status = Number.isInteger(error.status) && error.status >= 400 && error.status <= 599 ? error.status : 500;
    if (status >= 500) {
      console.error('Application request failed:', { path: req.originalUrl, status, message: sanitizeErrorMessage(error.message) });
    }
    res.status(status).json({ error: error.message || 'Request could not be completed.' });
    return;
  }

  if (error?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Invalid JSON request body.' });
    return;
  }

  if (error?.type === 'entity.too.large') {
    res.status(413).json({ error: 'Request payload exceeds the server size limit.' });
    return;
  }

  if (error?.name === 'JsonWebTokenError' || error?.name === 'TokenExpiredError') {
    res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
    return;
  }

  if (error?.name === 'CastError' || error?.name === 'BSONError') {
    res.status(400).json({ error: 'Invalid identifier format.' });
    return;
  }

  if (error?.name === 'MulterError') {
    res.status(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ error: error.message || 'Upload could not be processed.' });
    return;
  }

  if (error?.name === 'ValidationError') {
    const firstMsg = Object.values((error as { errors?: Record<string, { message?: string }> }).errors || {})[0]?.message;
    res.status(400).json({ error: firstMsg || 'Invalid paper or request data.' });
    return;
  }

  if (error?.name === 'MongoServerError' && (error as { code?: number }).code === 11000) {
    res.status(409).json({ error: 'This record already exists.' });
    return;
  }

  if (
    error?.name === 'MongoServerSelectionError' ||
    error?.name === 'MongoNetworkError' ||
    error?.name === 'MongooseServerSelectionError' ||
    error?.name === 'MongooseError'
  ) {
    res.status(503).json({ error: 'Database connection is temporarily unavailable. Please try again in a moment.' });
    return;
  }

  if (error?.name === 'AbortError' || error?.name === 'TimeoutError') {
    res.status(504).json({ error: 'Upstream request timed out. Please try again.' });
    return;
  }

  if ((typeof error?.status === 'number' && error.status >= 400 && error.status < 500) || [502, 503, 504].includes(error?.status)) {
    res.status(error.status).json({ error: sanitizeErrorMessage(error.message) || 'Request could not be completed.' });
    return;
  }

  const safeMsg = sanitizeErrorMessage(error?.message);
  const refId = Date.now().toString(36);
  console.error('Unhandled request failure:', { refId, method: req.method, path: req.originalUrl, name: error?.name, message: safeMsg });
  res.status(500).json({
    error: safeMsg
      ? `Server error (${refId}): ${safeMsg}`
      : `Unexpected server error (${refId}). Please retry.`,
  });
};
