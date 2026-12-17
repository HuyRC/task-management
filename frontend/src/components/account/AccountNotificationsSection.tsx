import MaterialIcon from '../common/MaterialIcon';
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
          <MaterialIcon icon="NotificationsNone" size={22} />
        </div>
        <div>
          <h2 className={styles.sectionTitle}>{t('account.notifications_title')}</h2>
          <p className={styles.sectionSub}>{t('account.notifications_subtitle')}</p>
        </div>
      </div>

      <div className={styles.notifList}>
        <div className={styles.notifRow}>
          <div className={styles.notifIconWrap}>
            <MaterialIcon icon="NotificationsNone" size={18} />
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
              <MaterialIcon icon="AccessTime" size={18} />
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
            <MaterialIcon icon="MailOutlined" size={18} />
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
              <MaterialIcon icon="DarkModeOutlined" size={18} />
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
