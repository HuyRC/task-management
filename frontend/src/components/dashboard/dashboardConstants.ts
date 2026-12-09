import { STATUS_BAR_STYLES } from '../../constants/statusColors';

export const STATUS_COLORS: Record<string, string> = {
  completed: STATUS_BAR_STYLES.completed.dot,
  todo: STATUS_BAR_STYLES.todo.dot,
  in_progress: STATUS_BAR_STYLES.in_progress.dot,
  overdue: STATUS_BAR_STYLES.overdue.dot,
};

export const COMPLETED_COLOR = STATUS_COLORS.completed;
export const OVERDUE_COLOR = STATUS_COLORS.overdue;
export const OPEN_COLOR = STATUS_COLORS.todo;
export const ONE_OFF_COLOR = STATUS_COLORS.in_progress;
export const THROUGHPUT_COLOR = '#0284c7';

export function shareLabel(done: number, total: number): string {
  if (total <= 0) return '—';
  return `${Math.round((done / total) * 100)}%`;
}

export function shortWeekLabel(iso: string): string {
  // "2026-W33" -> "W33"
  return iso.replace(/^\d{4}-/, '');
}
