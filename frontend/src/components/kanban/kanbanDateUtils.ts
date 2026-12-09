export type KanbanScope = 'week' | 'month';

export interface KanbanDateRange {
  start: string; // YYYY-MM-DD
  end: string;   // YYYY-MM-DD
}

/**
 * Formats date into local YYYY-MM-DD string, avoiding UTC timezone drift.
 */
function toDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Calculates start (Monday) and end (Sunday) dates for a given week offset.
 */
export function getWeekRange(offset: number): KanbanDateRange {
  const now = new Date();
  const day = now.getDay(); // 0=Sun…6=Sat
  const diffToMon = (day === 0 ? -6 : 1 - day);
  const mon = new Date(now);
  mon.setDate(now.getDate() + diffToMon + offset * 7);
  mon.setHours(0, 0, 0, 0);
  const sun = new Date(mon);
  sun.setDate(mon.getDate() + 6);
  return { start: toDateStr(mon), end: toDateStr(sun) };
}

/**
 * Calculates first and last dates for a given month offset.
 */
export function getMonthRange(offset: number): KanbanDateRange {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + offset;
  const start = new Date(y, m, 1);
  const end = new Date(y, m + 1, 0);
  return { start: toDateStr(start), end: toDateStr(end) };
}

/** Human-readable label */
export function buildLabel(scope: KanbanScope, range: KanbanDateRange, locale: string): string {
  if (scope === 'week') {
    const s = new Date(range.start + 'T12:00:00');
    const e = new Date(range.end + 'T12:00:00');
    const sLabel = s.toLocaleDateString(locale, { day: '2-digit', month: 'short' });
    const eLabel = e.toLocaleDateString(locale, { day: '2-digit', month: 'short', year: 'numeric' });
    return `${sLabel} – ${eLabel}`;
  }

  // month
  const d = new Date(range.start + 'T12:00:00');
  return d.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
}
