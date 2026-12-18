import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Session } from '@supabase/supabase-js';
import { useAuthStore } from '../store/authStore';

const auth = vi.hoisted(() => ({
  initialize: vi.fn(),
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
  mfa: { getAuthenticatorAssuranceLevel: vi.fn() },
}));

vi.mock('../lib/supabase', () => ({ supabase: { auth } }));
vi.mock('../api/account', () => ({ revokeAllSessions: vi.fn() }));
vi.mock('../api/client', () => ({ apiFetch: vi.fn(), API_BASE: '' }));

const session = { user: { id: 'account-id' }, access_token: 'test-token' } as Session;
let cleanUp: (() => void) | undefined;

function setCallbackUrl(path: string) {
  const origin = 'https://task-manager.example';
  vi.stubGlobal('window', {
    location: { href: origin + path },
    history: { state: null, replaceState: vi.fn() },
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  auth.initialize.mockResolvedValue({ error: null });
  auth.getSession.mockResolvedValue({ data: { session }, error: null });
  auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
  auth.updateUser.mockResolvedValue({ error: null });
  auth.signOut.mockResolvedValue({ error: null });
  auth.mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({
    data: { currentLevel: 'aal1', nextLevel: 'aal1' },
    error: null,
  });
  useAuthStore.setState(useAuthStore.getInitialState());
});

afterEach(() => {
  cleanUp?.();
  cleanUp = undefined;
  vi.unstubAllGlobals();
});

describe('account password flows', () => {
  it('creates a password with the current session and blocks creating it if MFA is pending', async () => {
    await useAuthStore.getState().createPassword('New-password-1');
    expect(auth.updateUser).toHaveBeenCalledWith({ password: 'New-password-1' });

    auth.updateUser.mockClear();
    auth.mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: { currentLevel: 'aal1', nextLevel: 'aal2' },
      error: null,
    });
    await expect(useAuthStore.getState().createPassword('New-password-2')).rejects.toThrow('MFA_REQUIRED');
    expect(useAuthStore.getState().needsMfaVerification).toBe(true);
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it('blocks a failed recovery callback even when an older session exists', async () => {
    setCallbackUrl('/auth?mode=reset-password&code=unexchanged');
    cleanUp = await useAuthStore.getState().initialize();

    expect(useAuthStore.getState().authCallbackError).toBe('recovery');
    await expect(useAuthStore.getState().updatePasswordAfterRecovery('New-password-1'))
      .rejects.toThrow('Invalid recovery session');
    expect(auth.updateUser).not.toHaveBeenCalled();

    await useAuthStore.getState().leavePasswordRecovery();
    expect(useAuthStore.getState().isRecoveryMode).toBe(false);
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it('leaves recovery and signs out after saving the new password', async () => {
    setCallbackUrl('/auth?mode=reset-password');
    cleanUp = await useAuthStore.getState().initialize();

    await useAuthStore.getState().updatePasswordAfterRecovery('New-password-1');

    expect(auth.updateUser).toHaveBeenCalledWith({ password: 'New-password-1' });
    expect(auth.signOut).toHaveBeenCalled();
    expect(useAuthStore.getState().isRecoveryMode).toBe(false);
    expect(useAuthStore.getState().session).toBeNull();
  });
});
