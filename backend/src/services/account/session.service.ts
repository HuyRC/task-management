import { query } from '../../config/neon.js';

let tableReadyPromise: Promise<void> | null = null;

/** Ensures the user_sessions table exists in Neon DB (runs once per process). */
export function ensureSessionsTable(): Promise<void> {
  if (!tableReadyPromise) {
    tableReadyPromise = query(`
      CREATE TABLE IF NOT EXISTS public.user_sessions (
        id             text        PRIMARY KEY,
        user_id        uuid        NOT NULL,
        device_name    text        NOT NULL,
        browser        text        NOT NULL,
        os             text        NOT NULL,
        device_type    text        NOT NULL DEFAULT 'desktop',
        ip_address     text,
        user_agent     text,
        created_at     timestamptz NOT NULL DEFAULT now(),
        last_active_at timestamptz NOT NULL DEFAULT now(),
        revoked_at     timestamptz
      );
      CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON public.user_sessions(user_id);
    `)
      .then(() => undefined)
      .catch((err) => {
        tableReadyPromise = null;
        throw err;
      });
  }
  return tableReadyPromise;
}

/** Extracts the Supabase session_id claim from a verified JWT access token. */
export function extractSessionIdFromToken(token: string): string | null {
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
      session_id?: string;
    };
    return typeof payload.session_id === 'string' && payload.session_id.length > 0
      ? payload.session_id
      : null;
  } catch {
    return null;
  }
}

export function parseUserAgent(ua: string): {
  browser: string;
  os: string;
  deviceType: 'desktop' | 'mobile';
  deviceName: string;
} {
  const lower = ua.toLowerCase();

  let browser = 'Trình duyệt';
  if (lower.includes('edg/')) browser = 'Edge';
  else if (lower.includes('opr/') || lower.includes('opera')) browser = 'Opera';
  else if (lower.includes('chrome/') && !lower.includes('edg/')) browser = 'Chrome';
  else if (lower.includes('firefox/')) browser = 'Firefox';
  else if (lower.includes('safari/') && !lower.includes('chrome/')) browser = 'Safari';

  let os = 'Không rõ';
  let deviceType: 'desktop' | 'mobile' = 'desktop';

  if (lower.includes('iphone')) {
    os = 'iOS (iPhone)';
    deviceType = 'mobile';
  } else if (lower.includes('ipad')) {
    os = 'iPadOS';
    deviceType = 'mobile';
  } else if (lower.includes('android')) {
    os = 'Android';
    deviceType = 'mobile';
  } else if (lower.includes('windows')) {
    os = 'Windows';
  } else if (lower.includes('mac os x') || lower.includes('macintosh')) {
    os = 'macOS';
  } else if (lower.includes('linux')) {
    os = 'Linux';
  }

  return {
    browser,
    os,
    deviceType,
    deviceName: `${browser} · ${os}`,
  };
}

const SESSION_CACHE_TTL_MS = 30_000;
const LAST_ACTIVE_THROTTLE_MS = 60_000;
const MAX_SESSION_CACHE_ENTRIES = 500;

const activeSessionCache = new Map<string, number>();
const inFlightSessionChecks = new Map<string, Promise<boolean>>();

function getSessionCacheKey(userId: string, sessionId: string): string {
  return `${userId}:${sessionId}`;
}

function setSessionCache(key: string): void {
  if (activeSessionCache.size >= MAX_SESSION_CACHE_ENTRIES) {
    const oldestKey = activeSessionCache.keys().next().value;
    if (oldestKey) activeSessionCache.delete(oldestKey);
  }
  activeSessionCache.set(key, Date.now());
}

/** Immediately invalidates cached active-session entries when sessions are revoked. */
export function invalidateSessionCache(params: {
  userId: string;
  sessionId?: string;
  keepSessionId?: string | null;
}): void {
  if (params.sessionId) {
    activeSessionCache.delete(getSessionCacheKey(params.userId, params.sessionId));
    return;
  }
  const prefix = `${params.userId}:`;
  const keepKey = params.keepSessionId ? getSessionCacheKey(params.userId, params.keepSessionId) : null;
  for (const key of activeSessionCache.keys()) {
    if (key.startsWith(prefix) && key !== keepKey) {
      activeSessionCache.delete(key);
    }
  }
}

/**
 * Records or updates the active session and returns false if the session was revoked.
 * Uses a short-TTL active cache, in-flight deduplication, and 60s last_active_at write throttling.
 */
export async function touchAndVerifySession(params: {
  sessionId: string;
  userId: string;
  userAgent: string;
  ipAddress: string | null;
}): Promise<boolean> {
  const cacheKey = getSessionCacheKey(params.userId, params.sessionId);
  const cachedAt = activeSessionCache.get(cacheKey);
  if (cachedAt !== undefined && Date.now() - cachedAt < SESSION_CACHE_TTL_MS) {
    return true;
  }

  const existingCheck = inFlightSessionChecks.get(cacheKey);
  if (existingCheck) return existingCheck;

  const checkPromise = (async (): Promise<boolean> => {
    await ensureSessionsTable();

    // Fast primary-key read first to avoid unnecessary row locks on every request
    const existing = await query(
      `SELECT revoked_at, last_active_at
       FROM public.user_sessions
       WHERE id = $1`,
      [params.sessionId]
    );

    const existingRow = existing.rows[0] as
      | { revoked_at: string | null; last_active_at: string }
      | undefined;

    if (existingRow) {
      if (existingRow.revoked_at != null) {
        activeSessionCache.delete(cacheKey);
        return false;
      }

      const lastActiveMs = new Date(existingRow.last_active_at).getTime();
      if (!Number.isFinite(lastActiveMs) || Date.now() - lastActiveMs >= LAST_ACTIVE_THROTTLE_MS) {
        await query(
          `UPDATE public.user_sessions
           SET last_active_at = NOW(),
               ip_address = COALESCE($2, ip_address)
           WHERE id = $1 AND revoked_at IS NULL`,
          [params.sessionId, params.ipAddress]
        );
      }

      setSessionCache(cacheKey);
      return true;
    }

    const parsed = parseUserAgent(params.userAgent);
    const result = await query(
      `INSERT INTO public.user_sessions (
         id, user_id, device_name, browser, os, device_type, ip_address, user_agent
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO UPDATE
       SET last_active_at = NOW(),
           ip_address = COALESCE(EXCLUDED.ip_address, user_sessions.ip_address)
       RETURNING revoked_at, (xmax = 0) AS is_new`,
      [
        params.sessionId,
        params.userId,
        parsed.deviceName,
        parsed.browser,
        parsed.os,
        parsed.deviceType,
        params.ipAddress,
        params.userAgent || null,
      ]
    );

    const row = result.rows[0];
    if (row?.is_new) {
      // Supersede older un-revoked sessions from the same browser & IP (e.g. after re-login)
      await query(
        `UPDATE public.user_sessions
         SET revoked_at = NOW()
         WHERE user_id = $1
           AND id <> $2
           AND user_agent IS NOT DISTINCT FROM $3
           AND ip_address IS NOT DISTINCT FROM $4
           AND revoked_at IS NULL`,
        [params.userId, params.sessionId, params.userAgent || null, params.ipAddress]
      );
    }

    const isActive = row?.revoked_at == null;
    if (isActive) {
      setSessionCache(cacheKey);
    } else {
      activeSessionCache.delete(cacheKey);
    }
    return isActive;
  })().finally(() => {
    inFlightSessionChecks.delete(cacheKey);
  });

  inFlightSessionChecks.set(cacheKey, checkPromise);
  return checkPromise;
}
