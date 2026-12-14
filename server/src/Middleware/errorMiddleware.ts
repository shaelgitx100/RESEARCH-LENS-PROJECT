import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../Utils/AppError.js';

export const errorMiddleware: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({ error: 'Invalid input.', details: error.flatten() });
    return;
  }
  if (error instanceof AppError) {
    const status = Number.isInteger(error.status) && error.status >= 400 && error.status <= 599 ? error.status : 500;
    if (status >= 500) console.error('Application request failed:', { status, message: error.message });
    res.status(status).json({ error: error.message || 'Request could not be completed.' });
    return;
  }
  if (error?.name === 'CastError') {
    res.status(400).json({ error: 'Invalid identifier.' });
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
  if (error?.name === 'MongoServerSelectionError' || error?.name === 'MongoNetworkError' || error?.name === 'MongooseServerSelectionError') {
    res.status(503).json({ error: 'Database connection is temporarily unavailable. Please try again in a moment.' });
    return;
  }
  if ((typeof error?.status === 'number' && error.status >= 400 && error.status < 500) || [502, 503, 504].includes(error?.status)) {
    res.status(error.status).json({ error: error.message || 'Request could not be completed.' });
    return;
  }
  console.error('Request failed:', error?.message || error);
  res.status(500).json({ error: 'Request failed. Please try again.' });
};
