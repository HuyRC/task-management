import MaterialIcon from '../common/MaterialIcon';
import { useTranslation } from 'react-i18next';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import { useMobileViewport } from '../../hooks/useMobileViewport';
import { STATUS_COLORS } from './dashboardConstants';
import styles from '../../pages/DashboardPage.module.css';

interface PieTooltipProps {
  active?: boolean;
  payload?: { name: string; value: number; payload: { pct: string } }[];
}

function PieTooltip({ active, payload }: PieTooltipProps) {
  const { t } = useTranslation();
  if (!active || !payload?.length) return null;
  const p = payload[0];
  return (
    <div className={styles.chartTooltip}>
      <div className={styles.tooltipRow}>
        <span className={styles.tooltipDot} style={{ background: STATUS_COLORS[p.name] ?? '#94a3b8' }} />
        <span style={{ flex: 1 }}>{t(`status.${p.name}`, { defaultValue: p.name })}</span>
        <strong>{p.value} ({p.payload.pct})</strong>
      </div>
    </div>
  );
}

interface StatusDistributionCardProps {
  isLoading: boolean;
  total: number;
  openTasksCount: number;
  completionRate: number | null | undefined;
  avgDays: number | null | undefined;
  donutData: { name: string; value: number; pct: string }[];
}

export function StatusDistributionCard({
  isLoading,
  total,
  openTasksCount,
  completionRate,
  avgDays,
  donutData,
}: StatusDistributionCardProps) {
  const { t } = useTranslation();
  const isMobile = useMobileViewport();

  return (
    <div className={styles.chartCard}>
      <div className={styles.chartHeader}>
        <div>
          <p className={styles.chartTitle}>{t('dashboard.chart_donut_title')}</p>
          <p className={styles.chartSubtitle}>{t('dashboard.chart_donut_sub')}</p>
        </div>
      </div>

      {isLoading ? (
        <div className={styles.skeletonBlock} style={{ height: 200 }} />
      ) : donutData.length === 0 ? (
        <div className={styles.emptyState} style={{ height: 200 }}>
          <MaterialIcon icon="DonutLarge" size={28} />
          <p>{t('dashboard.no_data')}</p>
        </div>
      ) : (
        <>
          <div className={styles.donutBody}>
            <div className={styles.donutWrap}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={donutData}
                    cx="50%"
                    cy="50%"
                    innerRadius={isMobile ? '55%' : '40%'}
                    outerRadius={isMobile ? '90%' : '68%'}
                    paddingAngle={3}
                    dataKey="value"
                    strokeWidth={0}
                  >
                    {donutData.map((entry) => (
                      <Cell
                        key={entry.name}
                        fill={STATUS_COLORS[entry.name] ?? '#94a3b8'}
                      />
                    ))}
                  </Pie>
                  <Tooltip content={<PieTooltip />} />
                </PieChart>
              </ResponsiveContainer>
              <div className={styles.donutCenter}>
                <span className={styles.donutCenterNum}>{total}</span>
                <span className={styles.donutCenterLabel}>{t('dashboard.donut_total_tasks')}</span>
              </div>
            </div>

            <div className={styles.donutLegend}>
              {donutData.map((entry) => {
                const color = STATUS_COLORS[entry.name] ?? '#94a3b8';
                const pctNum = total > 0 ? Math.round((entry.value / total) * 100) : 0;
                return (
                  <div key={entry.name} className={styles.donutLegendItem}>
                    <div className={styles.donutLegendTop}>
                      <span className={styles.donutLegendDot} style={{ background: color }} />
                      <span className={styles.donutLegendLabel}>
                        {t(`status.${entry.name}`, { defaultValue: entry.name })}
                      </span>
                      <span className={styles.donutLegendCount}>{entry.value}</span>
                      <span className={styles.donutLegendPct}>{entry.pct}</span>
                    </div>
                    <div className={styles.donutLegendBarTrack}>
                      <div
                        className={styles.donutLegendBarFill}
                        style={{ width: `${pctNum}%`, background: color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className={styles.donutSummaryRow}>
            <div className={styles.donutSummaryPill}>
              <span className={styles.donutSummaryValue}>{openTasksCount}</span>
              <span className={styles.donutSummaryLabel}>{t('dashboard.donut_open_tasks')}</span>
            </div>
            <div className={styles.donutSummaryPill}>
              <span className={styles.donutSummaryValue}>
                {completionRate !== null && completionRate !== undefined ? `${completionRate}%` : '—'}
              </span>
              <span className={styles.donutSummaryLabel}>{t('dashboard.donut_on_time_rate')}</span>
            </div>
            <div className={styles.donutSummaryPill}>
              <span className={styles.donutSummaryValue}>
                {avgDays !== null && avgDays !== undefined ? `${avgDays} ${t('dashboard.days_short')}` : '—'}
              </span>
              <span className={styles.donutSummaryLabel}>{t('dashboard.donut_avg_days')}</span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
