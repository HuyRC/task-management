import { useTranslation } from 'react-i18next';
import type { TimeOfDayPoint } from '../../api/analytics';
import styles from '../../pages/DashboardPage.module.css';

interface TimeOfDayCardProps {
  isLoading: boolean;
  timeRows: TimeOfDayPoint[];
}

export function TimeOfDayCard({ isLoading, timeRows }: TimeOfDayCardProps) {
  const { t } = useTranslation();

  const timeMax = Math.max(1, ...timeRows.map((row) => row.count));
  const timeTotal = timeRows.reduce((sum, row) => sum + row.count, 0);

  const timeLabels: Record<string, string> = {
    morning: t('dashboard.time_morning'),
    afternoon: t('dashboard.time_afternoon'),
    evening: t('dashboard.time_evening'),
    night: t('dashboard.time_night'),
  };

  return (
    <div className={styles.chartCard}>
      <div className={styles.chartHeader}>
        <div>
          <p className={styles.chartTitle}>{t('dashboard.time_title')}</p>
          <p className={styles.chartSubtitle}>{t('dashboard.time_sub')}</p>
        </div>
      </div>
      {isLoading ? (
        <div className={styles.skeletonBlock} style={{ height: 160 }} />
      ) : timeTotal === 0 ? (
        <div className={styles.emptyState} style={{ height: 160 }}>
          <p>{t('dashboard.no_data')}</p>
        </div>
      ) : (
        <div className={styles.stackList}>
          <div className={styles.priorityListHead}>
            <span>{t('dashboard.time_col_slot')}</span>
            <span>{t('dashboard.time_col_count')}</span>
          </div>
          {timeRows.map((row) => (
            <div key={row.bucket} className={`${styles.stackRow} ${styles.timeOfDayRow}`}>
              <span className={styles.stackLabel}>{timeLabels[row.bucket]}</span>
              <div className={styles.stackTrack}>
                {row.count > 0 && (
                  <div
                    className={styles.timeFill}
                    style={{ width: `${(row.count / timeMax) * 100}%` }}
                  />
                )}
              </div>
              <span className={styles.stackMeta}>{row.count}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
