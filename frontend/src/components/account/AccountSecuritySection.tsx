import MaterialIcon from '../common/MaterialIcon';
import { memo, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../store/authStore';
import { toast } from '../../store/toastStore';
import { useTwoStepConfirm } from '../../hooks/useTwoStepConfirm';
import { supabase } from '../../lib/supabase';
import { checkPasswordStrength } from '../../utils/password';
import { PasswordStrengthMeter } from '../common/PasswordStrengthMeter';
import { GoogleIdentityRow } from './GoogleIdentityRow';
import {
  TurnstileWidget,
  type TurnstileWidgetHandle,
} from '../common/TurnstileWidget';
import { TURNSTILE_SITE_KEY } from '../../constants/turnstile';
import {
  fetchSessions,
  revokeSession,
  revokeAllSessions,
} from '../../api/account';
import styles from '../../pages/AccountPage.module.css';

interface AccountSecuritySectionProps {
  userId: string;
  userEmail: string;
  onUpdatePassword: (
    currentPw: string,
    newPw: string,
    captchaToken?: string,
    mfaCode?: string
  ) => Promise<void>;
  onSendResetEmail: (email: string, captchaToken?: string) => Promise<void>;
  onSignOut: (options?: { localOnly?: boolean }) => Promise<void>;
}

function EyeToggleIcon({ visible }: { visible: boolean }) {
  return visible ? (
    <MaterialIcon icon="VisibilityOffOutlined" size={18} />
  ) : (
    <MaterialIcon icon="VisibilityOutlined" size={18} />
  );
}

export const AccountSecuritySection = memo(function AccountSecuritySection({
  userId,
  userEmail,
  onUpdatePassword,
  onSendResetEmail,
  onSignOut,
}: AccountSecuritySectionProps) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language?.startsWith('en') ? 'en-US' : 'vi-VN';
  const queryClient = useQueryClient();

  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [savingPw, setSavingPw] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [currentPwError, setCurrentPwError] = useState('');
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [revokingScope, setRevokingScope] = useState<'others' | 'all' | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [resetCaptchaToken, setResetCaptchaToken] = useState<string | null>(null);
  const [resetCooldown, setResetCooldown] = useState(0);
  const [pwMfaCode, setPwMfaCode] = useState('');
  const turnstileRef = useRef<TurnstileWidgetHandle | null>(null);
  const resetTurnstileRef = useRef<TurnstileWidgetHandle | null>(null);
  const { confirmKey: confirmTarget, requestConfirm } = useTwoStepConfirm();

  // MFA / 2FA (TOTP) state — optional, off by default
  const [mfaFactorId, setMfaFactorId] = useState<string | null>(null);
  const [mfaLoading, setMfaLoading] = useState(true);
  const [mfaBusy, setMfaBusy] = useState(false);
  const [enrollData, setEnrollData] = useState<{
    factorId: string;
    qrCode: string;
    secret: string;
  } | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [disablePromptOpen, setDisablePromptOpen] = useState(false);
  const [disableCode, setDisableCode] = useState('');
  const createPassword = useAuthStore((state) => state.createPassword);
  const identitiesKey = ['account-identities', userId] as const;
  const {
    data: identities,
    isError: identitiesError,
    refetch: retryGoogleStatus,
  } = useQuery({
    queryKey: identitiesKey,
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase.auth.getUser();
      if (error) throw error;
      if (data.user?.id !== userId || !data.user.identities) {
        throw new Error('Unable to verify account identities');
      }
      return {
        googleLinked: data.user.identities.some((identity) => identity.provider === 'google'),
        hasEmailIdentity: data.user.identities.some((identity) => identity.provider === 'email'),
      };
    },
  });
  const hasEmailIdentity = identities?.hasEmailIdentity ?? true;
  const passwordModeKnown = !identitiesError && !!identities;
  const googleStatus = identitiesError
    ? 'error'
    : !identities ? 'loading' : identities.googleLinked ? 'linked' : 'unlinked';

  useEffect(() => {
    let active = true;
    const fetchMfa = async () => {
      try {
        const { data, error } = await supabase.auth.mfa.listFactors();
        if (error) throw error;
        const verifiedTotp = data?.all?.find(
          (f) => f.factor_type === 'totp' && f.status === 'verified'
        );
        if (active) setMfaFactorId(verifiedTotp?.id ?? null);
      } catch (err) {
        console.error('Failed to load MFA status:', err);
      } finally {
        if (active) setMfaLoading(false);
      }
    };
    void fetchMfa();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (resetCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResetCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resetCooldown]);

  const {
    data: sessions = [],
    isLoading: loadingSessions,
    isError: sessionsError,
  } = useQuery({
    queryKey: ['account-sessions'],
    queryFn: fetchSessions,
    staleTime: 15_000,
  });

  const resolveCaptchaToken = async (
    tokenValue: string | null,
    widgetRef: React.RefObject<TurnstileWidgetHandle | null>
  ): Promise<{ token: string | undefined; waited: boolean } | null> => {
    if (!TURNSTILE_SITE_KEY) return { token: undefined, waited: false };
    if (tokenValue) return { token: tokenValue, waited: false };

    toast.info('Đang xác minh bảo mật, vui lòng đợi — hệ thống sẽ tự động gửi ngay...');
    const token = await (widgetRef.current?.waitForToken(20000) ?? Promise.resolve(null));
    if (!token) {
      toast.error('Xác minh bảo mật chưa hoàn tất. Vui lòng thử lại.');
      return null;
    }
    return { token, waited: true };
  };

  const validateNewPassword = () => {
    if (!newPw) return t('account.toast_new_pw_empty');
    if (!checkPasswordStrength(newPw).isValid) return t('account.pw_strong_required');
    if (newPw !== confirmPw) return t('account.toast_confirm_mismatch');
    return null;
  };

  const handleCreatePassword = async () => {
    if (!identities || identitiesError || hasEmailIdentity || savingPw) return;
    const validationError = validateNewPassword();
    if (validationError) return toast.error(validationError);

    setSavingPw(true);
    try {
      await createPassword(newPw);
      await queryClient.cancelQueries({ queryKey: identitiesKey, exact: true });
      queryClient.setQueryData(identitiesKey, { ...identities, hasEmailIdentity: true });
      setNewPw('');
      setConfirmPw('');
      toast.success(t('account.toast_password_created'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('account.err_create_password'));
    } finally {
      setSavingPw(false);
    }
  };

  const handleChangePassword = async () => {
    if (!passwordModeKnown || !hasEmailIdentity || savingPw) return;
    setCurrentPwError('');
    if (!currentPw) return toast.error(t('account.toast_curr_pw_empty'));
    const validationError = validateNewPassword();
    if (validationError) return toast.error(validationError);
    if (newPw === currentPw) return toast.error(t('account.toast_new_pw_diff'));
    if (mfaFactorId && !/^\d{6}$/.test(pwMfaCode.trim())) {
      return toast.error(t('account.mfa_err_code_format'));
    }

    setSavingPw(true);
    try {
      const captcha = await resolveCaptchaToken(captchaToken, turnstileRef);
      if (!captcha) return;

      await onUpdatePassword(currentPw, newPw, captcha.token, mfaFactorId ? pwMfaCode.trim() : undefined);
      toast.success(t('account.toast_password_changed'));
      setCurrentPw('');
      setNewPw('');
      setConfirmPw('');
      setPwMfaCode('');
      setCurrentPwError('');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t('account.err_change_password');
      if (msg === 'MFA_REQUIRED') {
        toast.error(t('account.mfa_err_code_format'));
      } else if (
        msg.includes('hiện tại không chính xác') ||
        msg.toLowerCase().includes('invalid login credentials') ||
        msg.toLowerCase().includes('invalid credentials')
      ) {
        setCurrentPwError(t('account.err_current_password_incorrect'));
        toast.error(t('account.toast_current_pw_incorrect'));
      } else {
        toast.error(msg);
      }
    } finally {
      setSavingPw(false);
      turnstileRef.current?.reset();
    }
  };

  const handleSendResetEmail = async () => {
    if (!userEmail || sendingReset || resetCooldown > 0) return;
    setSendingReset(true);
    try {
      const captcha = await resolveCaptchaToken(resetCaptchaToken, resetTurnstileRef);
      if (!captcha) return;

      await onSendResetEmail(userEmail, captcha.token);
      setResetCooldown(60);
      toast.success(
        captcha.waited
          ? 'Hệ thống đã tự động gửi liên kết khôi phục mật khẩu!'
          : t('account.toast_reset_email_sent')
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : t('account.err_reset_email'));
    } finally {
      setSendingReset(false);
      resetTurnstileRef.current?.reset();
    }
  };

  const handleRevokeSingle = async (sessionId: string) => {
    if (!requestConfirm(sessionId)) return;
    setRevokingId(sessionId);
    try {
      const res = await revokeSession(sessionId);
      if (res.revoked_current) {
        toast.success(t('account.toast_session_revoked'));
        await onSignOut();
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ['account-sessions'] });
      toast.success(t('account.toast_session_revoked'));
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : t('account.err_revoke_session'));
    } finally {
      setRevokingId(null);
    }
  };

  const handleRevokeBulk = async (scope: 'others' | 'all') => {
    if (!requestConfirm(`bulk-${scope}`)) return;
    setRevokingScope(scope);
    try {
      await revokeAllSessions(scope);
      if (scope === 'others') {
        await supabase.auth.signOut({ scope: 'others' });
        await queryClient.invalidateQueries({ queryKey: ['account-sessions'] });
        toast.success(t('account.toast_sessions_others_revoked'));
      } else {
        await supabase.auth.signOut({ scope: 'global' });
        toast.success(t('account.toast_sessions_all_revoked'));
        await onSignOut({ localOnly: true });
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : t('account.err_revoke_session'));
    } finally {
      setRevokingScope(null);
    }
  };

  const formatLastActive = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString(locale, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const otherSessionsCount = sessions.filter((s) => !s.is_current).length;

  const handleStartEnableMfa = async () => {
    if (mfaBusy || mfaLoading) return;
    setMfaBusy(true);
    try {
      // Remove stale unverified TOTP factors so re-enrolling never collides
      const { data: existing } = await supabase.auth.mfa.listFactors();
      const unverifiedTotp = existing?.all?.filter(
        (f) => f.factor_type === 'totp' && f.status === 'unverified'
      ) ?? [];
      for (const factor of unverifiedTotp) {
        await supabase.auth.mfa.unenroll({ factorId: factor.id }).catch(() => undefined);
      }

      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'Authenticator App',
      });
      if (error || !data) throw error ?? new Error('Không thể khởi tạo mã QR 2FA');

      setEnrollData({
        factorId: data.id,
        qrCode: data.totp.qr_code,
        secret: data.totp.secret,
      });
      setMfaCode('');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : t('account.mfa_err_enroll'));
    } finally {
      setMfaBusy(false);
    }
  };

  const handleCancelEnableMfa = async () => {
    if (enrollData) {
      await supabase.auth.mfa.unenroll({ factorId: enrollData.factorId }).catch(() => undefined);
    }
    setEnrollData(null);
    setMfaCode('');
  };

  const handleVerifyEnableMfa = async () => {
    if (!enrollData) return;
    const code = mfaCode.trim();
    if (!/^\d{6}$/.test(code)) {
      toast.error(t('account.mfa_err_code_format'));
      return;
    }

    setMfaBusy(true);
    try {
      const { error } = await supabase.auth.mfa.challengeAndVerify({
        factorId: enrollData.factorId,
        code,
      });
      if (error) throw error;

      setMfaFactorId(enrollData.factorId);
      setEnrollData(null);
      setMfaCode('');
      toast.success(t('account.mfa_enabled_toast'));
    } catch {
      toast.error(t('account.mfa_err_verify'));
    } finally {
      setMfaBusy(false);
    }
  };

  const handleToggleMfa = async () => {
    if (mfaBusy || mfaLoading) return;

    if (!mfaFactorId) {
      if (enrollData) {
        await handleCancelEnableMfa();
      } else {
        await handleStartEnableMfa();
      }
      return;
    }

    setMfaBusy(true);
    try {
      const { data: aalData } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aalData?.currentLevel === 'aal2') {
        const { error } = await supabase.auth.mfa.unenroll({ factorId: mfaFactorId });
        if (error) throw error;
        setMfaFactorId(null);
        setDisablePromptOpen(false);
        setDisableCode('');
        toast.success(t('account.mfa_disabled_toast'));
      } else {
        // Session is AAL1 — ask user for one TOTP code to elevate to AAL2 before unenrolling
        setDisablePromptOpen(true);
        setDisableCode('');
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : t('account.mfa_err_disable'));
    } finally {
      setMfaBusy(false);
    }
  };

  const handleConfirmDisableMfa = async () => {
    if (!mfaFactorId) return;
    const code = disableCode.trim();
    if (!/^\d{6}$/.test(code)) {
      toast.error(t('account.mfa_err_code_format'));
      return;
    }

    setMfaBusy(true);
    try {
      const { error: verifyErr } = await supabase.auth.mfa.challengeAndVerify({
        factorId: mfaFactorId,
        code,
      });
      if (verifyErr) throw verifyErr;

      const { error: unenrollErr } = await supabase.auth.mfa.unenroll({ factorId: mfaFactorId });
      if (unenrollErr) throw unenrollErr;

      setMfaFactorId(null);
      setDisablePromptOpen(false);
      setDisableCode('');
      toast.success(t('account.mfa_disabled_toast'));
    } catch {
      toast.error(t('account.mfa_err_verify'));
    } finally {
      setMfaBusy(false);
    }
  };

  const handleCopySecret = async (secret: string) => {
    try {
      await navigator.clipboard.writeText(secret);
      toast.success(t('account.mfa_secret_copied'));
    } catch {
      toast.error(t('account.mfa_secret_copy_fail'));
    }
  };

  return (
    <div className={styles.profileStack}>
      <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <div className={`${styles.sectionIconBadge} ${styles.badgeSecurity}`}>
            <MaterialIcon icon="VerifiedUserOutlined" size={22} />
          </div>
          <div>
            <h2 className={styles.sectionTitle}>{t('account.security_title')}</h2>
            <p className={styles.sectionSub}>{t('account.security_subtitle')}</p>
          </div>
        </div>

        <div className={styles.securityCard}>
          <GoogleIdentityRow status={googleStatus} onRetry={() => void retryGoogleStatus()} />
          {passwordModeKnown && hasEmailIdentity && <div className={styles.fieldGroup}>
            <div className={styles.fieldLabelRow}>
              <label className={styles.fieldLabel} htmlFor="acc-current-pw">
                {t('account.current_password')}
              </label>
              {userEmail && (
                <button
                  type="button"
                  className={styles.forgotLinkBtn}
                  onClick={handleSendResetEmail}
                  disabled={sendingReset || resetCooldown > 0}
                >
                  {sendingReset
                    ? t('account.sending_reset_email')
                    : resetCooldown > 0
                      ? `${t('account.forgot_current_pw')} (${resetCooldown}s)`
                      : t('account.forgot_current_pw')}
                </button>
              )}
            </div>
            <div className={styles.pwWrapper}>
              <input
                id="acc-current-pw"
                type={showCurrentPw ? 'text' : 'password'}
                className={`${styles.fieldInput} ${currentPwError ? styles.fieldInputError : ''}`}
                value={currentPw}
                onChange={(e) => {
                  setCurrentPw(e.target.value);
                  if (currentPwError) setCurrentPwError('');
                }}
                placeholder={t('account.current_password_placeholder')}
              />
              <button
                type="button"
                className={styles.pwToggle}
                onClick={() => setShowCurrentPw((v) => !v)}
                aria-label={showCurrentPw ? t('account.hide_password') : t('account.show_password')}
                tabIndex={-1}
              >
                <EyeToggleIcon visible={showCurrentPw} />
              </button>
            </div>
            {currentPwError && <span className={styles.fieldError}>{currentPwError}</span>}
          </div>}

          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel} htmlFor="acc-new-pw">
              {t('account.new_password')}
            </label>
            <div className={styles.pwWrapper}>
              <input
                id="acc-new-pw"
                type={showNewPw ? 'text' : 'password'}
                className={styles.fieldInput}
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                placeholder={t('account.new_password_placeholder')}
              />
              <button
                type="button"
                className={styles.pwToggle}
                onClick={() => setShowNewPw((v) => !v)}
                aria-label={showNewPw ? t('account.hide_password') : t('account.show_password')}
                tabIndex={-1}
              >
                <EyeToggleIcon visible={showNewPw} />
              </button>
            </div>
            <PasswordStrengthMeter password={newPw} />
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel} htmlFor="acc-confirm-pw">
              {t('account.confirm_password')}
            </label>
            <div className={styles.pwWrapper}>
              <input
                id="acc-confirm-pw"
                type={showConfirmPw ? 'text' : 'password'}
                className={styles.fieldInput}
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
                placeholder={t('account.confirm_password_placeholder')}
              />
              <button
                type="button"
                className={styles.pwToggle}
                onClick={() => setShowConfirmPw((v) => !v)}
                aria-label={showConfirmPw ? t('account.hide_password') : t('account.show_password')}
                tabIndex={-1}
              >
                <EyeToggleIcon visible={showConfirmPw} />
              </button>
            </div>
          </div>

          {passwordModeKnown && hasEmailIdentity && mfaFactorId && (
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="acc-pw-mfa-code">
                {t('auth.mfa_code_label', 'Mã xác thực 6 số (OTP)')}
              </label>
              <input
                id="acc-pw-mfa-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                className={`${styles.fieldInput} ${styles.mfaOtpInput}`}
                placeholder="000000"
                value={pwMfaCode}
                onChange={(e) => setPwMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
            </div>
          )}
        </div>

        <div className={styles.fieldActions}>
          {passwordModeKnown && hasEmailIdentity && (
            <>
              <TurnstileWidget ref={turnstileRef} onToken={setCaptchaToken} />
              <TurnstileWidget ref={resetTurnstileRef} onToken={setResetCaptchaToken} />
            </>
          )}
          <button
            type="button"
            className={styles.btnPrimary}
            onClick={hasEmailIdentity ? handleChangePassword : handleCreatePassword}
            disabled={savingPw || !passwordModeKnown}
          >
            {savingPw ? (
              <>
                <div className={styles.spinner} />
                <span>{t(hasEmailIdentity ? 'account.changing_password' : 'account.creating_password')}</span>
              </>
            ) : (
              <>
                <MaterialIcon icon="LockOutlined" size={17} />
                <span>{t(hasEmailIdentity ? 'account.change_password' : 'account.create_password')}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Two-Factor Authentication (2FA / TOTP) */}
      <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <div className={`${styles.sectionIconBadge} ${styles.badgeSecurity}`}>
            <MaterialIcon icon="PhonelinkLock" size={20} />
          </div>
          <div style={{ flex: 1 }}>
            <div className={styles.sessionTitleRow}>
              <h2 className={styles.sectionTitle}>{t('account.mfa_title')}</h2>
              {!mfaLoading && (
                <span className={mfaFactorId ? styles.sessionCurrentBadge : styles.mfaStatusOffBadge}>
                  {mfaFactorId ? t('account.mfa_status_on') : t('account.mfa_status_off')}
                </span>
              )}
            </div>
            <p className={styles.sectionSub}>{t('account.mfa_subtitle')}</p>
          </div>

          <label className={styles.toggle} aria-label={t('account.mfa_toggle_aria')}>
            <input
              type="checkbox"
              checked={Boolean(mfaFactorId || enrollData)}
              disabled={mfaLoading || mfaBusy}
              onChange={() => void handleToggleMfa()}
            />
            <span className={styles.toggleSlider} />
          </label>
        </div>

        <div className={styles.mfaDescriptionBox}>
          {mfaFactorId ? t('account.mfa_desc_on') : t('account.mfa_desc_off')}
        </div>

        {enrollData && (
          <div className={styles.mfaSetupCard}>
            <div className={styles.mfaQrRow}>
              <div className={styles.mfaQrBox}>
                <img src={enrollData.qrCode} alt="2FA QR Code" />
              </div>
              <div className={styles.mfaSetupInfo}>
                <strong style={{ fontSize: 'var(--text-sm)' }}>{t('account.mfa_step1_title')}</strong>
                <p className={styles.fieldHint}>{t('account.mfa_step1_desc')}</p>
                <div className={styles.mfaSecretRow}>
                  <code className={styles.mfaSecretCode}>{enrollData.secret}</code>
                  <button
                    type="button"
                    className={styles.btnCancel}
                    style={{ padding: '4px 10px', fontSize: '12px' }}
                    onClick={() => void handleCopySecret(enrollData.secret)}
                  >
                    {t('account.mfa_copy_secret')}
                  </button>
                </div>
              </div>
            </div>

            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="mfa-verify-code">
                {t('account.mfa_step2_label')}
              </label>
              <div className={styles.mfaOtpRow}>
                <input
                  id="mfa-verify-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  className={`${styles.fieldInput} ${styles.mfaOtpInput}`}
                  placeholder="000000"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                />
                <button
                  type="button"
                  className={styles.btnPrimary}
                  disabled={mfaBusy || mfaCode.length !== 6}
                  onClick={() => void handleVerifyEnableMfa()}
                >
                  {mfaBusy ? t('account.updating') : t('account.mfa_verify_enable_btn')}
                </button>
                <button
                  type="button"
                  className={styles.btnCancel}
                  disabled={mfaBusy}
                  onClick={() => void handleCancelEnableMfa()}
                >
                  {t('common.cancel', 'Hủy')}
                </button>
              </div>
            </div>
          </div>
        )}

        {disablePromptOpen && mfaFactorId && (
          <div className={styles.mfaSetupCard}>
            <div className={styles.fieldGroup}>
              <label className={styles.fieldLabel} htmlFor="mfa-disable-code">
                {t('account.mfa_disable_prompt')}
              </label>
              <div className={styles.mfaOtpRow}>
                <input
                  id="mfa-disable-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  className={`${styles.fieldInput} ${styles.mfaOtpInput}`}
                  placeholder="000000"
                  value={disableCode}
                  onChange={(e) => setDisableCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                />
                <button
                  type="button"
                  className={styles.avatarRemoveBtn}
                  disabled={mfaBusy || disableCode.length !== 6}
                  onClick={() => void handleConfirmDisableMfa()}
                >
                  {mfaBusy ? t('account.updating') : t('account.mfa_confirm_disable_btn')}
                </button>
                <button
                  type="button"
                  className={styles.btnCancel}
                  disabled={mfaBusy}
                  onClick={() => {
                    setDisablePromptOpen(false);
                    setDisableCode('');
                  }}
                >
                  {t('common.cancel', 'Hủy')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <div className={`${styles.sectionIconBadge} ${styles.badgeSecurity}`}>
            <MaterialIcon icon="DesktopWindows" size={20} />
          </div>
          <div>
            <h2 className={styles.sectionTitle}>{t('account.sessions_title')}</h2>
            <p className={styles.sectionSub}>{t('account.sessions_subtitle')}</p>
          </div>
          <div className={styles.sessionsHeaderActions}>
            {otherSessionsCount > 0 && (
              <button
                type="button"
                className={`${styles.btnCancel} ${confirmTarget === 'bulk-others' ? styles.btnCancelConfirm : ''}`}
                onClick={() => handleRevokeBulk('others')}
                disabled={revokingScope !== null}
                style={{ padding: '7px 12px', fontSize: 'var(--text-xs)' }}
              >
                {confirmTarget === 'bulk-others'
                  ? t('account.cancel_confirm')
                  : t('account.sessions_logout_others')}
              </button>
            )}
            {sessions.length > 0 && (
              <button
                type="button"
                className={`${styles.avatarRemoveBtn} ${confirmTarget === 'bulk-all' ? styles.avatarRemoveBtnConfirm : ''}`}
                onClick={() => handleRevokeBulk('all')}
                disabled={revokingScope !== null}
              >
                {confirmTarget === 'bulk-all'
                  ? t('account.cancel_confirm')
                  : t('account.sessions_logout_all')}
              </button>
            )}
          </div>
        </div>

        <div className={styles.sessionList}>
          {loadingSessions ? (
            <p className={styles.sessionEmpty}>{t('account.sessions_loading')}</p>
          ) : sessionsError ? (
            <div className={styles.sessionEmpty} role="alert">
              <p>{t('account.err_sessions_load')}</p>
              <button
                type="button"
                className={styles.manageFilesBtn}
                onClick={() => queryClient.invalidateQueries({ queryKey: ['account-sessions'] })}
              >
                {t('account.retry_load')}
              </button>
            </div>
          ) : sessions.length === 0 ? (
            <p className={styles.sessionEmpty}>{t('account.sessions_empty')}</p>
          ) : (
            sessions.map((s) => (
              <div key={s.id} className={styles.sessionRow}>
                <div className={styles.sessionIconWrap}>
                  {s.device_type === 'mobile' ? (
                    <MaterialIcon icon="Smartphone" size={18} />
                  ) : (
                    <MaterialIcon icon="DesktopWindows" size={18} />
                  )}
                </div>
                <div className={styles.sessionInfo}>
                  <div className={styles.sessionTitleRow}>
                    <span className={styles.sessionName}>{s.device_name}</span>
                    {s.is_current && (
                      <span className={styles.sessionCurrentBadge}>
                        {t('account.sessions_current_badge')}
                      </span>
                    )}
                  </div>
                  <span className={styles.sessionMeta}>
                    {t('account.sessions_last_active')}: {formatLastActive(s.last_active_at)}
                    {s.ip_address ? ` · ${s.ip_address}` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  className={`${styles.avatarRemoveBtn} ${confirmTarget === s.id ? styles.avatarRemoveBtnConfirm : ''}`}
                  onClick={() => handleRevokeSingle(s.id)}
                  disabled={revokingId === s.id || revokingScope !== null}
                >
                  {confirmTarget === s.id
                    ? t('account.cancel_confirm')
                    : t('account.sessions_logout_device')}
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
});
