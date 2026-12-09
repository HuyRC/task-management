import { useTranslation } from 'react-i18next';
import type { PriorityPoint } from '../../api/analytics';
import { COMPLETED_COLOR, OPEN_COLOR, OVERDUE_COLOR } from './dashboardConstants';
import styles from '../../pages/DashboardPage.module.css';

interface PriorityDistributionCardProps {
  isLoading: boolean;
  priorityRows: PriorityPoint[];
}

export function PriorityDistributionCard({ isLoading, priorityRows }: PriorityDistributionCardProps) {
  const { t } = useTranslation();

  const priorityMax = Math.max(1, ...priorityRows.map((row) => row.open + row.completed + row.overdue));
  const priorityOpenTotal = priorityRows.reduce((s, r) => s + r.open, 0);
  const priorityCompletedTotal = priorityRows.reduce((s, r) => s + r.completed, 0);
  const priorityOverdueTotal = priorityRows.reduce((s, r) => s + r.overdue, 0);

  return (
    <div className={styles.chartCard}>
      <div className={styles.chartHeader}>
        <div>
          <p className={styles.chartTitle}>{t('dashboard.priority_title')}</p>
          <p className={styles.chartSubtitle}>{t('dashboard.priority_sub')}</p>
        </div>
      </div>
      <div className={styles.chartLegendInline}>
        <div className={styles.legendItem}>
          <span className={styles.legendDot} style={{ background: OPEN_COLOR }} />
          {t('dashboard.priority_open')} ({priorityOpenTotal})
        </div>
        <div className={styles.legendItem}>
          <span className={styles.legendDot} style={{ background: COMPLETED_COLOR }} />
          {t('dashboard.completed')} ({priorityCompletedTotal})
        </div>
        <div className={styles.legendItem}>
          <span className={styles.legendDot} style={{ background: OVERDUE_COLOR }} />
          {t('dashboard.overdue')} ({priorityOverdueTotal})
        </div>
      </div>
      {isLoading ? (
        <div className={styles.skeletonBlock} style={{ height: 160 }} />
      ) : priorityRows.every((row) => row.open + row.completed + row.overdue === 0) ? (
        <div className={styles.emptyState} style={{ height: 160 }}>
          <p>{t('dashboard.no_data')}</p>
        </div>
      ) : (
        <div className={styles.stackList}>
          <div className={styles.priorityListHead}>
            <span>{t('dashboard.priority_col_level')}</span>
            <span>{t('dashboard.priority_col_total')}</span>
          </div>
          {priorityRows.map((row) => {
            const rowTotal = row.open + row.completed + row.overdue;
            return (
              <div key={row.priority} className={styles.stackRow}>
                <span className={styles.stackLabel}>{t(`priority.${row.priority}`)}</span>
                <div className={styles.priorityTrack}>
                  <div className={styles.stackFill} style={{ width: `${(rowTotal / priorityMax) * 100}%` }}>
                    {row.open > 0 && (
                      <span
                        className={styles.prioritySeg}
                        style={{ flex: row.open, background: OPEN_COLOR }}
                        title={`${t('dashboard.priority_open')}: ${row.open}`}
                      >
                        {row.open}
                      </span>
                    )}
                    {row.completed > 0 && (
                      <span
                        className={styles.prioritySeg}
                        style={{ flex: row.completed, background: COMPLETED_COLOR }}
                        title={`${t('dashboard.completed')}: ${row.completed}`}
                      >
                        {row.completed}
                      </span>
                    )}
                    {row.overdue > 0 && (
                      <span
                        className={styles.prioritySeg}
                        style={{ flex: row.overdue, background: OVERDUE_COLOR }}
                        title={`${t('dashboard.overdue')}: ${row.overdue}`}
                      >
                        {row.overdue}
                      </span>
                    )}
                  </div>
                </div>
                <span className={styles.stackMeta}>{rowTotal}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
