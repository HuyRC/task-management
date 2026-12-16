import { useId, type ReactNode } from 'react';
import styles from '../../pages/DashboardPage.module.css';

interface DashboardChart {
  title: string;
  summary: string;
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
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M5 19v-5m7 5V5m7 14V9" />
                </svg>
              </span>
              <span className={styles.chartAccordionText}>
                <span className={styles.chartTitle}>{chart.title}</span>
                <span className={styles.chartSubtitle}>{chart.summary}</span>
              </span>
              <svg className={styles.chartAccordionChevron} aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="m6 9 6 6 6-6" />
              </svg>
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
