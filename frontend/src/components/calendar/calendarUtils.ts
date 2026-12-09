import type { CSSProperties } from 'react';
import { dateFnsLocalizer } from 'react-big-calendar';
import {
  format,
  parse,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  getDay,
  parseISO,
  startOfDay,
  endOfDay,
  setHours,
  setMinutes,
  isSameDay,
  differenceInCalendarDays,
} from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
import type { Task, TaskStatus } from '../../types';
import { STATUS_BAR_STYLES, type StatusBarStyle } from '../../constants/statusColors';
export { STATUS_BAR_STYLES, type StatusBarStyle };

// --- Localizer Configuration ---
const locales = { vi, en: enUS };

export const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek: (date: Date) => startOfWeek(date, { locale: vi }),
  getDay,
  locales,
});

// --- Types ---
export interface CalendarEvent {
  id: string;
  title: string;
  start: Date;
  end: Date;
  resource: Task;
  allDay: boolean;
}

export type CalendarViewType = 'month' | 'week' | 'day' | 'agenda';

export interface CalendarSlotSelection {
  startDate: string;
  dueDate: string;
  startTime: string | null;
  endTime: string | null;
}

export interface WeekAllDaySegment {
  ev: CalendarEvent;
  row: number;
  startCol: number;
  span: number;
  continuesPrior: boolean;
  continuesAfter: boolean;
}

export interface WeekAllDayLayout {
  days: Date[];
  segments: WeekAllDaySegment[];
  overflowByCol: number[];
  rowCount: number;
}

// --- Design Tokens & Ordering ---
export const STATUS_LIST: readonly TaskStatus[] = ['todo', 'in_progress', 'completed', 'overdue'];

export const STATUS_ORDER: Record<string, number> = {
  overdue: 0,
  in_progress: 1,
  todo: 2,
  completed: 3,
};

export const PRIORITY_ORDER: Record<string, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

export const PRIORITY_CONFIG: Record<string, { color: string; labelKey: string; emoji: string }> = {
  high: {
    color: '#ef4444',
    labelKey: 'priority.high',
    emoji: '🔴',
  },
  medium: {
    color: '#f59e0b',
    labelKey: 'priority.medium',
    emoji: '🟡',
  },
  low: {
    color: '#64748b',
    labelKey: 'priority.low',
    emoji: '⚪',
  },
};

// Dark theme event badge colors (28-34% saturated bg, ~40% outer border, near-white tinted text)
export const DARK_STATUS_BAR_STYLES: Record<string, StatusBarStyle> = {
  todo: {
    bg: 'rgba(56, 189, 248, 0.28)',
    border: 'rgba(56, 189, 248, 0.42)',
    text: '#f0f9ff',
    dot: '#38bdf8',
  },
  in_progress: {
    bg: 'rgba(251, 146, 60, 0.28)',
    border: 'rgba(251, 146, 60, 0.42)',
    text: '#fff7ed',
    dot: '#fb923c',
  },
  completed: {
    bg: 'rgba(52, 211, 153, 0.26)',
    border: 'rgba(52, 211, 153, 0.4)',
    text: '#ecfdf5',
    dot: '#34d399',
  },
  overdue: {
    bg: 'rgba(244, 63, 94, 0.34)',
    border: 'rgba(251, 113, 133, 0.48)',
    text: '#fff1f2',
    dot: '#fb7185',
  },
};

// Modern muted-rich filled styles for High priority
export const HIGH_STATUS_BAR_STYLES: Record<string, StatusBarStyle> = {
  todo: {
    bg: '#2596d8',
    border: '#1a82bf',
    text: '#ffffff',
    dot: '#e0f2fe',
  },
  in_progress: {
    bg: '#eb7d34',
    border: '#d46a24',
    text: '#ffffff',
    dot: '#ffedd5',
  },
  completed: {
    bg: '#23a876',
    border: '#198f63',
    text: '#ffffff',
    dot: '#d1fae5',
  },
  overdue: {
    bg: '#e5536b',
    border: '#cf3e56',
    text: '#ffffff',
    dot: '#ffe4e6',
  },
};

// Agenda view badge colors
export const AGENDA_STATUS_STYLES: Record<string, StatusBarStyle> = {
  todo: {
    bg: '#dbeafe',
    border: '#93c5fd',
    text: '#1e3a8a',
    dot: '#2563eb',
  },
  in_progress: {
    bg: '#ffedd5',
    border: '#fdba74',
    text: '#7c2d12',
    dot: '#ea580c',
  },
  completed: {
    bg: '#d1fae5',
    border: '#6ee7b7',
    text: '#064e3b',
    dot: '#059669',
  },
  overdue: {
    bg: '#fecdd3',
    border: '#fda4af',
    text: '#881337',
    dot: '#e11d48',
  },
};

/** Resolve the status/priority color palette for light/dark themes and agenda view. */
export function getTaskBarStyle(
  status: string,
  priority: string | null | undefined,
  isDark: boolean,
  variant: 'default' | 'agenda' = 'default'
): StatusBarStyle {
  if (priority === 'high') {
    return HIGH_STATUS_BAR_STYLES[status] ?? HIGH_STATUS_BAR_STYLES.todo;
  }
  if (isDark) {
    return DARK_STATUS_BAR_STYLES[status] ?? DARK_STATUS_BAR_STYLES.todo;
  }
  if (variant === 'agenda') {
    return AGENDA_STATUS_STYLES[status] ?? AGENDA_STATUS_STYLES.todo;
  }
  return STATUS_BAR_STYLES[status] ?? STATUS_BAR_STYLES.todo;
}

export const MONTH_ROW_MIN_HEIGHT = 82;
const MONTH_ROW_HEADER_OFFSET = 26;
const MONTH_EVENT_SLOT_HEIGHT = 23;
const MAX_VISIBLE_MONTH_TASKS = 5;

/**
 * Computes per-week row heights for month view: compact (82px) for weeks with <= 2 tasks/day,
 * and expanded (up to 5 visible tasks + "+N") for busier weeks.
 */
export function computeMonthWeekHeights(
  currentDate: Date,
  events: CalendarEvent[]
): { monthRowMinHeight: number; weekRowHeights: number[] } {
  const mStart = startOfWeek(startOfMonth(currentDate), { locale: vi });
  const mEnd = endOfWeek(endOfMonth(currentDate), { locale: vi });
  const totalDays = Math.max(7, differenceInCalendarDays(mEnd, mStart) + 1);
  const dayCounts = new Int16Array(totalDays);

  for (const ev of events) {
    if (ev.end < mStart || ev.start > mEnd) continue;
    const firstIdx = Math.max(0, differenceInCalendarDays(startOfDay(ev.start), mStart));
    const lastIdx = Math.min(totalDays - 1, differenceInCalendarDays(startOfDay(ev.end), mStart));
    for (let i = firstIdx; i <= lastIdx; i++) {
      dayCounts[i] += 1;
    }
  }

  const weekCount = Math.ceil(totalDays / 7);
  const weekRowHeights: number[] = [];
  let monthRowMinHeight = MONTH_ROW_MIN_HEIGHT;

  for (let w = 0; w < weekCount; w++) {
    let maxInWeek = 0;
    const base = w * 7;
    for (let d = 0; d < 7 && base + d < totalDays; d++) {
      if (dayCounts[base + d] > maxInWeek) {
        maxInWeek = dayCounts[base + d];
      }
    }
    const slots = maxInWeek > MAX_VISIBLE_MONTH_TASKS ? MAX_VISIBLE_MONTH_TASKS + 1 : maxInWeek;
    const height =
      maxInWeek <= 2
        ? MONTH_ROW_MIN_HEIGHT
        : MONTH_ROW_HEADER_OFFSET + slots * MONTH_EVENT_SLOT_HEIGHT;
    weekRowHeights.push(height);
    if (height > monthRowMinHeight) monthRowMinHeight = height;
  }

  return { monthRowMinHeight, weekRowHeights };
}

/** Build shared inline card styling for month cells, all-day banners, and sidebar cards. */
export function getTaskCardInlineStyle(
  barStyle: StatusBarStyle,
  priority: string | null | undefined,
  status: string,
  isMultiDay = false
): CSSProperties {
  const isLowSingle = priority === 'low' && !isMultiDay;
  return {
    backgroundColor: isLowSingle
      ? `color-mix(in srgb, ${barStyle.dot} 14%, var(--color-surface, #ffffff))`
      : barStyle.bg,
    border: `1px solid ${isLowSingle ? `color-mix(in srgb, ${barStyle.dot} 48%, transparent)` : barStyle.border}`,
    borderLeft: `4px solid ${barStyle.dot}`,
    color: barStyle.text,
    opacity: status === 'completed' ? 0.68 : 1,
    boxShadow:
      priority === 'high'
        ? '0 2px 5px rgba(15, 23, 42, 0.16)'
        : '0 1px 2px rgba(15, 23, 42, 0.08)',
  };
}

/** Convert a Task domain object into a react-big-calendar event, promoting multi-day or >= 8h tasks to allDay. */
export function toCalendarEvent(task: Task): CalendarEvent | null {
  const startRaw = task.start_date;
  const endRaw = task.due_date;

  if (!startRaw && !endRaw) return null;

  const baseStart = startRaw ? parseISO(startRaw) : parseISO(endRaw!);
  const baseEnd = endRaw ? parseISO(endRaw) : parseISO(startRaw!);

  if (task.start_time) {
    const [sh, sm] = task.start_time.split(':').map(Number);
    const startDate = setMinutes(setHours(baseStart, sh), sm);

    let endDate: Date;
    if (task.end_time) {
      const [eh, em] = task.end_time.split(':').map(Number);
      endDate = setMinutes(setHours(baseEnd, eh), em);
    } else {
      endDate = startDate;
    }

    const durationMs = endDate.getTime() - startDate.getTime();
    const isLongOrMultiDay = !isSameDay(startDate, endDate) || durationMs >= 8 * 60 * 60 * 1000;

    if (isLongOrMultiDay) {
      return {
        id: task.id,
        title: task.title,
        start: startOfDay(baseStart),
        end: endOfDay(baseEnd),
        resource: task,
        allDay: true,
      };
    }

    return {
      id: task.id,
      title: task.title,
      start: startDate,
      end: endDate,
      resource: task,
      allDay: false,
    };
  }

  return {
    id: task.id,
    title: task.title,
    start: startOfDay(baseStart),
    end: endOfDay(baseEnd),
    resource: task,
    allDay: true,
  };
}
