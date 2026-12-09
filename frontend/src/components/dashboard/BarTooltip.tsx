import styles from '../../pages/DashboardPage.module.css';

interface BarTooltipProps {
  active?: boolean;
  payload?: { name: string; value: number; color: string }[];
  label?: string;
}

export function BarTooltip({ active, payload, label }: BarTooltipProps) {
  if (!active || !payload?.length) return null;
  const total = payload.reduce((s, p) => s + (p.value ?? 0), 0);
  return (
    <div className={styles.chartTooltip}>
      <p className={styles.tooltipLabel}>{label}</p>
      {payload.map((p) => (
        <div key={p.name} className={styles.tooltipRow}>
          <span className={styles.tooltipDot} style={{ background: p.color }} />
          <span style={{ flex: 1 }}>{p.name}</span>
          <strong>{p.value}</strong>
        </div>
      ))}
      {payload.length > 1 && (
        <div className={styles.tooltipRow} style={{ borderTop: '1px solid var(--color-border)', marginTop: 4, paddingTop: 4 }}>
          <span style={{ flex: 1 }}>Total</span>
          <strong>{total}</strong>
        </div>
      )}
    </div>
  );
}
