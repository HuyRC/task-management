import MaterialIcon, { type MaterialIconName } from '../common/MaterialIcon';
import { useId, type ReactNode } from 'react';
import styles from '../../pages/DashboardPage.module.css';

interface DashboardChart {
  title: string;
  summary: string;
  icon: MaterialIconName;
  content: ReactNode;
}

interface DashboardChartAccordionProps {
  heading: string;
  charts: Record<string, DashboardChart>;
  openChart: string | null;
  onToggle: (id: string) => void;
}

export function DashboardChartAccordion({ heading, charts, openChart, onToggle }: DashboardChartAccordionProps) {
  const chartHeadingId = useId();

  return (
    <section className={styles.chartAccordion} aria-labelledby={chartHeadingId}>
      <h2 id={chartHeadingId} className={styles.chartOverviewTitle}>{heading}</h2>
      {Object.entries(charts).map(([id, chart]) => {
        const isOpen = openChart === id;
        const panelId = `${chartHeadingId}-${id}`;
        return (
          <div key={id} className={styles.chartAccordionItem}>
            <button
              type="button"
              className={styles.chartAccordionButton}
              aria-expanded={isOpen}
              aria-controls={panelId}
              onClick={() => onToggle(id)}
            >
              <span className={styles.chartAccordionIcon} aria-hidden="true">
                <MaterialIcon icon={chart.icon} size={18} />
              </span>
              <span className={styles.chartAccordionText}>
                <span className={styles.chartTitle}>{chart.title}</span>
                <span className={styles.chartSubtitle}>{chart.summary}</span>
              </span>
              <MaterialIcon icon="ExpandMore" size={16} className={styles.chartAccordionChevron} />
            </button>
            <div id={panelId} className={styles.chartAccordionPanel} hidden={!isOpen}>
              {isOpen && chart.content}
            </div>
          </div>
        );
      })}
    </section>
  );
}
