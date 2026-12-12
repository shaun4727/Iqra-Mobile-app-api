import type { Request, Response, NextFunction } from 'express';
import { AppError } from '../utils/app-error.js';

interface RateEntry {
  count: number;
  resetAt: number;
}

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  message?: string;
}) {
  const buckets = new Map<string, RateEntry>();

  return (req: Request, _res: Response, next: NextFunction) => {
    const now = Date.now();
    const clientKey = req.ip ?? req.socket.remoteAddress ?? 'unknown';
    const current = buckets.get(clientKey);

    if (!current || now >= current.resetAt) {
      buckets.set(clientKey, { count: 1, resetAt: now + options.windowMs });
      return next();
    }

    if (current.count >= options.maxRequests) {
      return next(
        new AppError(
          429,
          options.message ?? 'Too many requests. Please try again later.',
        ),
      );
    }

    current.count += 1;
    return next();
  };
}