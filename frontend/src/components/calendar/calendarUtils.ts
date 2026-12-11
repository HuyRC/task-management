import type { CSSProperties } from 'react';
import { dateFnsLocalizer, type DayLayoutFunction } from 'react-big-calendar';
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
  addDays,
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
  monthOverflowCount?: number;
}

export const MOBILE_WEEK_EVENT_WIDTH = 112;
const MOBILE_WEEK_EVENT_GAP = 4;
const MOBILE_WEEK_MIN_EVENT_MS = 30 * 60 * 1000;

export function getMobileWeekTimedLanes(events: CalendarEvent[]) {
  const orderedEvents = [...events].sort((a, b) =>
    a.start.getTime() - b.start.getTime() || b.end.getTime() - a.end.getTime()
  );
  const laneEndTimes: number[] = [];
  const placements = orderedEvents.map((event) => {
    const startTime = event.start.getTime();
    const freeLane = laneEndTimes.findIndex((endTime) => endTime <= startTime);
    const lane = freeLane === -1 ? laneEndTimes.length : freeLane;
    // Short events still need room for a readable title in the time grid.
    laneEndTimes[lane] = Math.max(event.end.getTime(), startTime + MOBILE_WEEK_MIN_EVENT_MS);
    return { event, lane };
  });
  return { placements, laneCount: laneEndTimes.length };
}

export function getMobileWeekDayWidth(laneCount: number): number {
  return laneCount * MOBILE_WEEK_EVENT_WIDTH + Math.max(0, laneCount - 1) * MOBILE_WEEK_EVENT_GAP;
}

export const layoutMobileWeekTimedEvents: DayLayoutFunction<CalendarEvent> = ({ events, slotMetrics }) =>
  getMobileWeekTimedLanes(events).placements.map(({ event, lane }) => {
    const { top, height }: { top: number; height: number } = slotMetrics.getRange(event.start, event.end);
    const style = {
      top,
      height: `max(20px, calc(${height}% - 2px))`,
      width: `${MOBILE_WEEK_EVENT_WIDTH}px`,
      xOffset: `${lane * (MOBILE_WEEK_EVENT_WIDTH + MOBILE_WEEK_EVENT_GAP)}px`,
    };
    return { event, style };
  });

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

export function buildWeekAllDayLayout(currentDate: Date, events: CalendarEvent[]): WeekAllDayLayout {
  const weekStart = startOfDay(startOfWeek(currentDate, { locale: vi }));
  const weekEnd = endOfDay(addDays(weekStart, 6));
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  const allDayInWeek = events
    .filter((ev) => ev.allDay && ev.start <= weekEnd && ev.end >= weekStart)
    .sort((a, b) => {
      const spanA = differenceInCalendarDays(startOfDay(a.end), startOfDay(a.start));
      const spanB = differenceInCalendarDays(startOfDay(b.end), startOfDay(b.start));
      if (spanB !== spanA) return spanB - spanA;
      return a.start.getTime() - b.start.getTime();
    });

  const maxRows = 3;
  const occupied = Array.from({ length: maxRows }, () => Array(7).fill(false));
  const overflowByCol = Array(7).fill(0) as number[];
  const segments: WeekAllDaySegment[] = [];
  const lastDayStart = startOfDay(weekEnd);

  for (const ev of allDayInWeek) {
    const evStart = startOfDay(ev.start);
    const evEnd = startOfDay(ev.end);
    const startCol = Math.max(0, differenceInCalendarDays(evStart, weekStart));
    const endCol = Math.min(6, differenceInCalendarDays(evEnd, weekStart));
    const continuesPrior = evStart < weekStart;
    const continuesAfter = evEnd > lastDayStart;

    let placedRow = -1;
    for (let r = 0; r < maxRows; r++) {
      let free = true;
      for (let c = startCol; c <= endCol; c++) {
        if (occupied[r][c]) {
          free = false;
          break;
        }
      }
      if (free) {
        placedRow = r;
        for (let c = startCol; c <= endCol; c++) {
          occupied[r][c] = true;
        }
        break;
      }
    }

    if (placedRow !== -1) {
      segments.push({
        ev,
        row: placedRow,
        startCol,
        span: endCol - startCol + 1,
        continuesPrior,
        continuesAfter,
      });
    } else {
      for (let c = startCol; c <= endCol; c++) {
        overflowByCol[c] += 1;
      }
    }
  }

  const rowCount = segments.reduce((max, s) => Math.max(max, s.row + 1), 0);
  return { days, segments, overflowByCol, rowCount };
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

export const MOBILE_MONTH_EVENT_HEIGHT = 26;
const MAX_VISIBLE_MONTH_TASKS = 5;

/** Group only the visible date range, keeping the caller's event order. */
export function groupCalendarEventsByDay(events: CalendarEvent[], firstDay: Date, lastDay: Date) {
  const rangeStart = startOfDay(firstDay);
  const rangeEnd = endOfDay(lastDay);
  const dayCount = differenceInCalendarDays(rangeEnd, rangeStart) + 1;
  const days = Array.from({ length: dayCount }, () => [] as CalendarEvent[]);

  for (const event of events) {
    if (event.end < rangeStart || event.start > rangeEnd) continue;
    const firstIndex = Math.max(0, differenceInCalendarDays(event.start, rangeStart));
    const lastIndex = Math.min(days.length - 1, differenceInCalendarDays(event.end, rangeStart));
    for (let index = firstIndex; index <= lastIndex; index += 1) {
      days[index].push(event);
    }
  }
  return days;
}

export function buildMonthGridEvents(currentDate: Date, events: CalendarEvent[]): CalendarEvent[] {
  const firstDay = startOfWeek(startOfMonth(currentDate), { locale: vi });
  const lastDay = endOfWeek(endOfMonth(currentDate), { locale: vi });
  const visibleDays = new Map<CalendarEvent, Date[]>();
  const overflowEvents: CalendarEvent[] = [];

  groupCalendarEventsByDay(events, firstDay, lastDay).forEach((dayEvents, index) => {
    if (dayEvents.length === 0) return;
    const day = addDays(firstDay, index);
    for (const event of dayEvents.slice(0, MAX_VISIBLE_MONTH_TASKS)) {
      const dates = visibleDays.get(event) ?? [];
      dates.push(day);
      visibleDays.set(event, dates);
    }

    const firstHiddenEvent = dayEvents[MAX_VISIBLE_MONTH_TASKS];
    if (firstHiddenEvent) {
      const count = dayEvents.length - MAX_VISIBLE_MONTH_TASKS;
      const dayEnd = endOfDay(day);
      overflowEvents.push({
        id: `month-overflow-${format(day, 'yyyy-MM-dd')}`,
        title: `+${count}`,
        start: dayEnd,
        end: dayEnd,
        resource: firstHiddenEvent.resource,
        allDay: false,
        monthOverflowCount: count,
      });
    }
  });

  // Keep each run of visible days together so multi-day tasks still span columns.
  const visibleEvents = Array.from(visibleDays).flatMap(([event, dates]) => {
    const segments: CalendarEvent[] = [];
    let segmentStart = dates[0];
    for (let i = 0; i < dates.length; i += 1) {
      const nextDay = dates[i + 1];
      if (nextDay && differenceInCalendarDays(nextDay, dates[i]) === 1) continue;

      const start = event.start > segmentStart ? event.start : segmentStart;
      const lastVisibleTime = endOfDay(dates[i]);
      const end = event.end < lastVisibleTime ? event.end : lastVisibleTime;
      segments.push(start === event.start && end === event.end ? event : {
        ...event,
        id: `${event.id}-month-${format(segmentStart, 'yyyy-MM-dd')}`,
        start,
        end,
      });
      segmentStart = nextDay;
    }
    return segments;
  });

  return [...visibleEvents, ...overflowEvents];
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
