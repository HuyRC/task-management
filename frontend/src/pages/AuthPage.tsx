import MaterialIcon from '../components/common/MaterialIcon';
import { useState, useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../store/authStore';
import { supabase } from '../lib/supabase';
import { toast } from '../store/toastStore';
import LanguageSwitcher from '../components/common/LanguageSwitcher';
import { BrandLogo } from '../components/common/Icons';
import { PasswordStrengthMeter } from '../components/common/PasswordStrengthMeter';
import {
  TurnstileWidget,
  type TurnstileWidgetHandle,
} from '../components/common/TurnstileWidget';
import { TURNSTILE_SITE_KEY } from '../constants/turnstile';
import { checkPasswordStrength } from '../utils/password';
import styles from './AuthPage.module.css';

type AuthMode = 'login' | 'register' | 'forgot' | 'reset-password';

/* Validation Schemas */
const authSchema = z.object({
  email: z.string().email('Email không hợp lệ'),
  password: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự'),
  displayName: z.string().trim().optional(),
}).superRefine((data, ctx) => {
  if (data.displayName !== undefined && data.displayName.length > 0 && data.displayName.length < 2) {
    ctx.addIssue({
      code: z.ZodIssueCode.too_small,
      minimum: 2,
      type: 'string',
      inclusive: true,
      message: 'Tên hiển thị tối thiểu 2 ký tự',
      path: ['displayName'],
    });
  }
});
type AuthFormData = z.infer<typeof authSchema>;

const forgotSchema = z.object({
  email: z.string().email('Email không hợp lệ'),
});
type ForgotFormData = z.infer<typeof forgotSchema>;

const STRONG_PW_ERR = 'Mật khẩu phải từ 8 ký tự, gồm chữ thường, chữ hoa, số và ký tự đặc biệt';

const resetPasswordSchema = z.object({
  newPassword: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự').refine(
    (pw) => checkPasswordStrength(pw).isValid,
    { message: STRONG_PW_ERR }
  ),
  confirmPassword: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự'),
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: 'Mật khẩu xác nhận không khớp',
  path: ['confirmPassword'],
});
type ResetPasswordFormData = z.infer<typeof resetPasswordSchema>;

/* Icons */
function EyeIcon() {
  return (
    <MaterialIcon icon="VisibilityOutlined" size={18} />
  );
}

function EyeOffIcon() {
  return (
    <MaterialIcon icon="VisibilityOffOutlined" size={18} />
  );
}

export default function AuthPage() {
  const { t } = useTranslation();
  const [selectedMode, setSelectedMode] = useState<Exclude<AuthMode, 'reset-password'>>('login');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);

  // Password visibility states
  const [showPassword, setShowPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Turnstile CAPTCHA & forgot-password cooldown states
  const FORGOT_COOLDOWN_KEY = 'auth_forgot_cooldown_until';
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [forgotCooldown, setForgotCooldown] = useState<number>(() => {
    if (typeof window === 'undefined') return 0;
    const until = Number(window.sessionStorage.getItem(FORGOT_COOLDOWN_KEY) ?? 0);
    const remaining = Math.ceil((until - Date.now()) / 1000);
    return remaining > 0 ? remaining : 0;
  });
  const turnstileRef = useRef<TurnstileWidgetHandle | null>(null);

  // MFA (TOTP) challenge state on login / recovery
  const [mfaLoginCode, setMfaLoginCode] = useState('');
  const [isMfaSubmitting, setIsMfaSubmitting] = useState(false);

  useEffect(() => {
    if (forgotCooldown <= 0) {
      window.sessionStorage.removeItem(FORGOT_COOLDOWN_KEY);
      return;
    }
    const timer = window.setInterval(() => {
      setForgotCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [forgotCooldown]);

  const {
    signIn,
    signUp,
    signOut,
    resetPasswordForEmail,
    updatePasswordAfterRecovery,
    isRecoveryMode,
    authCallbackError,
    leavePasswordRecovery,
    clearAuthCallbackError,
    needsMfaVerification,
    refreshAalStatus,
  } = useAuthStore();
  const mode: AuthMode = isRecoveryMode ? 'reset-password' : selectedMode;
  const callbackMessage = authCallbackError === 'recovery'
    ? t('auth.recovery_callback_error')
    : authCallbackError === 'sign-in' ? t('auth.sign_in_callback_error') : null;

  /* Form 1: Login / Register */
  const {
    register: registerAuth,
    handleSubmit: handleAuthSubmit,
    formState: { errors: authErrors, isSubmitting: isAuthSubmitting },
    reset: resetAuthForm,
    getValues: getAuthValues,
    watch: watchAuth,
  } = useForm<AuthFormData>({ resolver: zodResolver(authSchema) });

  /* Form 2: Forgot Password */
  const {
    register: registerForgot,
    handleSubmit: handleForgotSubmit,
    formState: { errors: forgotErrors, isSubmitting: isForgotSubmitting },
    setValue: setForgotValue,
    reset: resetForgotForm,
  } = useForm<ForgotFormData>({ resolver: zodResolver(forgotSchema) });

  /* Form 3: Reset Password (after email link clicked) */
  const {
    register: registerReset,
    handleSubmit: handleResetSubmit,
    formState: { errors: resetErrors, isSubmitting: isResetSubmitting },
    reset: resetResetForm,
    watch: watchReset,
  } = useForm<ResetPasswordFormData>({ resolver: zodResolver(resetPasswordSchema) });

  /** Resolves the Turnstile token, waiting briefly and notifying the user if still verifying. */
  const resolveCaptchaToken = async (): Promise<{ token: string | undefined; waited: boolean } | null> => {
    if (!TURNSTILE_SITE_KEY) return { token: undefined, waited: false };
    if (captchaToken) return { token: captchaToken, waited: false };

    toast.info('Đang xác minh bảo mật, vui lòng đợi — hệ thống sẽ tự động gửi ngay...');
    const token = await (turnstileRef.current?.waitForToken(20000) ?? Promise.resolve(null));
    if (!token) {
      setError('Xác minh bảo mật chưa hoàn tất. Vui lòng thử lại.');
      return null;
    }
    return { token, waited: true };
  };

  const onGoogleSignIn = async () => {
    clearAuthCallbackError();
    setError(null);
    setSuccess(null);
    setIsGoogleSubmitting(true);

    try {
      const { error: googleError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/auth` },
      });
      if (googleError) throw googleError;
    } catch {
      setError(t('auth.google_error'));
    } finally {
      setIsGoogleSubmitting(false);
    }
  };

  /* Handle Login / Register Submit */
  const onAuthSubmit = async (data: AuthFormData) => {
    setError(null);
    setSuccess(null);

    const captcha = await resolveCaptchaToken();
    if (!captcha) return;

    const neutralRegisterSuccess =
      'Nếu email hợp lệ, vui lòng kiểm tra hộp thư để xác nhận tài khoản';

    try {
      if (mode === 'login') {
        await signIn(data.email, data.password, captcha.token);
        if (captcha.waited) {
          toast.success('Đăng nhập thành công!');
        }
      } else {
        if (!checkPasswordStrength(data.password).isValid) {
          setError(STRONG_PW_ERR);
          return;
        }
        await signUp(data.email, data.password, data.displayName, captcha.token);
        resetAuthForm();
        setSuccess(neutralRegisterSuccess);
        if (captcha.waited) {
          toast.success('Đăng ký thành công!');
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      const msgLower = msg.toLowerCase();
      if (msgLower.includes('captcha')) {
        setError('Xác minh bảo mật thất bại hoặc đã hết hạn. Vui lòng thử lại.');
      } else if (msgLower.includes('too many requests') || msgLower.includes('rate limit')) {
        setError('Quá nhiều lần thử. Vui lòng thử lại sau ít phút.');
      } else if (
        mode === 'login' &&
        (msgLower.includes('invalid login credentials') ||
          msgLower.includes('invalid email or password') ||
          msgLower.includes('email not confirmed'))
      ) {
        // Unified error message to prevent user enumeration
        setError('Email hoặc mật khẩu không chính xác');
      } else if (mode === 'register' && msgLower.includes('user already registered')) {
        // Neutral response to prevent user enumeration
        resetAuthForm();
        setSuccess(neutralRegisterSuccess);
        if (captcha.waited) {
          toast.success('Đăng ký thành công!');
        }
      } else {
        setError(msg || 'Đã xảy ra lỗi. Vui lòng thử lại.');
      }
    } finally {
      turnstileRef.current?.reset();
    }
  };

  /* Handle 2FA (TOTP) Challenge Submit */
  const onMfaVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const code = mfaLoginCode.trim();
    if (!/^\d{6}$/.test(code)) {
      setError(t('auth.mfa_code_invalid', 'Vui lòng nhập đủ 6 chữ số từ ứng dụng Authenticator.'));
      return;
    }

    setIsMfaSubmitting(true);
    try {
      const { data: factorsData, error: listErr } = await supabase.auth.mfa.listFactors();
      if (listErr) throw listErr;
      const totpFactor = factorsData?.totp?.find((f) => f.status === 'verified')
        ?? factorsData?.all?.find((f) => f.factor_type === 'totp' && f.status === 'verified');
      if (!totpFactor) {
        throw new Error('Không tìm thấy phương thức TOTP đã kích hoạt.');
      }

      const { error: verifyErr } = await supabase.auth.mfa.challengeAndVerify({
        factorId: totpFactor.id,
        code,
      });
      if (verifyErr) throw verifyErr;

      setMfaLoginCode('');
      await refreshAalStatus();
    } catch {
      setError(t('auth.mfa_verify_failed', 'Mã OTP không chính xác hoặc đã hết hạn. Vui lòng thử lại.'));
    } finally {
      setIsMfaSubmitting(false);
    }
  };

  /* Handle Forgot Password Submit */
  const onForgotSubmit = async (data: ForgotFormData) => {
    setError(null);
    setSuccess(null);

    if (forgotCooldown > 0) return;
    const captcha = await resolveCaptchaToken();
    if (!captcha) return;

    const resetSuccessMsg = t(
      'auth.reset_sent_success',
      'Nếu email tồn tại trong hệ thống, liên kết khôi phục mật khẩu đã được gửi. Vui lòng kiểm tra hộp thư đến (hoặc thư rác/spam).'
    );

    try {
      await resetPasswordForEmail(data.email, captcha.token);
      window.sessionStorage.setItem(FORGOT_COOLDOWN_KEY, String(Date.now() + 60_000));
      setForgotCooldown(60);
      setSuccess(resetSuccessMsg);
      if (captcha.waited) {
        toast.success('Hệ thống đã tự động gửi liên kết khôi phục mật khẩu!');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      const msgLower = msg.toLowerCase();
      if (msgLower.includes('captcha')) {
        setError('Xác minh bảo mật thất bại hoặc đã hết hạn. Vui lòng thử lại.');
      } else if (msgLower.includes('too many requests') || msgLower.includes('rate limit')) {
        setError('Quá nhiều yêu cầu gửi liên kết. Vui lòng thử lại sau ít phút.');
      } else if (msgLower.includes('invalid') && msgLower.includes('email')) {
        setError('Email không hợp lệ.');
      } else if (msgLower.includes('failed to fetch') || msgLower.includes('network')) {
        setError('Lỗi kết nối mạng. Vui lòng kiểm tra internet và thử lại.');
      } else {
        setError('Không thể gửi email khôi phục. Vui lòng thử lại.');
      }
    } finally {
      turnstileRef.current?.reset();
    }
  };

  /* Handle Reset Password (set new password) Submit */
  const onResetSubmit = async (data: ResetPasswordFormData) => {
    if (authCallbackError === 'recovery') return;
    setError(null);
    setSuccess(null);
    try {
      await updatePasswordAfterRecovery(data.newPassword);

      resetResetForm();
      setSelectedMode('login');
      setSuccess(
        t(
          'auth.password_updated_relogin',
          'Đặt lại mật khẩu thành công! Vui lòng đăng nhập lại bằng mật khẩu mới.'
        )
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      const msgLower = msg.toLowerCase();
      if (msgLower.includes('different from the old password')) {
        setError('Mật khẩu mới phải khác mật khẩu cũ.');
      } else if (msgLower.includes('at least') && msgLower.includes('character')) {
        setError('Mật khẩu quá ngắn. Vui lòng nhập tối thiểu 8 ký tự.');
      } else if (msgLower.includes('weak') || msgLower.includes('easy to guess') || msgLower.includes('pwned')) {
        setError('Mật khẩu quá yếu hoặc dễ đoán. Vui lòng chọn mật khẩu mạnh hơn.');
      } else if (msgLower.includes('too many requests') || msgLower.includes('rate limit')) {
        setError('Quá nhiều lần thử. Vui lòng thử lại sau ít phút.');
      } else if (msgLower.includes('failed to fetch') || msgLower.includes('network')) {
        setError('Lỗi kết nối mạng. Vui lòng kiểm tra internet và thử lại.');
      } else if (
        msgLower.includes('token') ||
        msgLower.includes('session') ||
        msgLower.includes('unauthorized') ||
        msgLower.includes('expired')
      ) {
        setError(
          t(
            'auth.recovery_expired',
            'Phiên khôi phục đã hết hạn hoặc không hợp lệ. Vui lòng gửi lại yêu cầu.'
          )
        );
      } else {
        setError('Không thể cập nhật mật khẩu. Vui lòng thử lại.');
      }
    }
  };

  /* Mode switch helpers */
  const switchToMode = async (newMode: Exclude<AuthMode, 'reset-password'>) => {
    if (isRecoveryMode) await leavePasswordRecovery();
    clearAuthCallbackError();
    setError(null);
    setSuccess(null);

    // If switching to forgot password, pre-populate email if user typed one in login
    if (newMode === 'forgot') {
      const currentEmail = getAuthValues('email');
      resetAuthForm();
      resetResetForm();
      if (currentEmail) {
        setForgotValue('email', currentEmail);
      }
    } else {
      resetForgotForm();
      resetResetForm();
    }

    setSelectedMode(newMode);
    setShowPassword(false);
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    turnstileRef.current?.reset();
  };

  return (
    <div className={styles.authPage}>
      <div className={styles.authLangCorner}>
        <LanguageSwitcher />
      </div>

      <div className={styles.authCard}>
        {/* Brand / Logo Header */}
        <div className={styles.authBrand}>
          <div className={styles.authLogo}>
            <BrandLogo size={44} />
          </div>
          <h1 className={styles.authTitle}>Task Manager</h1>
          <p className={styles.authSubtitle}>
            {needsMfaVerification && (t('auth.mfa_subtitle', 'Xác thực 2 bước (2FA)'))}
            {!needsMfaVerification && mode === 'login' && (t('auth.login_subtitle', 'Đăng nhập để tiếp tục'))}
            {!needsMfaVerification && mode === 'register' && (t('auth.register_subtitle', 'Tạo tài khoản mới'))}
            {!needsMfaVerification && mode === 'forgot' && (t('auth.forgot_subtitle', 'Nhập email của bạn để nhận liên kết đặt lại mật khẩu'))}
            {!needsMfaVerification && mode === 'reset-password' && (t('auth.reset_subtitle', 'Vui lòng nhập mật khẩu mới cho tài khoản của bạn'))}
          </p>
        </div>

        {/* MFA / 2FA (TOTP) Challenge Step (Login & Password Recovery) */}
        {needsMfaVerification ? (
          <form onSubmit={onMfaVerifySubmit} className={styles.authForm}>
            <div className={styles.infoBanner}>
              <MaterialIcon icon="LockOutlined" size={16} /> {t('auth.mfa_info', 'Tài khoản này đã bật xác thực 2 bước. Vui lòng mở ứng dụng Authenticator (Google Authenticator, Authy...) và nhập mã 6 số hiện tại.')}
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="mfa-login-code">
                {t('auth.mfa_code_label', 'Mã xác thực 6 số (OTP)')} <span className={styles.required}>*</span>
              </label>
              <input
                id="mfa-login-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                autoFocus
                className="form-input"
                style={{ textAlign: 'center', letterSpacing: '0.3em', fontWeight: 700, fontFamily: 'monospace', fontSize: '18px' }}
                placeholder="000000"
                value={mfaLoginCode}
                onChange={(e) => setMfaLoginCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
            </div>

            {error && (
              <div className={`${styles.authAlert} ${styles.authAlertError}`}>{error}</div>
            )}

            <button
              type="submit"
              id="auth-mfa-btn"
              className="btn btn-primary btn-lg w-full"
              disabled={isMfaSubmitting || mfaLoginCode.length !== 6}
            >
              {isMfaSubmitting ? (
                <><div className="spinner" /> {t('auth.verifying', 'Đang xác minh...')}</>
              ) : (
                t('auth.mfa_verify_btn', 'Xác nhận & Đăng nhập')
              )}
            </button>

            <button
              type="button"
              className={styles.backBtn}
              onClick={async () => {
                setError(null);
                setMfaLoginCode('');
                await signOut();
              }}
            >
              <MaterialIcon icon="ArrowBack" size={16} /> {t('auth.mfa_signout_back', 'Đăng xuất / Dùng tài khoản khác')}
            </button>
          </form>
        ) : (
        <>
        {/* Mode tabs for Login / Register */}
        {(mode === 'login' || mode === 'register') && (
          <div className={styles.authTabs}>
            <button
              type="button"
              className={`${styles.authTab} ${mode === 'login' ? styles.active : ''}`}
              onClick={() => mode !== 'login' && switchToMode('login')}
            >
              {t('auth.login', 'Đăng nhập')}
            </button>
            <button
              type="button"
              className={`${styles.authTab} ${mode === 'register' ? styles.active : ''}`}
              onClick={() => mode !== 'register' && switchToMode('register')}
            >
              {t('auth.register', 'Đăng ký')}
            </button>
          </div>
        )}

        {/* Mode 1 & 2: Login or Register */}
        {(mode === 'login' || mode === 'register') && (
          <>
          <button
            type="button"
            className={`btn btn-lg ${styles.googleButton}`}
            onClick={onGoogleSignIn}
            disabled={isGoogleSubmitting || isAuthSubmitting}
            aria-busy={isGoogleSubmitting}
          >
            <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true" focusable="false">
              <path fill="#4285F4" d="M43.61 24.46c0-1.36-.12-2.66-.34-3.91H24v7.4h11c-.47 2.42-1.85 4.47-3.92 5.84v4.86h6.29c3.68-3.39 6.24-8.39 6.24-14.19z" />
              <path fill="#34A853" d="M24 44c5.51 0 10.13-1.83 13.51-4.97l-6.29-4.86c-1.74 1.17-3.97 1.86-7.22 1.86-5.33 0-9.86-3.6-11.48-8.44H6.03v5.02A20 20 0 0 0 24 44z" />
              <path fill="#FBBC05" d="M12.52 27.59a12 12 0 0 1 0-7.18v-5.02H6.03a20 20 0 0 0 0 17.22l6.49-5.02z" />
              <path fill="#EA4335" d="M24 11.97c2.99 0 5.68 1.03 7.79 3.05l5.85-5.85C34.12 5.89 29.51 4 24 4A20 20 0 0 0 6.03 15.39l6.49 5.02C14.14 15.57 18.67 11.97 24 11.97z" />
            </svg>
            {t(isGoogleSubmitting ? 'auth.google_redirecting' : 'auth.continue_with_google')}
          </button>
          <div className={styles.authDivider}>
            {t(mode === 'login' ? 'auth.or_login_with_email' : 'auth.or_register_with_email')}
          </div>
          <form onSubmit={handleAuthSubmit(onAuthSubmit)} className={styles.authForm}>
            {mode === 'register' && (
              <div className="form-group">
                <label className="form-label" htmlFor="displayName">
                  {t('auth.display_name', 'Tên hiển thị')}
                </label>
                <input
                  id="displayName"
                  type="text"
                  className="form-input"
                  placeholder="Nguyễn Văn A"
                  autoComplete="name"
                  {...registerAuth('displayName')}
                />
                {authErrors.displayName && (
                  <p className="form-error">{authErrors.displayName.message}</p>
                )}
              </div>
            )}

            <div className="form-group">
              <label className="form-label" htmlFor="email">
                {t('auth.email', 'Email')} <span className={styles.required}>*</span>
              </label>
              <input
                id="email"
                type="email"
                className="form-input"
                placeholder="you@example.com"
                autoComplete="email"
                {...registerAuth('email')}
              />
              {authErrors.email && (
                <p className="form-error">{authErrors.email.message}</p>
              )}
            </div>

            <div className="form-group">
              <div className={styles.passwordLabelRow}>
                <label className="form-label" htmlFor="password" style={{ marginBottom: 0 }}>
                  {t('auth.password', 'Mật khẩu')} <span className={styles.required}>*</span>
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    className={styles.forgotBtn}
                    onClick={() => switchToMode('forgot')}
                  >
                    {t('auth.forgot_password', 'Quên mật khẩu?')}
                  </button>
                )}
              </div>
              <div className={styles.inputWrapper}>
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  className={`form-input ${styles.inputWithToggle}`}
                  placeholder="••••••••"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  {...registerAuth('password')}
                />
                <button
                  type="button"
                  className={styles.togglePasswordBtn}
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                </button>
              </div>
              {authErrors.password && (
                <p className="form-error">{authErrors.password.message}</p>
              )}
              {mode === 'register' && (
                <PasswordStrengthMeter password={watchAuth('password') ?? ''} />
              )}
            </div>

            {(error || callbackMessage) && (
              <div className={`${styles.authAlert} ${styles.authAlertError}`}>{callbackMessage ?? error}</div>
            )}
            {success && (
              <div className={`${styles.authAlert} ${styles.authAlertSuccess}`}>{success}</div>
            )}

            <TurnstileWidget
              ref={turnstileRef}
              onToken={setCaptchaToken}
              onError={() => setError('Không thể tải xác minh bảo mật. Vui lòng tải lại trang.')}
            />

            <button
              type="submit"
              id="auth-submit-btn"
              className="btn btn-primary btn-lg w-full"
              disabled={isAuthSubmitting || isGoogleSubmitting}
            >
              {isAuthSubmitting ? (
                <><div className="spinner" /> Đang xử lý...</>
              ) : mode === 'login' ? (
                t('auth.login', 'Đăng nhập')
              ) : (
                t('auth.register', 'Tạo tài khoản')
              )}
            </button>
          </form>
          </>
        )}

        {/* Mode 3: Forgot Password (Send reset link via email) */}
        {mode === 'forgot' && (
          <form onSubmit={handleForgotSubmit(onForgotSubmit)} className={styles.authForm}>
            <div className={styles.infoBanner}>
              <MaterialIcon icon="AutoAwesome" size={16} /> {t('auth.forgot_info')}
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="forgot-email">
                {t('auth.email', 'Email')} <span className={styles.required}>*</span>
              </label>
              <input
                id="forgot-email"
                type="email"
                className="form-input"
                placeholder="you@example.com"
                autoComplete="email"
                autoFocus
                {...registerForgot('email')}
              />
              {forgotErrors.email && (
                <p className="form-error">{forgotErrors.email.message}</p>
              )}
            </div>

            {error && (
              <div className={`${styles.authAlert} ${styles.authAlertError}`}>{error}</div>
            )}
            {success && (
              <div className={`${styles.authAlert} ${styles.authAlertSuccess}`}>{success}</div>
            )}

            <TurnstileWidget
              ref={turnstileRef}
              onToken={setCaptchaToken}
              onError={() => setError('Không thể tải xác minh bảo mật. Vui lòng tải lại trang.')}
            />

            <button
              type="submit"
              id="auth-forgot-btn"
              className="btn btn-primary btn-lg w-full"
              disabled={isForgotSubmitting || forgotCooldown > 0}
            >
              {isForgotSubmitting ? (
                <><div className="spinner" /> {t('auth.sending_email', 'Đang gửi email...')}</>
              ) : forgotCooldown > 0 ? (
                `Gửi lại sau ${forgotCooldown}s`
              ) : (
                t('auth.send_reset_link', 'Gửi liên kết khôi phục')
              )}
            </button>

            <button
              type="button"
              className={styles.backBtn}
              onClick={() => switchToMode('login')}
            >
              <MaterialIcon icon="ArrowBack" size={16} /> {t('auth.back_to_login', 'Quay lại đăng nhập')}
            </button>
          </form>
        )}

        {/* Mode 4: Reset Password (Set new password via email link) */}
        {mode === 'reset-password' && (
          <form onSubmit={handleResetSubmit(onResetSubmit)} className={styles.authForm}>
            <div className={styles.infoBanner}>
              <MaterialIcon icon="LockOutlined" size={16} /> {t('auth.reset_info', 'Vui lòng nhập mật khẩu mới (từ 8 ký tự, gồm chữ thường, chữ hoa, số và ký tự đặc biệt). Sau khi cập nhật, bạn sẽ đăng nhập lại bằng mật khẩu mới.')}
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="newPassword">
                {t('auth.new_password', 'Mật khẩu mới')} <span className={styles.required}>*</span>
              </label>
              <div className={styles.inputWrapper}>
                <input
                  id="newPassword"
                  type={showNewPassword ? 'text' : 'password'}
                  className={`form-input ${styles.inputWithToggle}`}
                  placeholder="••••••••"
                  autoComplete="new-password"
                  autoFocus
                  {...registerReset('newPassword')}
                />
                <button
                  type="button"
                  className={styles.togglePasswordBtn}
                  onClick={() => setShowNewPassword(!showNewPassword)}
                  aria-label={showNewPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  {showNewPassword ? <EyeOffIcon /> : <EyeIcon />}
                </button>
              </div>
              {resetErrors.newPassword && (
                <p className="form-error">{resetErrors.newPassword.message}</p>
              )}
              <PasswordStrengthMeter password={watchReset('newPassword') ?? ''} />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="confirmPassword">
                {t('auth.confirm_new_password', 'Xác nhận mật khẩu mới')} <span className={styles.required}>*</span>
              </label>
              <div className={styles.inputWrapper}>
                <input
                  id="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  className={`form-input ${styles.inputWithToggle}`}
                  placeholder="••••••••"
                  autoComplete="new-password"
                  {...registerReset('confirmPassword')}
                />
                <button
                  type="button"
                  className={styles.togglePasswordBtn}
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  aria-label={showConfirmPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  {showConfirmPassword ? <EyeOffIcon /> : <EyeIcon />}
                </button>
              </div>
              {resetErrors.confirmPassword && (
                <p className="form-error">{resetErrors.confirmPassword.message}</p>
              )}
            </div>

            {(error || callbackMessage) && (
              <div className={`${styles.authAlert} ${styles.authAlertError}`}>
                {callbackMessage ?? error}
                <div style={{ marginTop: 8 }}>
                  <button
                    type="button"
                    className={styles.forgotBtn}
                    onClick={() => switchToMode('forgot')}
                  >
                    {t('auth.request_new_link', 'Yêu cầu gửi lại liên kết mới')} <MaterialIcon icon="ArrowForward" size={14} />
                  </button>
                </div>
              </div>
            )}
            {success && (
              <div className={`${styles.authAlert} ${styles.authAlertSuccess}`}>{success}</div>
            )}

            <button
              type="submit"
              id="auth-reset-btn"
              className="btn btn-primary btn-lg w-full"
              disabled={isResetSubmitting || !!success || authCallbackError === 'recovery'}
            >
              {isResetSubmitting ? (
                <><div className="spinner" /> Đang cập nhật...</>
              ) : (
                t('auth.update_password_btn', 'Cập nhật mật khẩu')
              )}
            </button>

            <button
              type="button"
              className={styles.backBtn}
              onClick={() => switchToMode('login')}
            >
              <MaterialIcon icon="ArrowBack" size={16} /> {t('auth.back_to_login', 'Quay lại đăng nhập')}
            </button>
          </form>
        )}
        </>
        )}
      </div>
    </div>
  );
}
