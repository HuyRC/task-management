import MaterialIcon from '../common/MaterialIcon';
import { useTranslation } from 'react-i18next';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell,
} from 'recharts';
import { COMPLETED_COLOR, OVERDUE_COLOR } from './dashboardConstants';
import { BarTooltip } from './BarTooltip';
import styles from '../../pages/DashboardPage.module.css';

interface DueDateBarChartProps {
  isLoading: boolean;
  barData: Record<string, string | number>[];
}

export function DueDateBarChart({ isLoading, barData }: DueDateBarChartProps) {
  const { t } = useTranslation();
  const completedKey = t('dashboard.completed');
  const overdueKey = t('dashboard.overdue');

  return (
    <div className={styles.chartCard}>
      <div className={styles.chartHeader}>
        <div>
          <p className={styles.chartTitle}>{t('dashboard.chart_bar_title')}</p>
          <p className={styles.chartSubtitle}>{t('dashboard.chart_bar_sub')}</p>
        </div>
        <div className={styles.chartLegend}>
          <div className={styles.legendItem}>
            <span className={styles.legendDot} style={{ background: COMPLETED_COLOR }} />
            {completedKey}
          </div>
          <div className={styles.legendItem}>
            <span className={styles.legendDot} style={{ background: OVERDUE_COLOR }} />
            {overdueKey}
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className={`${styles.skeletonBlock} ${styles.barChartPlot}`} />
      ) : barData.every((d) => (Number(d[completedKey]) + Number(d[overdueKey])) === 0) ? (
        <div className={`${styles.emptyState} ${styles.barChartPlot}`}>
          <MaterialIcon icon="BarChart" size={28} />
          <p>{t('dashboard.no_data')}</p>
        </div>
      ) : (
        <div className={styles.barChartPlot}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={barData} margin={{ top: 4, right: 8, left: -12, bottom: 0 }} barCategoryGap="28%" barGap={2}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
              <XAxis
                dataKey="week"
                tick={{ fontSize: 11, fill: 'var(--color-text-faint)', fontWeight: 500 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: 'var(--color-text-faint)' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<BarTooltip />} cursor={{ fill: 'rgba(99,102,241,0.05)' }} />
              <Bar dataKey={completedKey} stackId="a" fill={COMPLETED_COLOR} radius={[0, 0, 0, 0]}>
                {barData.map((_, i) => (
                  <Cell key={i} fill={COMPLETED_COLOR} fillOpacity={0.9} />
                ))}
              </Bar>
              <Bar dataKey={overdueKey} stackId="a" fill={OVERDUE_COLOR} radius={[4, 4, 0, 0]}>
                {barData.map((_, i) => (
                  <Cell key={i} fill={OVERDUE_COLOR} fillOpacity={0.85} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
