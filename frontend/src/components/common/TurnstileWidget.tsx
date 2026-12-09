import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { TURNSTILE_SITE_KEY } from '../../constants/turnstile';

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      callback?: (token: string) => void;
      'expired-callback'?: () => void;
      'error-callback'?: () => void;
      appearance?: 'always' | 'execute' | 'interaction-only';
      theme?: 'light' | 'dark' | 'auto';
      size?: 'normal' | 'compact' | 'flexible';
    }
  ) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId?: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

export interface TurnstileWidgetHandle {
  reset: () => void;
  /** Resolves immediately if a token is ready, or waits until Turnstile finishes verifying (up to timeoutMs). */
  waitForToken: (timeoutMs?: number) => Promise<string | null>;
}

interface TurnstileWidgetProps {
  onToken: (token: string | null) => void;
  onError?: () => void;
}

const TURNSTILE_SCRIPT_ID = 'cf-turnstile-script';
const TURNSTILE_SCRIPT_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

let scriptLoadPromise: Promise<void> | null = null;

function loadTurnstileScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.turnstile) return Promise.resolve();
  if (scriptLoadPromise) return scriptLoadPromise;

  scriptLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.getElementById(TURNSTILE_SCRIPT_ID) as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Turnstile')), {
        once: true,
      });
      return;
    }

    const script = document.createElement('script');
    script.id = TURNSTILE_SCRIPT_ID;
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptLoadPromise = null;
      reject(new Error('Failed to load Turnstile'));
    };
    document.head.appendChild(script);
  });

  return scriptLoadPromise;
}

/**
 * Cloudflare Turnstile widget in Managed / Interaction-Only mode.
 * Verifies real users silently in the background and only shows a challenge for suspicious traffic.
 */
export const TurnstileWidget = forwardRef<TurnstileWidgetHandle, TurnstileWidgetProps>(
  function TurnstileWidget({ onToken, onError }, ref) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const widgetIdRef = useRef<string | null>(null);
    const tokenRef = useRef<string | null>(null);
    const waitersRef = useRef<Array<(token: string | null) => void>>([]);
    const onTokenRef = useRef(onToken);
    const onErrorRef = useRef(onError);

    onTokenRef.current = onToken;
    onErrorRef.current = onError;

    const flushWaiters = (token: string | null) => {
      if (waitersRef.current.length === 0) return;
      const pending = waitersRef.current.splice(0);
      for (const resolve of pending) resolve(token);
    };

    useImperativeHandle(ref, () => ({
      reset: () => {
        tokenRef.current = null;
        onTokenRef.current(null);
        flushWaiters(null);
        if (widgetIdRef.current && window.turnstile) {
          window.turnstile.reset(widgetIdRef.current);
        }
      },
      waitForToken: (timeoutMs = 20000) => {
        if (!TURNSTILE_SITE_KEY) return Promise.resolve(null);
        if (tokenRef.current) return Promise.resolve(tokenRef.current);

        return new Promise<string | null>((resolve) => {
          let settled = false;
          const finish = (token: string | null) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timerId);
            resolve(token);
          };

          const timerId = window.setTimeout(() => {
            waitersRef.current = waitersRef.current.filter((w) => w !== finish);
            finish(null);
          }, timeoutMs);

          waitersRef.current.push(finish);
        });
      },
    }));

    useEffect(() => {
      if (!TURNSTILE_SITE_KEY) return;

      let cancelled = false;

      loadTurnstileScript()
        .then(() => {
          if (cancelled || !containerRef.current || !window.turnstile) return;
          widgetIdRef.current = window.turnstile.render(containerRef.current, {
            sitekey: TURNSTILE_SITE_KEY,
            appearance: 'interaction-only',
            theme: 'auto',
            size: 'flexible',
            callback: (token: string) => {
              tokenRef.current = token;
              onTokenRef.current(token);
              flushWaiters(token);
            },
            'expired-callback': () => {
              tokenRef.current = null;
              onTokenRef.current(null);
            },
            'error-callback': () => {
              tokenRef.current = null;
              onTokenRef.current(null);
              flushWaiters(null);
              onErrorRef.current?.();
            },
          });
        })
        .catch(() => {
          if (!cancelled) {
            tokenRef.current = null;
            onTokenRef.current(null);
            flushWaiters(null);
            onErrorRef.current?.();
          }
        });

      return () => {
        cancelled = true;
        flushWaiters(null);
        if (widgetIdRef.current && window.turnstile) {
          window.turnstile.remove(widgetIdRef.current);
          widgetIdRef.current = null;
        }
      };
    }, []);

    if (!TURNSTILE_SITE_KEY) return null;

    return <div ref={containerRef} style={{ minHeight: 0 }} />;
  }
);
