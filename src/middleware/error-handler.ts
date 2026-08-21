/**
 * Single Express error mapper. Known AppError subclasses keep their status;
 * everything else is a 500 with a generic client message (stack stays server-side).
 */
import { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/app-errors';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: err.message,
      ...(err.details !== undefined ? { details: err.details } : {}),
    });
    return;
  }

  console.error('unexpected error', err);
  res.status(500).json({ error: 'Internal server error' });
}
