import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { supabase } from '../config/supabase.js';
import {
  extractSessionIdFromToken,
  touchAndVerifySession,
} from '../services/account/session.service.js';
import type { AuthRequest } from '../types/index.js';

const TOKEN_CACHE_TTL_MS = 30_000;
const MAX_TOKEN_CACHE_ENTRIES = 500;

interface CachedTokenEntry {
  userId: string;
  expiresAtMs: number;
}

const tokenCache = new Map<string, CachedTokenEntry>();
const inFlightUserVerifications = new Map<string, Promise<{ userId: string | null; unauthorized: boolean }>>();

function extractTokenExpMs(token: string): number {
  try {
    const parts = token.split('.');
    if (parts.length < 2) return 0;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as { exp?: number };
    return typeof payload.exp === 'number' ? payload.exp * 1000 : 0;
  } catch {
    return 0;
  }
}

function getTokenCacheKey(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function setTokenCache(key: string, entry: CachedTokenEntry): void {
  if (tokenCache.size >= MAX_TOKEN_CACHE_ENTRIES) {
    const oldestKey = tokenCache.keys().next().value;
    if (oldestKey) tokenCache.delete(oldestKey);
  }
  tokenCache.set(key, entry);
}

async function verifySupabaseToken(token: string): Promise<{ userId: string | null; unauthorized: boolean }> {
  const key = getTokenCacheKey(token);
  const now = Date.now();
  const cached = tokenCache.get(key);
  if (cached && cached.expiresAtMs > now) {
    return { userId: cached.userId, unauthorized: false };
  }
  if (cached) {
    tokenCache.delete(key);
  }

  const existing = inFlightUserVerifications.get(key);
  if (existing) return existing;

  const promise = (async () => {
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) {
      return { userId: null, unauthorized: true };
    }
    const jwtExpMs = extractTokenExpMs(token);
    const cacheUntil = jwtExpMs > 0
      ? Math.min(jwtExpMs, Date.now() + TOKEN_CACHE_TTL_MS)
      : Date.now() + TOKEN_CACHE_TTL_MS;
    if (cacheUntil > Date.now()) {
      setTokenCache(key, { userId: data.user.id, expiresAtMs: cacheUntil });
    }
    return { userId: data.user.id, unauthorized: false };
  })().finally(() => {
    inFlightUserVerifications.delete(key);
  });

  inFlightUserVerifications.set(key, promise);
  return promise;
}

export async function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing or invalid Authorization header' });
    return;
  }

  const token = authHeader.slice(7);

  let userId: string | null = null;
  let unauthorized = false;
  try {
    const verified = await verifySupabaseToken(token);
    userId = verified.userId;
    unauthorized = verified.unauthorized;
  } catch (err) {
    console.error('[Auth] Failed to verify token with Supabase:', err);
    res.status(503).json({
      error: 'Authentication service temporarily unavailable',
      code: 'AUTH_SERVICE_UNAVAILABLE',
    });
    return;
  }

  if (unauthorized || !userId) {
    res.status(401).json({ error: 'Invalid or expired token' });
    return;
  }

  const sessionId = extractSessionIdFromToken(token);
  if (sessionId) {
    // Rely on Express `trust proxy` setting (`req.ip`) rather than raw X-Forwarded-For to prevent IP spoofing
    const ipAddress = req.ip ?? null;
    const userAgent = String(req.headers['user-agent'] ?? '');

    try {
      const isActive = await touchAndVerifySession({
        sessionId,
        userId,
        userAgent,
        ipAddress,
      });

      if (!isActive) {
        res.status(401).json({
          error: 'Session has been revoked',
          code: 'SESSION_REVOKED',
        });
        return;
      }
    } catch (err) {
      console.error('[Auth] Failed to verify user session:', err);
      res.status(503).json({
        error: 'Authentication service temporarily unavailable',
        code: 'SESSION_VERIFY_UNAVAILABLE',
      });
      return;
    }
  }

  (req as AuthRequest).user = { id: userId, sessionId };
  next();
}
