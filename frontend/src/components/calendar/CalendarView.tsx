import { useState, useCallback, useMemo, useRef, useEffect, type CSSProperties } from 'react';
import { Calendar, type Components, type View, type ViewsProps } from 'react-big-calendar';
import { useTranslation } from 'react-i18next';
import {
  format,
  startOfWeek,
  startOfDay,
  endOfDay,
  startOfMonth,
  endOfMonth,
  addDays,
  differenceInCalendarDays,
  isSameDay,
  isSameMonth,
} from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
import type { Task, TaskStatus } from '../../types';
import { useThemeStore } from '../../store/themeStore';
import { useUpdateTask, useDeleteTask } from '../../hooks/useTasks';
import { useGuideView } from '../../hooks/useGuideView';
import { toast } from '../../store/toastStore';
import { DayBannerContext, CalendarActionsContext } from './CalendarContext';
import {
  EventComponent,
  CustomAgendaView,
  CustomToolbar,
} from './CalendarEvents';
import { DayAllDayBanner } from './DayAllDayBanner';
import { WeekAllDayBanner } from './WeekAllDayBanner';
import { CalendarSidebar, type MonthStats } from './CalendarSidebar';
import {
  type CalendarEvent,
  type CalendarViewType,
  type CalendarSlotSelection,
  type WeekAllDayLayout,
  type WeekAllDaySegment,
  STATUS_ORDER,
  PRIORITY_ORDER,
  localizer,
  MONTH_ROW_MIN_HEIGHT,
  computeMonthWeekHeights,
  getTaskBarStyle,
  getTaskCardInlineStyle,
  toCalendarEvent,
} from './calendarUtils';
// Base react-big-calendar styles followed by design system overrides
import 'react-big-calendar/lib/css/react-big-calendar.css';
import './rbc-overrides.css';
import styles from './CalendarView.module.css';

export type { CalendarEvent, CalendarSlotSelection };

interface CalendarViewProps {
  tasks: Task[];
  onEditTask: (task: Task) => void;
  onCreateFromSlot?: (slot: CalendarSlotSelection) => void;
}

const CALENDAR_COMPONENTS: Components<CalendarEvent, object> = {
  event: EventComponent as Components<CalendarEvent, object>['event'],
  toolbar: CustomToolbar as Components<CalendarEvent, object>['toolbar'],
};

const CALENDAR_VIEWS: ViewsProps<CalendarEvent, object> = {
  month: true,
  week: true,
  day: true,
  agenda: CustomAgendaView as unknown as ViewsProps<CalendarEvent, object> extends Record<string, infer V> ? V : never,
};

const EMPTY_WEEK_LAYOUT: WeekAllDayLayout = {
  days: [],
  segments: [],
  overflowByCol: [],
  rowCount: 0,
};

export default function CalendarView({ tasks, onEditTask, onCreateFromSlot }: CalendarViewProps) {
  const { t, i18n } = useTranslation();
  const { resolvedTheme } = useThemeStore();
  const isDark = resolvedTheme === 'dark';
  const isEn = i18n.language.startsWith('en');
  const currentLocale = isEn ? enUS : vi;

  const [currentDate, setCurrentDate] = useState(new Date());
  const [currentView, setCurrentView] = useState<CalendarViewType>('month');
  useGuideView(currentView);
  const [statusFilter, setStatusFilter] = useState<TaskStatus | null>(null);
  const [inspectedDate, setInspectedDate] = useState<Date | null>(null);
  const [dayAllDayExpanded, setDayAllDayExpanded] = useState(false);

  const today = useMemo(() => new Date(), []);
  const calendarContainerRef = useRef<HTMLDivElement>(null);
  const isSyntheticResizeRef = useRef(false);
  const lastCenteredMonthRef = useRef<string | null>(null);
  const suppressSlotRef = useRef(false);
  const suppressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (suppressTimerRef.current) {
        clearTimeout(suppressTimerRef.current);
      }
    };
  }, []);

  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();
  const { mutate: mutateTask } = updateTask;
  const { mutate: mutateDeleteTask } = deleteTask;

  const handleQuickStatusChange = useCallback(
    (taskId: string, newStatus: TaskStatus) => {
      mutateTask({ id: taskId, payload: { status: newStatus } });
    },
    [mutateTask]
  );

  const handleQuickDeleteTask = useCallback(
    (taskId: string, title: string) => {
      mutateDeleteTask(taskId, {
        onSuccess: () => toast.success(`Đã xoá "${title}"`),
        onError: () => toast.error('Không thể xoá công việc. Vui lòng thử lại.'),
      });
    },
    [mutateDeleteTask]
  );

  const calendarActions = useMemo(
    () => ({
      onChangeStatus: handleQuickStatusChange,
      onDeleteTask: handleQuickDeleteTask,
    }),
    [handleQuickStatusChange, handleQuickDeleteTask]
  );

  const scrollToTime = useMemo(() => new Date(1970, 0, 1, 6, 0, 0), []);

  const events = useMemo<CalendarEvent[]>(() => {
    return tasks.flatMap((task) => {
      const ev = toCalendarEvent(task);
      return ev ? [ev] : [];
    });
  }, [tasks]);

  const filteredEvents = useMemo<CalendarEvent[]>(() => {
    const base = statusFilter ? events.filter((ev) => ev.resource.status === statusFilter) : events;
    return [...base].sort((a, b) => {
      const sDiff =
        (STATUS_ORDER[a.resource.status] ?? 9) - (STATUS_ORDER[b.resource.status] ?? 9);
      if (sDiff !== 0) return sDiff;
      const pDiff =
        (PRIORITY_ORDER[a.resource.priority ?? 'medium'] ?? 1) -
        (PRIORITY_ORDER[b.resource.priority ?? 'medium'] ?? 1);
      if (pDiff !== 0) return pDiff;
      return a.start.getTime() - b.start.getTime();
    });
  }, [events, statusFilter]);

  const gridEvents = useMemo<CalendarEvent[]>(() => {
    if (currentView === 'week' || currentView === 'day') {
      return filteredEvents.filter((ev) => !ev.allDay);
    }
    return filteredEvents;
  }, [currentView, filteredEvents]);

  const weekAllDayLayout = useMemo<WeekAllDayLayout>(() => {
    if (currentView !== 'week') return EMPTY_WEEK_LAYOUT;

    const wStart = startOfDay(startOfWeek(currentDate, { locale: vi }));
    const wEnd = endOfDay(addDays(wStart, 6));
    const days = Array.from({ length: 7 }, (_, i) => addDays(wStart, i));

    const allDayInWeek = filteredEvents
      .filter((ev) => ev.allDay && ev.start <= wEnd && ev.end >= wStart)
      .sort((a, b) => {
        const spanA = differenceInCalendarDays(startOfDay(a.end), startOfDay(a.start));
        const spanB = differenceInCalendarDays(startOfDay(b.end), startOfDay(b.start));
        if (spanB !== spanA) return spanB - spanA;
        return a.start.getTime() - b.start.getTime();
      });

    const MAX_ROWS = 3;
    const occupied = Array.from({ length: MAX_ROWS }, () => Array(7).fill(false));
    const overflowByCol = Array(7).fill(0) as number[];
    const segments: WeekAllDaySegment[] = [];
    const wEndDayStart = startOfDay(wEnd);

    for (const ev of allDayInWeek) {
      const evStart = startOfDay(ev.start);
      const evEnd = startOfDay(ev.end);
      const startCol = Math.max(0, differenceInCalendarDays(evStart, wStart));
      const endCol = Math.min(6, differenceInCalendarDays(evEnd, wStart));
      const continuesPrior = evStart < wStart;
      const continuesAfter = evEnd > wEndDayStart;

      let placedRow = -1;
      for (let r = 0; r < MAX_ROWS; r++) {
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
  }, [currentView, currentDate, filteredEvents]);

  const dayAllDayEvents = useMemo<CalendarEvent[]>(() => {
    if (currentView !== 'day') return [];
    const ds = startOfDay(currentDate);
    const de = endOfDay(currentDate);
    return filteredEvents.filter((ev) => ev.allDay && ev.start <= de && ev.end >= ds);
  }, [currentView, currentDate, filteredEvents]);

  const activeInspectorDate = currentView === 'day' ? currentDate : inspectedDate;

  const inspectedDayEvents = useMemo<CalendarEvent[]>(() => {
    if (!activeInspectorDate) return [];
    const dayStart = startOfDay(activeInspectorDate);
    const dayEnd = endOfDay(activeInspectorDate);
    return filteredEvents
      .filter((ev) => ev.start <= dayEnd && ev.end >= dayStart)
      .sort((a, b) => {
        if (a.allDay !== b.allDay) return a.allDay ? 1 : -1;
        return a.start.getTime() - b.start.getTime();
      });
  }, [filteredEvents, activeInspectorDate]);

  // Single-pass monthly aggregation
  const monthStats = useMemo<MonthStats>(() => {
    const mStart = startOfMonth(currentDate);
    const mEnd = endOfMonth(currentDate);
    const stats: MonthStats = { todo: 0, in_progress: 0, completed: 0, overdue: 0, total: 0 };

    for (const ev of events) {
      if (ev.start <= mEnd && ev.end >= mStart) {
        stats.total += 1;
        const st = ev.resource.status;
        if (st in stats) {
          stats[st] += 1;
        }
      }
    }
    return stats;
  }, [events, currentDate]);

  // Compute per-week row heights: compact (82px) for weeks with <= 2 tasks/day, expanded (up to 5 tasks + "+N") only for busy weeks
  const { monthRowMinHeight, weekRowHeights } = useMemo(() => {
    if (currentView !== 'month') {
      return { monthRowMinHeight: MONTH_ROW_MIN_HEIGHT, weekRowHeights: [] as number[] };
    }
    return computeMonthWeekHeights(currentDate, filteredEvents);
  }, [currentView, currentDate, filteredEvents]);

  // Measure RBC rowLimit using the tallest week, then apply individual per-week heights and center today's date once per month visit
  useEffect(() => {
    if (currentView !== 'month') {
      lastCenteredMonthRef.current = null;
      return;
    }
    const container = calendarContainerRef.current;
    if (!container) return;

    const isExpandedMonth = monthRowMinHeight > MONTH_ROW_MIN_HEIGHT;
    let outerRaf = 0;
    let applyTimer: ReturnType<typeof setTimeout> | null = null;
    let resizeDebounceTimer: ReturnType<typeof setTimeout> | null = null;

    const measureAndApply = () => {
      const rows = Array.from(
        container.querySelectorAll<HTMLElement>('.rbc-month-view .rbc-month-row')
      );
      if (rows[0]) {
        rows[0].style.setProperty('min-height', `${monthRowMinHeight}px`, 'important');
        rows[0].style.setProperty('flex', '0 0 auto', 'important');
      }

      if (outerRaf) cancelAnimationFrame(outerRaf);
      if (applyTimer) clearTimeout(applyTimer);

      outerRaf = requestAnimationFrame(() => {
        isSyntheticResizeRef.current = true;
        window.dispatchEvent(new Event('resize'));
        isSyntheticResizeRef.current = false;

        applyTimer = setTimeout(() => {
          const currentRows = Array.from(
            container.querySelectorAll<HTMLElement>('.rbc-month-view .rbc-month-row')
          );
          currentRows.forEach((rowEl, idx) => {
            const targetH = weekRowHeights[idx] ?? MONTH_ROW_MIN_HEIGHT;
            rowEl.style.setProperty('min-height', `${targetH}px`, 'important');
            rowEl.style.setProperty('flex', isExpandedMonth ? '0 0 auto' : '1 0 auto', 'important');
          });

          const monthKey = format(currentDate, 'yyyy-MM');
          if (isSameMonth(currentDate, today) && lastCenteredMonthRef.current !== monthKey) {
            const nowCell = container.querySelector('.rbc-now');
            if (nowCell instanceof HTMLElement) {
              lastCenteredMonthRef.current = monthKey;
              nowCell.scrollIntoView({ block: 'center', behavior: 'smooth' });
            }
          }
        }, 60);
      });
    };

    measureAndApply();

    const handleWindowResize = () => {
      if (isSyntheticResizeRef.current) return;
      if (resizeDebounceTimer) clearTimeout(resizeDebounceTimer);
      resizeDebounceTimer = setTimeout(measureAndApply, 120);
    };
    window.addEventListener('resize', handleWindowResize);

    return () => {
      window.removeEventListener('resize', handleWindowResize);
      cancelAnimationFrame(outerRaf);
      if (applyTimer) clearTimeout(applyTimer);
      if (resizeDebounceTimer) clearTimeout(resizeDebounceTimer);
    };
  }, [currentView, currentDate, monthRowMinHeight, weekRowHeights, today]);

  const eventPropGetter = useCallback(
    (event: CalendarEvent) => {
      if (currentView === 'agenda') {
        return {
          style: {
            backgroundColor: 'transparent',
            border: 'none',
            boxShadow: 'none',
            padding: '0px',
          },
        };
      }

      const status = event.resource.status;
      const priority = event.resource.priority ?? 'medium';
      const barStyle = getTaskBarStyle(status, priority, isDark);
      const isMultiDay = !isSameDay(event.start, event.end);
      const isLowSingleDay = priority === 'low' && !isMultiDay;

      return {
        className: isLowSingleDay ? styles.eventPriorityLow : undefined,
        style: {
          ...getTaskCardInlineStyle(barStyle, priority, status, isMultiDay),
          borderRadius: '5px',
          padding: currentView === 'month' ? '0px 4px' : '0px',
          overflow: 'hidden',
        },
      };
    },
    [currentView, isDark]
  );

  const handleSelectEvent = useCallback(
    (event: CalendarEvent) => {
      onEditTask(event.resource);
    },
    [onEditTask]
  );

  const handleSelectSlot = useCallback(
    (slotInfo: { start: Date; end: Date; slots: Date[] }) => {
      if (suppressSlotRef.current) {
        suppressSlotRef.current = false;
        return;
      }
      if (!onCreateFromSlot) return;
      const startDate = format(slotInfo.start, 'yyyy-MM-dd');
      if (currentView === 'month') {
        const lastSlot = slotInfo.slots[slotInfo.slots.length - 1] ?? slotInfo.start;
        onCreateFromSlot({
          startDate,
          dueDate: format(lastSlot, 'yyyy-MM-dd'),
          startTime: null,
          endTime: null,
        });
        return;
      }

      onCreateFromSlot({
        startDate,
        dueDate: format(slotInfo.end, 'yyyy-MM-dd'),
        startTime: format(slotInfo.start, 'HH:mm'),
        endTime: format(slotInfo.end, 'HH:mm'),
      });
    },
    [currentView, onCreateFromSlot]
  );

  const handleNavigate = useCallback((date: Date) => {
    setCurrentDate(date);
    setInspectedDate(null);
    setDayAllDayExpanded(false);
  }, []);

  const handleViewChange = useCallback((view: View) => {
    setCurrentView(view as CalendarViewType);
    setInspectedDate(null);
    setDayAllDayExpanded(false);
  }, []);

  const handleDrillDown = useCallback((date: Date) => {
    setCurrentDate(date);
    setCurrentView('day');
    setInspectedDate(null);
    setDayAllDayExpanded(false);
  }, []);

  const handleShowMore = useCallback((_events: CalendarEvent[], date: Date) => {
    suppressSlotRef.current = true;
    if (suppressTimerRef.current) {
      clearTimeout(suppressTimerRef.current);
    }
    suppressTimerRef.current = setTimeout(() => {
      suppressSlotRef.current = false;
      suppressTimerRef.current = null;
    }, 150);
    setInspectedDate(date);
  }, []);

  const handleToggleDayExpanded = useCallback(() => {
    setDayAllDayExpanded((v) => !v);
  }, []);

  const handleToggleInspectDate = useCallback((date: Date) => {
    setInspectedDate((prev) => (prev && isSameDay(prev, date) ? null : date));
  }, []);

  const handleCloseInspector = useCallback(() => {
    setInspectedDate(null);
  }, []);

  const handleToggleStatusFilter = useCallback((status: TaskStatus) => {
    setStatusFilter((prev) => (prev === status ? null : status));
  }, []);

  const handleClearStatusFilter = useCallback(() => {
    setStatusFilter(null);
  }, []);

  const calendarMessages = useMemo(
    () => ({
      noEventsInRange: t('calendar.no_events'),
      showMore: (total: number) => `+${total}`,
      date: t('calendar.col_date'),
      time: t('calendar.col_time'),
      event: t('calendar.col_event'),
      allDay: t('calendar.all_day'),
    }),
    [t]
  );

  const calendarFormats = useMemo(
    () => ({
      monthHeaderFormat: (date: Date) => format(date, 'MMMM yyyy', { locale: currentLocale }),
      weekdayFormat: (date: Date) => format(date, 'EEE', { locale: currentLocale }),
      dayFormat: (date: Date) => format(date, 'dd EEE', { locale: currentLocale }),
      dayHeaderFormat: (date: Date) => format(date, 'EEEE, dd/MM/yyyy', { locale: currentLocale }),
      dayRangeHeaderFormat: ({ start, end }: { start: Date; end: Date }) =>
        `${format(start, 'dd/MM', { locale: currentLocale })} – ${format(end, 'dd/MM/yyyy', { locale: currentLocale })}`,
      agendaDateFormat: (date: Date) => format(date, 'dd/MM/yyyy', { locale: currentLocale }),
      agendaTimeFormat: (date: Date, culture?: string, loc?: typeof localizer) =>
        loc?.format(date, 'HH:mm', culture) ?? format(date, 'HH:mm'),
      agendaTimeRangeFormat: (
        { start, end }: { start: Date; end: Date },
        culture?: string,
        loc?: typeof localizer
      ) =>
        `${loc?.format(start, 'HH:mm', culture) ?? format(start, 'HH:mm')} – ${loc?.format(end, 'HH:mm', culture) ?? format(end, 'HH:mm')}`,
    }),
    [currentLocale]
  );

  const bannerElement = useMemo(() => {
    if (currentView === 'day') {
      return (
        <DayAllDayBanner
          currentDate={currentDate}
          events={dayAllDayEvents}
          expanded={dayAllDayExpanded}
          isDark={isDark}
          isEn={isEn}
          onToggleExpanded={handleToggleDayExpanded}
          onEditTask={onEditTask}
          onChangeStatus={handleQuickStatusChange}
          onDeleteTask={handleQuickDeleteTask}
        />
      );
    }
    if (currentView === 'week') {
      return (
        <WeekAllDayBanner
          layout={weekAllDayLayout}
          currentLocale={currentLocale}
          inspectedDate={inspectedDate}
          isDark={isDark}
          isEn={isEn}
          onSelectDay={handleDrillDown}
          onToggleInspectDate={handleToggleInspectDate}
          onEditTask={onEditTask}
          onChangeStatus={handleQuickStatusChange}
          onDeleteTask={handleQuickDeleteTask}
        />
      );
    }
    return null;
  }, [
    currentView,
    currentDate,
    dayAllDayEvents,
    dayAllDayExpanded,
    weekAllDayLayout,
    currentLocale,
    inspectedDate,
    isDark,
    isEn,
    handleToggleDayExpanded,
    handleDrillDown,
    handleToggleInspectDate,
    onEditTask,
    handleQuickStatusChange,
    handleQuickDeleteTask,
  ]);

  return (
    <div className={styles.calendarWrapper}>
      <div
        ref={calendarContainerRef}
        className={`${styles.calendarContainer} ${
          currentView === 'day' || currentView === 'week' ? styles.dayViewActive : ''
        }`}
        style={{ '--cal-month-row-min-height': `${monthRowMinHeight}px` } as CSSProperties}
        onMouseDownCapture={(e) => {
          const target = e.target as HTMLElement | null;
          suppressSlotRef.current = Boolean(
            target?.closest('.rbc-show-more, .rbc-event, .rbc-date-cell button, .rbc-date-cell a')
          );
        }}
      >
        <CalendarActionsContext.Provider value={calendarActions}>
          <DayBannerContext.Provider value={bannerElement}>
            <Calendar
              localizer={localizer}
              events={gridEvents}
              date={currentDate}
              view={currentView}
              onNavigate={handleNavigate}
              onView={handleViewChange}
              onDrillDown={handleDrillDown}
              onSelectEvent={handleSelectEvent}
              onSelectSlot={handleSelectSlot}
              onShowMore={handleShowMore}
              eventPropGetter={eventPropGetter}
              components={CALENDAR_COMPONENTS}
              views={CALENDAR_VIEWS}
              messages={calendarMessages}
              formats={calendarFormats}
              popup={false}
              selectable={Boolean(onCreateFromSlot)}
              dayLayoutAlgorithm="no-overlap"
              scrollToTime={scrollToTime}
              style={{ height: '100%' }}
            />
          </DayBannerContext.Provider>
        </CalendarActionsContext.Provider>
      </div>

      <CalendarSidebar
        activeInspectorDate={activeInspectorDate}
        currentView={currentView}
        currentDate={currentDate}
        inspectedDayEvents={inspectedDayEvents}
        monthStats={monthStats}
        statusFilter={statusFilter}
        isDark={isDark}
        isEn={isEn}
        onCloseInspector={handleCloseInspector}
        onToggleStatusFilter={handleToggleStatusFilter}
        onClearStatusFilter={handleClearStatusFilter}
        onEditTask={onEditTask}
        onChangeStatus={handleQuickStatusChange}
        onDeleteTask={handleQuickDeleteTask}
      />
    </div>
  );
}
