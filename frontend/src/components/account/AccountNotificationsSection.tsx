import { memo, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../store/authStore';
import { toast } from '../../store/toastStore';
import TimePicker from '../common/pickers/TimePicker';
import styles from '../../pages/AccountPage.module.css';

const LEAD_TIME_OPTIONS = [
  { minutes: 15, labelKey: 'account.notif_lead_15m' },
  { minutes: 30, labelKey: 'account.notif_lead_30m' },
  { minutes: 60, labelKey: 'account.notif_lead_1h' },
  { minutes: 180, labelKey: 'account.notif_lead_3h' },
  { minutes: 1440, labelKey: 'account.notif_lead_1d' },
];

export const AccountNotificationsSection = memo(function AccountNotificationsSection() {
  const { t } = useTranslation();
  const { user, updateProfile } = useAuthStore();
  const meta = user?.user_metadata;

  const [notifDeadline, setNotifDeadline] = useState<boolean>(meta?.notif_deadline ?? true);
  const [notifEmail, setNotifEmail] = useState<boolean>(meta?.notif_email ?? true);
  const [notifLeadMinutes, setNotifLeadMinutes] = useState<number>(meta?.notif_lead_minutes ?? 30);
  const [notifQuietEnabled, setNotifQuietEnabled] = useState<boolean>(meta?.notif_quiet_enabled ?? false);
  const [notifQuietStart, setNotifQuietStart] = useState<string>(meta?.notif_quiet_start ?? '22:00');
  const [notifQuietEnd, setNotifQuietEnd] = useState<string>(meta?.notif_quiet_end ?? '07:00');

  useEffect(() => {
    setNotifDeadline(meta?.notif_deadline ?? true);
    setNotifEmail(meta?.notif_email ?? true);
    setNotifLeadMinutes(meta?.notif_lead_minutes ?? 30);
    setNotifQuietEnabled(meta?.notif_quiet_enabled ?? false);
    setNotifQuietStart(meta?.notif_quiet_start ?? '22:00');
    setNotifQuietEnd(meta?.notif_quiet_end ?? '07:00');
  }, [
    meta?.notif_deadline,
    meta?.notif_email,
    meta?.notif_lead_minutes,
    meta?.notif_quiet_enabled,
    meta?.notif_quiet_start,
    meta?.notif_quiet_end,
  ]);

  const saveNotificationSettings = useCallback(
    (settings: Parameters<typeof updateProfile>[0]) =>
      updateProfile({ ...settings, notif_tz_offset: new Date().getTimezoneOffset() }),
    [updateProfile]
  );

  const onToggleDeadline = useCallback(
    async (checked: boolean) => {
      setNotifDeadline(checked);
      try {
        await saveNotificationSettings({ notif_deadline: checked });
        toast.success(
          checked
            ? t('account.toast_notif_deadline_on', 'Đã bật nhắc nhở deadline')
            : t('account.toast_notif_deadline_off', 'Đã tắt nhắc nhở deadline')
        );
      } catch (err: unknown) {
        setNotifDeadline(!checked);
        toast.error(err instanceof Error ? err.message : t('account.err_save_settings'));
      }
    },
    [saveNotificationSettings, t]
  );

  const onToggleEmail = useCallback(
    async (checked: boolean) => {
      setNotifEmail(checked);
      try {
        await saveNotificationSettings({ notif_email: checked });
        toast.success(
          checked
            ? t('account.toast_notif_email_on', 'Đã bật email thông báo')
            : t('account.toast_notif_email_off', 'Đã tắt email thông báo')
        );
      } catch (err: unknown) {
        setNotifEmail(!checked);
        toast.error(err instanceof Error ? err.message : t('account.err_save_settings'));
      }
    },
    [saveNotificationSettings, t]
  );

  const onChangeLeadMinutes = useCallback(
    async (minutes: number) => {
      const prev = notifLeadMinutes;
      setNotifLeadMinutes(minutes);
      try {
        await saveNotificationSettings({ notif_lead_minutes: minutes });
        toast.success(t('account.toast_notif_lead_updated'));
      } catch (err: unknown) {
        setNotifLeadMinutes(prev);
        toast.error(err instanceof Error ? err.message : t('account.err_save_settings'));
      }
    },
    [notifLeadMinutes, saveNotificationSettings, t]
  );

  const onUpdateQuietHours = useCallback(
    async (next: { enabled?: boolean; start?: string; end?: string }) => {
      const prev = { enabled: notifQuietEnabled, start: notifQuietStart, end: notifQuietEnd };
      const enabled = next.enabled ?? notifQuietEnabled;
      const start = next.start ?? notifQuietStart;
      const end = next.end ?? notifQuietEnd;

      setNotifQuietEnabled(enabled);
      setNotifQuietStart(start);
      setNotifQuietEnd(end);

      try {
        await saveNotificationSettings({
          notif_quiet_enabled: enabled,
          notif_quiet_start: start,
          notif_quiet_end: end,
        });
        toast.success(t('account.toast_notif_quiet_updated'));
      } catch (err: unknown) {
        setNotifQuietEnabled(prev.enabled);
        setNotifQuietStart(prev.start);
        setNotifQuietEnd(prev.end);
        toast.error(err instanceof Error ? err.message : t('account.err_save_settings'));
      }
    },
    [notifQuietEnabled, notifQuietStart, notifQuietEnd, saveNotificationSettings, t]
  );

  return (
    <div className={styles.section}>
      <div className={styles.sectionHeader}>
        <div className={`${styles.sectionIconBadge} ${styles.badgeNotifications}`}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
            <path d="M13.73 21a2 2 0 0 1-3.46 0" />
          </svg>
        </div>
        <div>
          <h2 className={styles.sectionTitle}>{t('account.notifications_title')}</h2>
          <p className={styles.sectionSub}>{t('account.notifications_subtitle')}</p>
        </div>
      </div>

      <div className={styles.notifList}>
        <div className={styles.notifRow}>
          <div className={styles.notifIconWrap}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
          </div>
          <div className={styles.notifInfo}>
            <p className={styles.notifTitle}>{t('account.notif_deadline_title')}</p>
            <p className={styles.notifDesc}>{t('account.notif_deadline_desc')}</p>
          </div>
          <label className={styles.toggle}>
            <input
              type="checkbox"
              checked={notifDeadline}
              onChange={(e) => onToggleDeadline(e.target.checked)}
            />
            <span className={styles.toggleSlider} />
          </label>
        </div>

        <div className={`${styles.notifSubPanel} ${!notifDeadline ? styles.notifRowDisabled : ''}`}>
          <div className={styles.notifSubHeader}>
            <div className={styles.notifIconWrap}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
            </div>
            <div className={styles.notifInfo}>
              <p className={styles.notifTitle}>{t('account.notif_lead_title')}</p>
              <p className={styles.notifDesc}>{t('account.notif_lead_desc')}</p>
            </div>
          </div>
          <div className={styles.leadPillRow}>
            {LEAD_TIME_OPTIONS.map((opt) => (
              <button
                key={opt.minutes}
                type="button"
                disabled={!notifDeadline}
                className={`${styles.leadPill} ${
                  notifLeadMinutes === opt.minutes ? styles.leadPillActive : ''
                }`}
                onClick={() => onChangeLeadMinutes(opt.minutes)}
              >
                {t(opt.labelKey)}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.notifRow}>
          <div
            className={styles.notifIconWrap}
            style={{
              background: 'rgba(59, 130, 246, 0.12)',
              borderColor: 'rgba(59, 130, 246, 0.28)',
              color: '#60a5fa',
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <rect width="20" height="16" x="2" y="4" rx="2" />
              <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
            </svg>
          </div>
          <div className={styles.notifInfo}>
            <p className={styles.notifTitle}>{t('account.notif_email_title')}</p>
            <p className={styles.notifDesc}>{t('account.notif_email_desc')}</p>
          </div>
          <label className={styles.toggle}>
            <input
              type="checkbox"
              checked={notifEmail}
              onChange={(e) => onToggleEmail(e.target.checked)}
            />
            <span className={styles.toggleSlider} />
          </label>
        </div>

        <div className={styles.notifSubPanel}>
          <div className={styles.notifSubHeader}>
            <div className={styles.notifIconWrap}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            </div>
            <div className={styles.notifInfo}>
              <p className={styles.notifTitle}>{t('account.notif_quiet_title')}</p>
              <p className={styles.notifDesc}>{t('account.notif_quiet_desc')}</p>
            </div>
            <label className={styles.toggle}>
              <input
                type="checkbox"
                checked={notifQuietEnabled}
                onChange={(e) => onUpdateQuietHours({ enabled: e.target.checked })}
              />
              <span className={styles.toggleSlider} />
            </label>
          </div>

          {notifQuietEnabled && (
            <div className={styles.quietTimeRow}>
              <div className={styles.quietTimeField}>
                <span>{t('account.notif_quiet_from')}</span>
                <div className={styles.quietTimePickerWrap}>
                  <TimePicker
                    value={notifQuietStart}
                    onChange={(val) => {
                      if (val) onUpdateQuietHours({ start: val });
                    }}
                  />
                </div>
              </div>
              <div className={styles.quietTimeField}>
                <span>{t('account.notif_quiet_to')}</span>
                <div className={styles.quietTimePickerWrap}>
                  <TimePicker
                    value={notifQuietEnd}
                    onChange={(val) => {
                      if (val) onUpdateQuietHours({ end: val });
                    }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
