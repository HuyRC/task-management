import MaterialIcon from '../common/MaterialIcon';
import { useTranslation } from 'react-i18next';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts';
import { THROUGHPUT_COLOR } from './dashboardConstants';
import { BarTooltip } from './BarTooltip';
import styles from '../../pages/DashboardPage.module.css';

interface ThroughputBarChartProps {
  isLoading: boolean;
  throughputData: Record<string, string | number>[];
}

export function ThroughputBarChart({ isLoading, throughputData }: ThroughputBarChartProps) {
  const { t } = useTranslation();
  const completedKey = t('dashboard.completed');

  return (
    <div className={styles.chartCard}>
      <div className={styles.chartHeader}>
        <div>
          <p className={styles.chartTitle}>{t('dashboard.chart_throughput_title')}</p>
          <p className={styles.chartSubtitle}>{t('dashboard.chart_throughput_sub')}</p>
        </div>
      </div>
      {isLoading ? (
        <div className={`${styles.skeletonBlock} ${styles.barChartPlot}`} />
      ) : throughputData.every((d) => Number(d[completedKey]) === 0) ? (
        <div className={`${styles.emptyState} ${styles.barChartPlot}`}>
          <MaterialIcon icon="ShowChart" size={28} />
          <p>{t('dashboard.no_data')}</p>
        </div>
      ) : (
        <div className={styles.barChartPlot}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={throughputData} margin={{ top: 4, right: 8, left: -12, bottom: 0 }} barCategoryGap="28%">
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
              <Bar dataKey={completedKey} fill={THROUGHPUT_COLOR} fillOpacity={0.85} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
