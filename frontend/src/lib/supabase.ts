import { createClient } from '@supabase/supabase-js';

export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
export const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANONYMOUS_KEY as string;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANONYMOUS_KEY');
}

/** Backoff delays (ms) between retries: 0.5s, 1s, 2s (~3.5s total) */
const CLOCK_SKEW_BACKOFF_MS = [500, 1000, 2000];

function isClockSkewBody(text: string): boolean {
  return text.includes('JWT issued at future') || text.includes('PGRST303');
}

/**
 * Custom fetch with exponential backoff retry when the server rejects requests due
 * to clock skew ("JWT issued at future"). Waits for server clock to catch up with token `iat`.
 */
async function fetchWithClockSkewRetry(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  let res = await fetch(input, init);

  for (const delay of CLOCK_SKEW_BACKOFF_MS) {
    if (res.status !== 401 && res.status !== 400) return res;

    const body = await res.clone().text().catch(() => '');
    if (!isClockSkewBody(body)) return res;

    console.warn(`Clock skew detected (JWT issued at future). Retrying in ${delay}ms...`);
    await new Promise((resolve) => setTimeout(resolve, delay));
    res = await fetch(input, init);
  }

  return res;
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    flowType: 'pkce',
    detectSessionInUrl: true,
    autoRefreshToken: true,
    persistSession: true,
  },
  global: { fetch: fetchWithClockSkewRetry },
});

