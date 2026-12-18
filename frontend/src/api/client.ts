import { supabase } from '../lib/supabase';
import { useAuthStore } from '../store/authStore';
import { toast } from '../store/toastStore';

const rawApiBase = import.meta.env.VITE_API_BASE_URL as string | undefined;
export const API_BASE = rawApiBase ? rawApiBase.replace(/\/+$/, '') : '';

const DEFAULT_TIMEOUT_MS = 15_000;

let handlingSessionRevoked = false;

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export interface ApiFetchInit extends RequestInit {
  timeoutMs?: number;
  skipAuthRedirect?: boolean;
}

function buildRequestSignal(
  callerSignal?: AbortSignal | null,
  timeoutMs: number = DEFAULT_TIMEOUT_MS
): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (!callerSignal) return timeoutSignal;
  if ('any' in AbortSignal && typeof AbortSignal.any === 'function') {
    return AbortSignal.any([callerSignal, timeoutSignal]);
  }
  return callerSignal;
}

/** Returns the current Supabase access token from memory, falling back to `getSession()`. */
export async function getAccessToken(): Promise<string> {
  const memToken = useAuthStore.getState().session?.access_token;
  if (memToken) return memToken;

  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Not authenticated');
  return token;
}

/** Builds standard JSON + Bearer Authorization headers for `/api/*` requests. */
export async function getAuthHeaders(
  extra?: Record<string, string>
): Promise<Record<string, string>> {
  const token = await getAccessToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
    ...extra,
  };
}

interface ApiErrorBody {
  error?: string;
  code?: string;
}

async function executeApiFetch(
  input: RequestInfo | URL,
  init?: ApiFetchInit
): Promise<{ res: Response; errorBody?: ApiErrorBody }> {
  const {
    timeoutMs = DEFAULT_TIMEOUT_MS,
    signal: callerSignal,
    skipAuthRedirect = false,
    ...rest
  } = init ?? {};
  const signal = buildRequestSignal(callerSignal, timeoutMs);

  let res: Response;
  try {
    res = await fetch(input, {
      ...rest,
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'TimeoutError') {
      throw new ApiError('Yêu cầu quá thời gian chờ. Vui lòng thử lại.', 408, 'TIMEOUT');
    }
    throw err;
  }

  let errorBody: ApiErrorBody | undefined;

  if (res.status === 403 && !skipAuthRedirect) {
    errorBody = (await res.clone().json().catch(() => ({}))) as ApiErrorBody;
    const accessToken = useAuthStore.getState().session?.access_token;
    if (
      errorBody.code === 'MFA_REQUIRED' && accessToken &&
      new Headers(rest.headers).get('Authorization') === `Bearer ${accessToken}`
    ) {
      useAuthStore.setState({ needsMfaVerification: true });
    }
  }

  if (res.status === 401 && !skipAuthRedirect) {
    const parsed = (await res
      .clone()
      .json()
      .catch(() => ({}))) as ApiErrorBody;
    errorBody = parsed;

    if (parsed.code === 'SESSION_REVOKED' || useAuthStore.getState().session !== null) {
      if (!handlingSessionRevoked) {
        handlingSessionRevoked = true;
        toast.error(
          parsed.code === 'SESSION_REVOKED'
            ? 'Phiên đăng nhập đã bị thu hồi. Vui lòng đăng nhập lại.'
            : 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
        );
        void useAuthStore
          .getState()
          .forceLocalSignOut({ localOnly: true })
          .finally(() => {
            handlingSessionRevoked = false;
          });
      }
    }
  } else if (res.status === 503) {
    const parsed = (await res
      .clone()
      .json()
      .catch(() => ({}))) as ApiErrorBody;
    errorBody = parsed;

    if (
      parsed.code === 'SESSION_VERIFY_UNAVAILABLE' ||
      parsed.code === 'AUTH_SERVICE_UNAVAILABLE'
    ) {
      throw new ApiError(
        'Dịch vụ xác thực tạm thời gián đoạn. Vui lòng thử lại sau ít giây.',
        503,
        parsed.code
      );
    }
  }

  return { res, errorBody };
}

/**
 * Wrapper around `fetch` for backend `/api/*` requests.
 * Enforces a default 15s timeout, handles `401` / `SESSION_REVOKED`
 * (local sign-out + React Query cache clear) and `503` auth service unavailability.
 */
export async function apiFetch(input: RequestInfo | URL, init?: ApiFetchInit): Promise<Response> {
  const { res } = await executeApiFetch(input, init);
  return res;
}

export interface ApiJsonInit extends ApiFetchInit {
  fallbackError?: string;
}

/**
 * Performs an authenticated `/api/*` request, parses JSON, and throws a normalized `ApiError` on failure.
 */
export async function apiJson<T>(path: string, init: ApiJsonInit = {}): Promise<T> {
  const { fallbackError = 'API error', headers: customHeaders, ...rest } = init;
  let token: string;
  try {
    token = await getAccessToken();
  } catch {
    throw new ApiError('Bạn cần đăng nhập để thực hiện thao tác này', 401, 'UNAUTHENTICATED');
  }

  const mergedHeaders = new Headers(customHeaders);
  if (!mergedHeaders.has('Authorization')) {
    mergedHeaders.set('Authorization', `Bearer ${token}`);
  }
  if (!mergedHeaders.has('Content-Type') && !(rest.body instanceof Blob) && !(rest.body instanceof FormData)) {
    mergedHeaders.set('Content-Type', 'application/json');
  }

  const { res, errorBody } = await executeApiFetch(`${API_BASE}${path}`, {
    ...rest,
    headers: mergedHeaders,
  });

  if (!res.ok) {
    const body =
      errorBody ??
      (await res.json().catch(() => ({} as ApiErrorBody)));

    if (res.status === 401) {
      throw new ApiError(
        body.code === 'SESSION_REVOKED'
          ? 'Phiên đăng nhập đã bị thu hồi. Vui lòng đăng nhập lại.'
          : 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
        401,
        body.code
      );
    }

    const message =
      res.status >= 500
        ? fallbackError
        : (body.error ?? fallbackError);
    throw new ApiError(message, res.status, body.code);
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}
