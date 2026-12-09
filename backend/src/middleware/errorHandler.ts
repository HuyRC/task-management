import type { NextFunction, Request, Response } from 'express';

export class AppError extends Error {
  statusCode: number;
  code?: string;

  constructor(message: string, statusCode = 400, code?: string) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

const SENSITIVE_KEY_RE = /^(authorization|password|token|access_token|refresh_token|email|secret|api_key)$/i;

function maskSensitiveValue(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return value
      .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
      .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[REDACTED_EMAIL]');
  }
  if (Array.isArray(value)) {
    return value.map(maskSensitiveValue);
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SENSITIVE_KEY_RE.test(k) ? '[REDACTED]' : maskSensitiveValue(v);
    }
    return out;
  }
  return value;
}

interface PgLikeError {
  code?: string;
  status?: number;
  statusCode?: number;
  type?: string;
  message?: string;
  stack?: string;
}

export function respondWithInternalError(err: unknown, req: Request, res: Response): void {
  const e = (err ?? {}) as PgLikeError;

  console.error('[API Error]', {
    method: req.method,
    path: req.originalUrl,
    message: maskSensitiveValue(e.message ?? String(err)),
    code: e.code,
    headers: maskSensitiveValue({
      authorization: req.headers.authorization,
      'user-agent': req.headers['user-agent'],
    }),
    ...(process.env.NODE_ENV !== 'production' && e.stack
      ? { stack: maskSensitiveValue(e.stack) }
      : {}),
  });

  if (res.headersSent) return;

  res.status(500).json({
    error: 'Internal server error',
    code: 'INTERNAL_ERROR',
  });
}

/**
 * Global Express error-handling middleware.
 * Masks sensitive fields in server logs and prevents internal DB/SDK error leakage to clients.
 */
export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (res.headersSent) return;

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: err.message,
      ...(err.code ? { code: err.code } : {}),
    });
    return;
  }

  const e = (err ?? {}) as PgLikeError;

  // Malformed JSON payload
  if (err instanceof SyntaxError && e.status === 400 && 'body' in err) {
    res.status(400).json({ error: 'Invalid JSON payload', code: 'INVALID_JSON' });
    return;
  }

  // Payload too large
  if (e.type === 'entity.too.large' || e.status === 413 || e.statusCode === 413) {
    res.status(413).json({ error: 'Payload too large', code: 'PAYLOAD_TOO_LARGE' });
    return;
  }

  // PostgreSQL constraint / syntax codes
  if (e.code === '22P02') {
    res.status(400).json({ error: 'Invalid identifier or parameter format', code: 'INVALID_INPUT' });
    return;
  }
  if (e.code === '23505') {
    res.status(409).json({ error: 'Resource already exists', code: 'CONFLICT' });
    return;
  }
  if (e.code === '23503') {
    res.status(400).json({ error: 'Referenced resource does not exist', code: 'INVALID_REFERENCE' });
    return;
  }

  respondWithInternalError(err, req, res);
}
