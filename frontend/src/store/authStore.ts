import { create } from 'zustand';
import type { User, Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { queryClient } from '../lib/queryClient';
import { revokeAllSessions } from '../api/account';
import { apiFetch, API_BASE } from '../api/client';

/** Revokes all other active sessions in both Neon (`user_sessions`) and Supabase Auth. */
async function revokeOtherSessionsBestEffort(): Promise<void> {
  try {
    await revokeAllSessions('others');
  } catch (err) {
    console.error('Failed to revoke other backend sessions:', err);
  }
  try {
    await supabase.auth.signOut({ scope: 'others' });
  } catch (err) {
    console.error('Failed to revoke other Supabase sessions:', err);
  }
}

/** Checks whether the current session requires a 2FA (TOTP) challenge to reach AAL2. */
async function checkNeedsMfa(): Promise<boolean> {
  try {
    const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || !data) return false;
    return data.currentLevel === 'aal1' && data.nextLevel === 'aal2';
  } catch {
    return false;
  }
}

/** Races a promise against a timeout. Rejects with a clear message if too slow. */
function withTimeout<T>(promise: Promise<T>, ms = 15000): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Kết nối tới server xác thực bị timeout. Vui lòng kiểm tra mạng hoặc thử lại sau.')), ms)
    ),
  ]);
}

interface AuthState {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  isRecoveryMode: boolean;
  authCallbackError: 'link' | 'recovery' | 'sign-in' | null;
  needsMfaVerification: boolean;

  initialize: () => Promise<() => void>;
  refreshAalStatus: () => Promise<boolean>;
  signIn: (email: string, password: string, captchaToken?: string) => Promise<void>;
  signUp: (email: string, password: string, displayName?: string, captchaToken?: string) => Promise<void>;
  signOut: () => Promise<void>;
  forceLocalSignOut: (options?: { localOnly?: boolean }) => Promise<void>;
  updateProfile: (data: {
    display_name?: string;
    avatar_color?: string;
    avatar_url?: string | null;
    avatar_path?: string | null;
    notif_deadline?: boolean;
    notif_email?: boolean;
    notif_lead_minutes?: number;
    notif_quiet_enabled?: boolean;
    notif_quiet_start?: string;
    notif_quiet_end?: string;
    notif_tz_offset?: number;
  }) => Promise<void>;
  createPassword: (newPassword: string) => Promise<void>;
  updatePassword: (
    currentPassword: string,
    newPassword: string,
    captchaToken?: string,
    mfaCode?: string
  ) => Promise<void>;
  resetPasswordForEmail: (email: string, captchaToken?: string) => Promise<void>;
  updatePasswordAfterRecovery: (newPassword: string) => Promise<void>;
  leavePasswordRecovery: () => Promise<void>;
  clearAuthCallbackError: () => void;
}

function isRecoveryUrl(params: URLSearchParams): boolean {
  return params.get('mode') === 'reset-password' || params.get('type') === 'recovery';
}

function cleanAuthCallbackUrl(leaveRecovery = false): void {
  const url = new URL(window.location.href);
  for (const key of ['code', 'error', 'error_code', 'error_description']) {
    url.searchParams.delete(key);
  }
  if (leaveRecovery) {
    url.searchParams.delete('mode');
    url.searchParams.delete('type');
  }
  const hash = new URLSearchParams(url.hash.slice(1));
  if (hash.has('error') || hash.has('error_code') || hash.has('error_description')) {
    url.hash = '';
  }
  if (url.href !== window.location.href) {
    window.history.replaceState(window.history.state, '', url);
  }
}

// Guard against duplicate auth listener subscriptions while remaining React StrictMode safe
let initialized = false;
let activeSubscription: { unsubscribe: () => void } | null = null;
// Suppresses transient AAL1 -> AAL2 redirect while updatePassword re-authenticates & verifies TOTP
let isPasswordUpdateInProgress = false;

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  session: null,
  isLoading: true,
  isRecoveryMode: false,
  authCallbackError: null,
  needsMfaVerification: false,

  initialize: async () => {
    const initialUrl = new URL(window.location.href);
    const initialIsRecovery = isRecoveryUrl(initialUrl.searchParams);

    // Register listener if not currently active (StrictMode cleanup unsubscribes and clears activeSubscription)
    if (!activeSubscription) {
      const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
        set((state) => {
          let nextRecovery = state.isRecoveryMode;
          if (event === 'PASSWORD_RECOVERY') {
            nextRecovery = true;
          } else if (event === 'SIGNED_OUT') {
            nextRecovery = false;
          }
          return {
            session,
            user: session?.user ?? null,
            isRecoveryMode: nextRecovery,
            ...(event === 'SIGNED_OUT' || event === 'MFA_CHALLENGE_VERIFIED'
              ? { needsMfaVerification: false }
              : {}),
          };
        });

        if (
          session &&
          !isPasswordUpdateInProgress &&
          (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED')
        ) {
          void checkNeedsMfa().then((needsMfa) => {
            if (!isPasswordUpdateInProgress && get().session?.access_token === session.access_token) {
              set({ needsMfaVerification: needsMfa });
            }
          });
        }
      });
      activeSubscription = listener.subscription;
    }

    const cleanup = () => {
      activeSubscription?.unsubscribe();
      activeSubscription = null;
      initialized = false;
    };

    if (initialized) {
      set((state) => ({
        isLoading: false,
        isRecoveryMode: initialIsRecovery || state.isRecoveryMode,
      }));
      return cleanup;
    }
    initialized = true;

    set({ isLoading: true, isRecoveryMode: initialIsRecovery });

    try {
      const { error: callbackError } = await withTimeout(supabase.auth.initialize(), 10000);
      const callbackUrl = new URL(window.location.href);
      const { data, error } = await withTimeout(supabase.auth.getSession(), 10000);
      if (error) {
        console.error('Error getting auth session:', error);
      }
      const session = data?.session ?? null;
      const recoveryRequested = initialIsRecovery || get().isRecoveryMode;
      // Supabase removes the PKCE code after a successful exchange.
      const failedCallback = !!callbackError || callbackUrl.searchParams.has('code') ||
        ['error', 'error_code', 'error_description'].some((key) => initialUrl.searchParams.has(key)) ||
        (recoveryRequested && !session);
      let callbackFailure: AuthState['authCallbackError'] = null;
      if (failedCallback) {
        callbackFailure = recoveryRequested ? 'recovery' : initialUrl.pathname === '/account' ? 'link' : 'sign-in';
        cleanAuthCallbackUrl();
      }
      const needsMfa = session ? await checkNeedsMfa() : false;
      set((state) => ({
        session,
        user: session?.user ?? null,
        needsMfaVerification: needsMfa,
        isRecoveryMode: state.isRecoveryMode || initialIsRecovery,
        authCallbackError: callbackFailure,
      }));
    } catch (err) {
      console.error('Failed to initialize auth:', err);
      set({
        session: null,
        user: null,
        needsMfaVerification: false,
        authCallbackError: initialIsRecovery ? 'recovery' : null,
      });
    } finally {
      set({ isLoading: false });
    }

    return cleanup;
  },

  refreshAalStatus: async () => {
    const needsMfa = await checkNeedsMfa();
    set({ needsMfaVerification: needsMfa });
    return needsMfa;
  },

  signIn: async (email, password, captchaToken) => {
    const { error } = await withTimeout(
      supabase.auth.signInWithPassword({
        email,
        password,
        options: captchaToken ? { captchaToken } : undefined,
      })
    );
    if (error) throw error;
    const needsMfa = await checkNeedsMfa();
    set({ needsMfaVerification: needsMfa });
  },

  signUp: async (email, password, displayName, captchaToken) => {
    const emailRedirectTo = `${window.location.origin}/auth`;
    const { error } = await withTimeout(
      supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo,
          ...(captchaToken ? { captchaToken } : {}),
          data: { display_name: displayName ?? email.split('@')[0] },
        },
      })
    );
    if (error) throw error;
    // Do not throw on empty identities[] to prevent user enumeration
  },

  signOut: async () => {
    const token = get().session?.access_token;
    if (token && API_BASE) {
      await apiFetch(`${API_BASE}/account/sessions/current`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
        skipAuthRedirect: true,
      }).catch(() => undefined);
    }
    await supabase.auth.signOut().catch(() => undefined);
    set({ user: null, session: null, isRecoveryMode: false, needsMfaVerification: false });
    // Flush React Query cache to prevent stale user data from leaking into next session
    queryClient.clear();
  },

  forceLocalSignOut: async (options) => {
    await supabase.auth.signOut(options?.localOnly ? { scope: 'local' } : undefined).catch(() => undefined);
    set({ user: null, session: null, isRecoveryMode: false, needsMfaVerification: false });
    queryClient.clear();
  },

  updateProfile: async (data) => {
    const { data: result, error } = await supabase.auth.updateUser({
      data: {
        ...get().user?.user_metadata,
        ...data,
      },
    });
    if (error) throw error;
    if (result.user) set({ user: result.user });
  },

  createPassword: async (newPassword) => {
    const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error) throw error;
    if (data.nextLevel === 'aal2' && data.currentLevel !== 'aal2') {
      set({ needsMfaVerification: true });
      throw new Error('MFA_REQUIRED');
    }
    const { error: updateError } = await withTimeout(supabase.auth.updateUser({ password: newPassword }));
    if (updateError) throw updateError;
  },

  updatePassword: async (
    currentPassword: string,
    newPassword: string,
    captchaToken?: string,
    mfaCode?: string
  ) => {
    const user = get().user;
    if (!user?.email) throw new Error('Không tìm thấy thông tin tài khoản');

    // Check if the user has a verified TOTP factor before creating a new AAL1 session
    const { data: factorsData } = await supabase.auth.mfa.listFactors();
    const totpFactor =
      factorsData?.totp?.find((f) => f.status === 'verified') ??
      factorsData?.all?.find((f) => f.factor_type === 'totp' && f.status === 'verified');

    if (totpFactor && !mfaCode?.trim()) {
      throw new Error('MFA_REQUIRED');
    }

    isPasswordUpdateInProgress = true;
    try {
      // 1. Re-authenticate with current password
      const { error: verifyError } = await supabase.auth.signInWithPassword({
        email: user.email,
        password: currentPassword,
        options: captchaToken ? { captchaToken } : undefined,
      });
      if (verifyError) {
        throw new Error('Mật khẩu hiện tại không chính xác');
      }

      // 2. Elevate new session to AAL2 when 2FA is enabled so updateUser({ password }) is permitted
      if (totpFactor && mfaCode?.trim()) {
        const { error: mfaErr } = await supabase.auth.mfa.challengeAndVerify({
          factorId: totpFactor.id,
          code: mfaCode.trim(),
        });
        if (mfaErr) {
          throw new Error('Mã OTP 2FA không chính xác hoặc đã hết hạn.');
        }
        set({ needsMfaVerification: false });
      }

      // 3. Update to new password
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) throw updateError;

      // 4. Revoke all other sessions so old devices must re-authenticate
      await revokeOtherSessionsBestEffort();
    } finally {
      isPasswordUpdateInProgress = false;
      const stillNeedsMfa = await checkNeedsMfa();
      set({ needsMfaVerification: stillNeedsMfa });
    }
  },

  resetPasswordForEmail: async (email: string, captchaToken?: string) => {
    const redirectTo = `${window.location.origin}/auth?mode=reset-password`;
    const { error } = await withTimeout(
      supabase.auth.resetPasswordForEmail(email, {
        redirectTo,
        ...(captchaToken ? { captchaToken } : {}),
      })
    );
    if (error) throw error;
  },

  updatePasswordAfterRecovery: async (newPassword: string) => {
    const { isRecoveryMode, authCallbackError, session } = get();
    if (!isRecoveryMode || authCallbackError === 'recovery' || !session) {
      throw new Error('Invalid recovery session');
    }
    const { error } = await withTimeout(
      supabase.auth.updateUser({ password: newPassword })
    );
    if (error) throw error;
    await revokeOtherSessionsBestEffort();
    cleanAuthCallbackUrl(true);
    await get().signOut();
    set({ authCallbackError: null });
  },

  leavePasswordRecovery: async () => {
    const { isRecoveryMode, authCallbackError, session } = get();
    if (!isRecoveryMode) return;
    if (authCallbackError !== 'recovery' && session) {
      await get().forceLocalSignOut({ localOnly: true });
    }
    cleanAuthCallbackUrl(true);
    set({ isRecoveryMode: false, authCallbackError: null });
  },

  clearAuthCallbackError: () => {
    set({ authCallbackError: null });
  },
}));
