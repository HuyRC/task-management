import { useTranslation } from 'react-i18next';
import type { PriorityPoint } from '../../api/analytics';
import { COMPLETED_COLOR, OPEN_COLOR, OVERDUE_COLOR } from './dashboardConstants';
import styles from '../../pages/DashboardPage.module.css';

interface PriorityDistributionCardProps {
  isLoading: boolean;
  priorityRows: PriorityPoint[];
}

function priorityLabelWidth(count: number) {
  return `max(28px, calc(${String(count).length}ch + 9px))`;
}

export function PriorityDistributionCard({ isLoading, priorityRows }: PriorityDistributionCardProps) {
  const { t } = useTranslation();
  const openLabel = t('dashboard.priority_open');
  const completedLabel = t('dashboard.completed');
  const overdueLabel = t('dashboard.overdue');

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
      <div className={`${styles.chartLegendInline} ${styles.priorityLegend}`}>
        <div className={styles.legendItem}>
          <span className={styles.legendDot} style={{ background: OPEN_COLOR }} />
          <span>{openLabel} ({priorityOpenTotal})</span>
        </div>
        <div className={styles.legendItem}>
          <span className={styles.legendDot} style={{ background: COMPLETED_COLOR }} />
          <span>{completedLabel} ({priorityCompletedTotal})</span>
        </div>
        <div className={styles.legendItem}>
          <span className={styles.legendDot} style={{ background: OVERDUE_COLOR }} />
          <span>{overdueLabel} ({priorityOverdueTotal})</span>
        </div>
      </div>
      {isLoading ? (
        <div className={styles.skeletonBlock} style={{ height: 160 }} />
      ) : priorityRows.every((row) => row.open + row.completed + row.overdue === 0) ? (
        <div className={styles.emptyState} style={{ height: 160 }}>
          <p>{t('dashboard.no_data')}</p>
        </div>
      ) : (
        <div className={`${styles.stackList} ${styles.priorityStackList}`}>
          <div className={styles.priorityListHead}>
            <span>{t('dashboard.priority_col_level')}</span>
            <span>{t('dashboard.priority_col_total')}</span>
          </div>
          {priorityRows.map((row) => {
            const segments = [
              { key: 'open', count: row.open, color: OPEN_COLOR, label: openLabel },
              { key: 'completed', count: row.completed, color: COMPLETED_COLOR, label: completedLabel },
              { key: 'overdue', count: row.overdue, color: OVERDUE_COLOR, label: overdueLabel },
            ]
              .filter(({ count }) => count > 0)
              .map((segment) => ({ ...segment, minWidth: priorityLabelWidth(segment.count) }));
            const rowTotal = row.open + row.completed + row.overdue;
            const proportionalWidth = (rowTotal / priorityMax) * 100;
            const minimumLabelWidth = segments.map(({ minWidth }) => minWidth).join(' + ');
            return (
              <div key={row.priority} className={`${styles.stackRow} ${styles.priorityStackRow}`}>
                <span className={styles.stackLabel}>{t(`priority.${row.priority}`)}</span>
                <div className={styles.priorityTrack}>
                  {segments.length > 0 && (
                    <div
                      className={styles.stackFill}
                      style={{ width: `max(${proportionalWidth}%, ${minimumLabelWidth})` }}
                    >
                      {segments.map(({ key, count, color, label, minWidth }) => (
                        <span
                          key={key}
                          className={styles.prioritySeg}
                          style={{ flex: count, background: color, minWidth }}
                          title={`${label}: ${count}`}
                        >
                          {count}
                        </span>
                      ))}
                    </div>
                  )}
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
