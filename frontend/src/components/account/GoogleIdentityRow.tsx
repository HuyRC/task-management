import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../lib/supabase';
import { useAuthStore } from '../../store/authStore';
import { toast } from '../../store/toastStore';
import styles from '../../pages/AccountPage.module.css';

interface GoogleIdentityRowProps {
  status: 'loading' | 'error' | 'linked' | 'unlinked';
  onRetry: () => void;
}

const statusLabels = {
  loading: 'account.google_status_loading',
  error: 'account.google_status_error',
  linked: 'account.google_linked',
  unlinked: 'account.google_not_linked',
} as const;

export function GoogleIdentityRow({ status, onRetry }: GoogleIdentityRowProps) {
  const { t } = useTranslation();
  const [linkingGoogle, setLinkingGoogle] = useState(false);
  const linkCallbackFailed = useAuthStore((state) => state.authCallbackError === 'link');
  const clearAuthCallbackError = useAuthStore((state) => state.clearAuthCallbackError);

  const handleLinkGoogle = async () => {
    clearAuthCallbackError();
    setLinkingGoogle(true);
    try {
      const { error } = await supabase.auth.linkIdentity({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/account?tab=security` },
      });
      if (error) throw error;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('account.google_link_error'));
      setLinkingGoogle(false);
    }
  };

  return (
    <div className={styles.googleIdentityRow}>
      <div>
        <div className={styles.fieldLabel}>{t('account.google_sign_in')}</div>
        <div className={styles.googleIdentityStatus} aria-live="polite">{t(statusLabels[status])}</div>
        {linkCallbackFailed && <div role="alert">{t('account.google_link_error')}</div>}
      </div>
      {status === 'error' && (
        <button type="button" className="btn btn-secondary" onClick={onRetry}>
          {t('account.google_status_retry')}
        </button>
      )}
      {status === 'unlinked' && (
        <button type="button" className="btn btn-secondary" onClick={handleLinkGoogle} disabled={linkingGoogle}>
          {linkingGoogle ? t('account.google_linking') : t('account.google_link_action')}
        </button>
      )}
    </div>
  );
}
