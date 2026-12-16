import { useTranslation } from 'react-i18next';
import type { TagStat } from '../../api/analytics';
import { THROUGHPUT_COLOR, shareLabel } from './dashboardConstants';
import styles from '../../pages/DashboardPage.module.css';

interface TagStatsCardProps {
  isLoading: boolean;
  tagRows: TagStat[];
}

export function TagStatsCard({ isLoading, tagRows }: TagStatsCardProps) {
  const { t } = useTranslation();
  const tagMax = Math.max(1, ...tagRows.map((row) => row.total));

  return (
    <div className={styles.chartCard}>
      <div className={styles.chartHeader}>
        <div>
          <p className={styles.chartTitle}>{t('dashboard.tags_title')}</p>
          <p className={styles.chartSubtitle}>{t('dashboard.tags_sub')}</p>
        </div>
      </div>
      {isLoading ? (
        <div className={styles.skeletonBlock} style={{ height: 120 }} />
      ) : tagRows.length === 0 ? (
        <div className={styles.emptyState} style={{ height: 120 }}>
          <p>{t('dashboard.no_data')}</p>
        </div>
      ) : (
        <div className={styles.stackList}>
          <div className={styles.priorityListHead}>
            <span>{t('dashboard.tags_col_name')}</span>
            <span>{t('dashboard.tags_col_progress')}</span>
          </div>
          <div className={styles.tagScrollList}>
            {tagRows.map((tag) => (
              <div key={tag.id} className={`${styles.stackRow} ${styles.tagStatsRow}`}>
                <span className={styles.stackLabel}>
                  <span className={styles.tagDot} style={{ background: tag.color ?? '#94a3b8' }} />
                  <span className={styles.tagStatsName} title={tag.name}>{tag.name}</span>
                </span>
                <div className={styles.stackTrack}>
                  {tag.total > 0 && (
                    <div
                      className={styles.timeFill}
                      style={{
                        width: `${(tag.total / tagMax) * 100}%`,
                        background: tag.color ?? THROUGHPUT_COLOR,
                      }}
                    />
                  )}
                </div>
                <span className={styles.stackMeta}>
                  {tag.completed}/{tag.total} · {shareLabel(tag.completed, tag.total)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
