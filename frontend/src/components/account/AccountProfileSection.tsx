import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '../../store/toastStore';
import { useTwoStepConfirm } from '../../hooks/useTwoStepConfirm';
import {
  ALLOWED_AVATAR_TYPES,
  MAX_AVATAR_SIZE,
  uploadAvatar,
  deleteAvatar,
  cleanupAvatars,
  discardAvatarUpload,
} from '../../api/account';
import { UserAvatar } from '../common/UserAvatar';
import { AvatarCropModal } from './AvatarCropModal';
import { TrashIcon } from '../common/Icons';
import styles from '../../pages/AccountPage.module.css';
import { AVATAR_COLORS } from './avatarColors';

interface AccountProfileSectionProps {
  savedDisplayName: string;
  savedAvatarColor: string;
  savedAvatarLetter: string;
  savedAvatarUrl?: string | null;
  email: string;
  createdAt?: string | null;
  lastSignInAt?: string | null;
  emailConfirmedAt?: string | null;
  provider?: string;
  onSaveProfile: (data: {
    display_name?: string;
    avatar_color?: string;
    avatar_url?: string | null;
    avatar_path?: string | null;
  }) => Promise<void>;
}

function formatDateTime(iso: string | null | undefined, locale: string, includeTime = false): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...(includeTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}

function formatProvider(provider: string): string {
  if (!provider) return 'Email';
  return provider.charAt(0).toUpperCase() + provider.slice(1);
}

function getTimezoneLabel(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const offsetMinutes = -new Date().getTimezoneOffset();
    const sign = offsetMinutes >= 0 ? '+' : '-';
    const absHours = Math.floor(Math.abs(offsetMinutes) / 60);
    const absMins = Math.abs(offsetMinutes) % 60;
    const offsetStr = absMins > 0 ? `${sign}${absHours}:${String(absMins).padStart(2, '0')}` : `${sign}${absHours}`;
    return `${tz} (UTC${offsetStr})`;
  } catch {
    return 'UTC';
  }
}

export const AccountProfileSection = memo(function AccountProfileSection({
  savedDisplayName,
  savedAvatarColor,
  savedAvatarLetter,
  savedAvatarUrl,
  email,
  createdAt,
  lastSignInAt,
  emailConfirmedAt,
  provider = 'email',
  onSaveProfile,
}: AccountProfileSectionProps) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language?.startsWith('en') ? 'en-US' : 'vi-VN';
  const timezoneLabel = useMemo(() => getTimezoneLabel(), []);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [displayName, setDisplayName] = useState(savedDisplayName);
  const [avatarColor, setAvatarColor] = useState(savedAvatarColor);
  const [savingProfile, setSavingProfile] = useState(false);
  const { confirmKey, requestConfirm, resetConfirm } = useTwoStepConfirm();
  const confirmRemove = confirmKey === 'remove';
  const confirmCancel = confirmKey === 'cancel';
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [cropPreviewUrl, setCropPreviewUrl] = useState<string | null>(null);
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null);
  const [pendingAvatarPreviewUrl, setPendingAvatarPreviewUrl] = useState<string | null>(null);
  const [pendingRemoveAvatar, setPendingRemoveAvatar] = useState(false);

  useEffect(() => {
    if (!pendingAvatarFile) {
      setPendingAvatarPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(pendingAvatarFile);
    setPendingAvatarPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [pendingAvatarFile]);

  useEffect(() => {
    return () => {
      if (cropPreviewUrl) URL.revokeObjectURL(cropPreviewUrl);
    };
  }, [cropPreviewUrl]);

  useEffect(() => {
    setDisplayName(savedDisplayName);
    setAvatarColor(savedAvatarColor);
  }, [savedDisplayName, savedAvatarColor]);

  const previewAvatarLetter = (displayName.trim()?.[0] ?? savedAvatarLetter).toUpperCase();

  const effectiveAvatarUrl = pendingRemoveAvatar
    ? null
    : (pendingAvatarPreviewUrl ?? savedAvatarUrl ?? null);

  const hasChanges =
    displayName.trim() !== savedDisplayName ||
    avatarColor !== savedAvatarColor ||
    Boolean(pendingAvatarFile) ||
    pendingRemoveAvatar;

  const handleSelectAvatar = (fileToPreview: File) => {
    setPendingAvatarFile(fileToPreview);
    setPendingRemoveAvatar(false);
    resetConfirm();
    setCropFile(null);
    setCropPreviewUrl(null);
  };

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (!file) return;

    if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
      toast.error(t('account.err_avatar_type'));
      return;
    }
    if (file.size > MAX_AVATAR_SIZE) {
      toast.error(t('account.err_avatar_size'));
      return;
    }

    // Preview GIF directly to preserve animation; open cropper for static images
    if (file.type === 'image/gif') {
      handleSelectAvatar(file);
      return;
    }

    setCropPreviewUrl(URL.createObjectURL(file));
    setCropFile(file);
  };

  const handleRemoveAvatar = () => {
    if (!requestConfirm('remove')) return;
    setPendingAvatarFile(null);
    setPendingRemoveAvatar(Boolean(savedAvatarUrl));
  };

  const handleCancelChanges = () => {
    if (!hasChanges) return;
    if (!requestConfirm('cancel')) return;

    setDisplayName(savedDisplayName);
    setAvatarColor(savedAvatarColor);
    setPendingAvatarFile(null);
    setPendingRemoveAvatar(false);
    toast.success(t('account.toast_changes_discarded'));
  };

  const handleSave = async () => {
    if (!displayName.trim()) return toast.error(t('account.toast_name_empty'));
    if (!hasChanges) return;

    setSavingProfile(true);
    try {
      const updates: {
        display_name?: string;
        avatar_color?: string;
        avatar_url?: string | null;
        avatar_path?: string | null;
      } = {
        display_name: displayName.trim(),
        avatar_color: avatarColor,
      };
      let uploadedAvatarPath: string | null = null;

      if (pendingAvatarFile) {
        const { avatar_url, avatar_path } = await uploadAvatar(pendingAvatarFile);
        uploadedAvatarPath = avatar_path;
        updates.avatar_url = avatar_url;
        updates.avatar_path = avatar_path;
      }

      if (pendingRemoveAvatar) {
        updates.avatar_url = null;
        updates.avatar_path = null;
      }

      try {
        await onSaveProfile(updates);
      } catch (error) {
        if (uploadedAvatarPath) {
          await discardAvatarUpload(uploadedAvatarPath).catch(() => undefined);
        }
        throw error;
      }

      if (pendingAvatarFile) {
        await cleanupAvatars(updates.avatar_path ?? null).catch(() => undefined);
      } else if (pendingRemoveAvatar) {
        await deleteAvatar();
      }
      setPendingAvatarFile(null);
      setPendingRemoveAvatar(false);
      resetConfirm();
      toast.success(t('account.toast_profile_updated'));
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : t('account.err_save_profile'));
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className={styles.profileStack}>
      <div className={styles.section}>
      <div className={styles.sectionHeader}>
        <div className={`${styles.sectionIconBadge} ${styles.badgeProfile}`}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
        </div>
        <div>
          <h2 className={styles.sectionTitle}>{t('account.profile_title')}</h2>
          <p className={styles.sectionSub}>{t('account.profile_subtitle')}</p>
        </div>
      </div>

      <div className={styles.avatarPreviewRow}>
        <div
          className={styles.avatarBig}
          style={
            effectiveAvatarUrl
              ? { borderColor: 'transparent', background: 'transparent' }
              : {
                  background: `${avatarColor}25`,
                  borderColor: avatarColor,
                  color: avatarColor,
                }
          }
        >
          <UserAvatar
            avatarUrl={effectiveAvatarUrl}
            letter={previewAvatarLetter}
            alt={savedDisplayName}
          />
        </div>
        <div className={styles.avatarControls}>
          {!effectiveAvatarUrl && (
            <div>
              <p className={styles.fieldLabel}>{t('account.avatar_color')}</p>
              <div className={styles.colorPalette}>
                {AVATAR_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`${styles.colorSwatch} ${avatarColor === c ? styles.colorSwatchActive : ''}`}
                    style={{ background: c }}
                    onClick={() => setAvatarColor(c)}
                    title={c}
                  />
                ))}
              </div>
            </div>
          )}

          <div className={styles.avatarUploadSection}>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              hidden
              onChange={handleAvatarFileChange}
            />
            <div className={styles.avatarActionsRow}>
              <button
                type="button"
                className={styles.avatarUploadBtn}
                onClick={() => fileInputRef.current?.click()}
                disabled={savingProfile}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17 8 12 3 7 8" />
                  <line x1="12" y1="3" x2="12" y2="15" />
                </svg>
                <span>
                  {effectiveAvatarUrl
                    ? t('account.avatar_change')
                    : t('account.avatar_upload')}
                </span>
              </button>
              {effectiveAvatarUrl && (
                <button
                  type="button"
                  className={`${styles.avatarRemoveBtn} ${confirmRemove ? styles.avatarRemoveBtnConfirm : ''}`}
                  onClick={handleRemoveAvatar}
                  disabled={savingProfile}
                  title={confirmRemove ? t('account.avatar_remove_confirm_title') : t('account.avatar_remove')}
                >
                  <TrashIcon size={14} />
                  <span>
                    {confirmRemove
                      ? t('account.avatar_remove_confirm')
                      : t('account.avatar_remove')}
                  </span>
                </button>
              )}
            </div>
            <p className={styles.avatarHint}>{t('account.avatar_hint')}</p>
          </div>
        </div>
      </div>

      <div className={styles.profileFieldsGrid}>
        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel} htmlFor="acc-display-name">
            {t('account.display_name')}
          </label>
          <input
            id="acc-display-name"
            type="text"
            className={styles.fieldInput}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder={t('account.display_name_placeholder')}
            maxLength={50}
          />
        </div>

        <div className={styles.fieldGroup}>
          <div className={styles.fieldLabelRow}>
            <label className={styles.fieldLabel}>{t('account.email')}</label>
            <span className={styles.fieldHintBadge}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
              <span>{t('account.email_hint')}</span>
            </span>
          </div>
          <input
            type="email"
            className={`${styles.fieldInput} ${styles.fieldReadonly}`}
            value={email}
            readOnly
          />
        </div>
      </div>

      <div className={styles.fieldActions}>
        <button
          type="button"
          className={`${styles.btnCancel} ${confirmCancel ? styles.btnCancelConfirm : ''}`}
          onClick={handleCancelChanges}
          disabled={!hasChanges || savingProfile}
          title={confirmCancel ? t('account.cancel_confirm_title') : t('account.cancel_changes')}
        >
          {confirmCancel ? t('account.cancel_confirm') : t('account.cancel_changes')}
        </button>
        <button
          type="button"
          className={styles.btnPrimary}
          onClick={handleSave}
          disabled={!hasChanges || savingProfile}
        >
          {savingProfile ? (
            <>
              <div className={styles.spinner} />
              <span>{t('account.saving')}</span>
            </>
          ) : (
            <>
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
                <polyline points="17 21 17 13 7 13 7 21" />
                <polyline points="7 3 7 8 15 8" />
              </svg>
              <span>{t('account.save_changes')}</span>
            </>
          )}
        </button>
      </div>

      <AvatarCropModal
        key={cropFile ? `${cropFile.name}-${cropFile.lastModified}` : 'closed'}
        file={cropFile}
        previewUrl={cropPreviewUrl}
        isOpen={Boolean(cropFile)}
        isUploading={false}
        onClose={() => {
          setCropFile(null);
          setCropPreviewUrl(null);
        }}
        onConfirm={handleSelectAvatar}
      />
      </div>

      <div className={styles.infoPanel}>
        <h3 className={styles.infoPanelTitle}>{t('account.info_section_title')}</h3>
        <div className={styles.infoList}>
          <div className={styles.infoRow}>
            <span className={styles.infoRowLabel}>{t('account.info_created_at')}</span>
            <span className={styles.infoRowValue}>
              {formatDateTime(createdAt, locale)}
            </span>
          </div>
          <div className={styles.infoRow}>
            <span className={styles.infoRowLabel}>{t('account.info_last_sign_in')}</span>
            <span className={styles.infoRowValue}>
              {formatDateTime(lastSignInAt, locale, true)}
            </span>
          </div>
          <div className={styles.infoRow}>
            <span className={styles.infoRowLabel}>{t('account.info_login_method')}</span>
            <span className={styles.infoRowValue}>
              <span>{formatProvider(provider)}</span>
              <span>·</span>
              <span className={emailConfirmedAt ? styles.infoVerifiedText : styles.infoUnverifiedText}>
                {emailConfirmedAt ? t('account.info_verified') : t('account.info_unverified')}
              </span>
            </span>
          </div>
          <div className={styles.infoRow}>
            <span className={styles.infoRowLabel}>{t('account.info_timezone')}</span>
            <span className={styles.infoRowValue}>{timezoneLabel}</span>
          </div>
        </div>
      </div>
    </div>
  );
});
