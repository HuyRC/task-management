import { useState, useCallback, useMemo, useRef, useEffect, useId, type CSSProperties } from 'react';
import { Calendar, type Components, type View, type ViewsProps } from 'react-big-calendar';
import { useTranslation } from 'react-i18next';
import {
  format,
  startOfDay,
  endOfDay,
  startOfMonth,
  endOfMonth,
  isSameDay,
  isSameMonth,
} from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
import type { Task, TaskStatus } from '../../types';
import { useThemeStore } from '../../store/themeStore';
import { useUpdateTask, useDeleteTask } from '../../hooks/useTasks';
import { useGuideView } from '../../hooks/useGuideView';
import { toast } from '../../store/toastStore';
import { DayBannerContext, CalendarActionsContext, CalendarToolbarContext } from './CalendarContext';
import {
  EventComponent,
  CustomAgendaView,
  CustomToolbar,
} from './CalendarEvents';
import { DayAllDayBanner } from './DayAllDayBanner';
import { WeekAllDayBanner } from './WeekAllDayBanner';
import { CalendarSidebar, type MonthStats } from './CalendarSidebar';
import { CalendarMobileSidebar } from './CalendarMobileSidebar';
import {
  type CalendarEvent,
  type CalendarViewType,
  type CalendarSlotSelection,
  type WeekAllDayLayout,
  STATUS_ORDER,
  PRIORITY_ORDER,
  localizer,
  MOBILE_MONTH_EVENT_HEIGHT,
  buildMonthGridEvents,
  buildWeekAllDayLayout,
  groupCalendarEventsByDay,
  getTaskBarStyle,
  getTaskCardInlineStyle,
  getMobileWeekDayWidth,
  getMobileWeekTimedLanes,
  layoutMobileWeekTimedEvents,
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
  isMobile: boolean;
}

type SidebarMode = 'filters' | 'day';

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

export default function CalendarView({ tasks, onEditTask, onCreateFromSlot, isMobile }: CalendarViewProps) {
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
  const [sidebarMode, setSidebarMode] = useState<SidebarMode | null>(null);
  const [isSidebarClosing, setIsSidebarClosing] = useState(false);
  const [mobileWeekToolbar, setMobileWeekToolbar] = useState<HTMLDivElement | null>(null);
  const isMobileWeek = isMobile && currentView === 'week';

  const today = useMemo(() => new Date(), []);
  const sidebarId = useId();
  const sidebarRef = useRef<HTMLDialogElement>(null);
  const sidebarTriggerRef = useRef<HTMLButtonElement>(null);
  const calendarContainerRef = useRef<HTMLDivElement>(null);
  const lastCenteredMonthRef = useRef<string | null>(null);
  const suppressSlotRef = useRef(false);
  const suppressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const attachMobileSidebar = useCallback((dialog: HTMLDialogElement | null) => {
    sidebarRef.current = dialog;
    if (!dialog) {
      setSidebarMode(null);
      setIsSidebarClosing(false);
    }
  }, []);

  const positionMobileSidebar = useCallback(() => {
    const sidebar = sidebarRef.current;
    const trigger = sidebarTriggerRef.current;
    if (sidebar && trigger) {
      const top = Math.ceil(trigger.getBoundingClientRect().bottom);
      sidebar.style.setProperty('--calendar-sidebar-top', `${top}px`);
    }
  }, []);

  useEffect(() => {
    if (!isMobile || sidebarMode === null) return;
    window.addEventListener('resize', positionMobileSidebar);
    return () => window.removeEventListener('resize', positionMobileSidebar);
  }, [isMobile, sidebarMode, positionMobileSidebar]);

  const openMobileSidebar = useCallback((mode: SidebarMode) => {
    const sidebar = sidebarRef.current;
    if (!sidebar) return;
    positionMobileSidebar();
    setIsSidebarClosing(false);
    setSidebarMode(mode);
    if (!sidebar.open) sidebar.showModal();
  }, [positionMobileSidebar]);

  const finishClosingMobileSidebar = useCallback(() => {
    sidebarRef.current?.close();
    setIsSidebarClosing(false);
    setSidebarMode(null);
    setInspectedDate(null);
  }, []);

  const closeMobileSidebar = () => setIsSidebarClosing(true);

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
    if (currentView === 'month') return buildMonthGridEvents(currentDate, filteredEvents);
    if (currentView === 'week' || currentView === 'day') {
      return filteredEvents.filter((ev) => !ev.allDay);
    }
    return filteredEvents;
  }, [currentDate, currentView, filteredEvents]);

  const weekAllDayLayout = useMemo(
    () => currentView === 'week' ? buildWeekAllDayLayout(currentDate, filteredEvents) : EMPTY_WEEK_LAYOUT,
    [currentView, currentDate, filteredEvents]
  );

  const weekDays = weekAllDayLayout.days;
  const mobileWeekDayWidths = useMemo(() => {
    if (!isMobileWeek || weekDays.length === 0) return [];
    return groupCalendarEventsByDay(filteredEvents, weekDays[0], weekDays[weekDays.length - 1]).map((dayEvents) => {
      if (dayEvents.length === 0) return 0;
      const { laneCount } = getMobileWeekTimedLanes(dayEvents.filter((event) => !event.allDay));
      return getMobileWeekDayWidth(Math.max(1, laneCount));
    });
  }, [isMobileWeek, weekDays, filteredEvents]);
  const expandedMobileDayCount = mobileWeekDayWidths.filter(Boolean).length;
  const expandedMobileDayWidth = mobileWeekDayWidths.reduce((total, width) => total + width, 0);
  const isExpandedMobileWeek = expandedMobileDayCount > 0;
  useEffect(() => {
    if (!isExpandedMobileWeek) return;
    const calendar = calendarContainerRef.current?.querySelector<HTMLElement>('.rbc-calendar');
    if (!calendar) return;

    if (CSS.supports('(animation-timeline: --calendar-week-scroll) and (scroll-timeline-axis: inline)')) {
      const updateScrollRange = () => {
        calendar.style.setProperty('--calendar-week-scroll-range', `${calendar.scrollWidth - calendar.clientWidth}px`);
      };
      updateScrollRange();
      const observer = new ResizeObserver(updateScrollRange);
      observer.observe(calendar);
      const timeView = calendar.querySelector('.rbc-time-view');
      if (timeView) observer.observe(timeView);

      return () => {
        observer.disconnect();
        calendar.style.removeProperty('--calendar-week-scroll-range');
      };
    }

    // Older browsers still need to offset the gutter inside the vertical scroller.
    const syncHourGutter = () => {
      calendar.style.setProperty('--calendar-week-scroll-left', `${Math.max(0, calendar.scrollLeft)}px`);
    };
    syncHourGutter();
    calendar.addEventListener('scroll', syncHourGutter, { passive: true });
    return () => {
      calendar.removeEventListener('scroll', syncHourGutter);
      calendar.style.removeProperty('--calendar-week-scroll-left');
    };
  }, [isExpandedMobileWeek]);

  const getMobileWeekDayProps = useCallback((date: Date) => {
    const dayIndex = weekDays.findIndex((day) => isSameDay(day, date));
    const width = mobileWeekDayWidths[dayIndex];
    return width ? { style: { '--calendar-week-time-column-width': `${width}px` } as CSSProperties } : {};
  }, [weekDays, mobileWeekDayWidths]);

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

  // The week rows size themselves from the event chips. Scroll to today once per month visit.
  useEffect(() => {
    if (currentView !== 'month') {
      lastCenteredMonthRef.current = null;
      return;
    }
    if (!isSameMonth(currentDate, today)) {
      lastCenteredMonthRef.current = null;
      return;
    }
    const monthKey = format(currentDate, 'yyyy-MM');
    if (lastCenteredMonthRef.current === monthKey) return;

    const frame = requestAnimationFrame(() => {
      const monthGrid = calendarContainerRef.current?.querySelector<HTMLElement>('.rbc-month-view');
      const todayCell = monthGrid?.querySelector<HTMLElement>('.rbc-date-cell.rbc-now');
      if (!monthGrid || !todayCell) return;

      lastCenteredMonthRef.current = monthKey;
      const gridBounds = monthGrid.getBoundingClientRect();
      const cellBounds = todayCell.getBoundingClientRect();
      monthGrid.scrollTo({
        top: monthGrid.scrollTop + cellBounds.top - gridBounds.top - (monthGrid.clientHeight - cellBounds.height) / 2,
        behavior: 'smooth',
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [currentView, currentDate, today]);

  const eventPropGetter = useCallback(
    (event: CalendarEvent) => {
      if (event.monthOverflowCount) {
        return { className: styles.monthOverflowEvent };
      }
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
      const compactMonthEvent = isMobile && currentView === 'month';

      return {
        className: isLowSingleDay ? styles.eventPriorityLow : undefined,
        style: {
          ...getTaskCardInlineStyle(barStyle, priority, status, isMultiDay),
          ...(compactMonthEvent ? { borderLeftWidth: 2, opacity: 1 } : {}),
          borderRadius: '5px',
          padding: currentView === 'month' ? '0px 4px' : '0px',
          overflow: 'hidden',
        },
      };
    },
    [currentView, isDark, isMobile]
  );

  const handleSelectEvent = useCallback(
    (event: CalendarEvent) => {
      if (event.monthOverflowCount) {
        setInspectedDate(startOfDay(event.start));
        openMobileSidebar('day');
        return;
      }
      onEditTask(event.resource);
    },
    [onEditTask, openMobileSidebar]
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

  const handleCalendarDrillDown = useCallback((date: Date) => {
    if (isMobile && currentView === 'month') {
      setInspectedDate(date);
      openMobileSidebar('day');
      return;
    }
    handleDrillDown(date);
  }, [isMobile, currentView, openMobileSidebar, handleDrillDown]);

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
    openMobileSidebar('day');
  }, [openMobileSidebar]);

  const handleToggleDayExpanded = useCallback(() => {
    setDayAllDayExpanded((v) => !v);
  }, []);

  const handleToggleInspectDate = useCallback((date: Date) => {
    if (isMobile) {
      setInspectedDate(date);
      openMobileSidebar('day');
      return;
    }
    setInspectedDate((prev) => (prev && isSameDay(prev, date) ? null : date));
  }, [isMobile, openMobileSidebar]);

  const handleCloseInspector = useCallback(() => {
    setInspectedDate(null);
    if (isMobile) setSidebarMode('filters');
  }, [isMobile]);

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
      ...(isMobile ? { timeGutterFormat: 'HH:mm' } : {}),
      agendaTimeFormat: (date: Date, culture?: string, loc?: typeof localizer) =>
        loc?.format(date, 'HH:mm', culture) ?? format(date, 'HH:mm'),
      agendaTimeRangeFormat: (
        { start, end }: { start: Date; end: Date },
        culture?: string,
        loc?: typeof localizer
      ) =>
        `${loc?.format(start, 'HH:mm', culture) ?? format(start, 'HH:mm')} – ${loc?.format(end, 'HH:mm', culture) ?? format(end, 'HH:mm')}`,
    }),
    [currentLocale, isMobile]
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
          isMobile={isMobile}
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
    isMobile,
    handleToggleDayExpanded,
    handleDrillDown,
    handleToggleInspectDate,
    onEditTask,
    handleQuickStatusChange,
    handleQuickDeleteTask,
  ]);

  const toolbarActions = isMobile && (
    <button
      ref={sidebarTriggerRef}
      type="button"
      className={`btn btn-secondary ${styles.openSidebarBtn}`}
      aria-haspopup="dialog"
      aria-controls={sidebarId}
      aria-expanded={sidebarMode !== null}
      aria-label={statusFilter ? `${t('calendar.filters')} · ${t('common.filtering')}: ${t(`status.${statusFilter}`)}` : undefined}
      onClick={() => openMobileSidebar('filters')}
    >
      {t('calendar.filters')}
      {statusFilter && <span className={styles.activeFilterBadge} aria-hidden="true">1</span>}
    </button>
  );

  const mobileInspectorDate = sidebarMode === 'day' ? activeInspectorDate : null;
  const handleSwitchSidebarMode = () => {
    if (sidebarMode === 'day') handleCloseInspector();
    else setSidebarMode('day');
  };

  const sidebar = (
    <CalendarSidebar
      activeInspectorDate={isMobile ? mobileInspectorDate : activeInspectorDate}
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
      onEditTask={(task) => {
        if (isMobile) finishClosingMobileSidebar();
        onEditTask(task);
      }}
      onChangeStatus={handleQuickStatusChange}
      onDeleteTask={handleQuickDeleteTask}
    />
  );

  return (
    <div className={`${styles.calendarWrapper} ${isMobile ? styles.mobileCalendar : ''}`}>
      <div
        ref={calendarContainerRef}
        className={`${styles.calendarContainer} ${
          currentView === 'day' || currentView === 'week' ? styles.dayViewActive : ''
        } ${isMobileWeek ? styles.mobileWeek : ''} ${isExpandedMobileWeek ? styles.mobileWeekExpanded : ''}`}
        style={{
          '--cal-mobile-month-event-height': `${MOBILE_MONTH_EVENT_HEIGHT}px`,
          ...(isExpandedMobileWeek && {
            '--calendar-week-expanded-day-count': expandedMobileDayCount,
            '--calendar-week-expanded-days-width': `${expandedMobileDayWidth}px`,
            '--calendar-week-day-tracks': mobileWeekDayWidths
              .map((width) => width
                ? `${width}px`
                : 'var(--calendar-week-compact-day-width)')
              .join(' '),
          }),
        } as CSSProperties}
        onMouseDownCapture={(e) => {
          const target = e.target as HTMLElement | null;
          suppressSlotRef.current = Boolean(
            target?.closest('.rbc-show-more, .rbc-event, .rbc-date-cell button, .rbc-date-cell a')
          );
        }}
      >
        {isExpandedMobileWeek && <div ref={setMobileWeekToolbar} className={styles.mobileWeekToolbar} />}
        <CalendarActionsContext.Provider value={calendarActions}>
          <DayBannerContext.Provider value={bannerElement}>
            <CalendarToolbarContext.Provider value={{ actions: toolbarActions, target: isExpandedMobileWeek ? mobileWeekToolbar : null }}>
              <Calendar
                localizer={localizer}
                events={gridEvents}
                date={currentDate}
                view={currentView}
                onNavigate={handleNavigate}
                onView={handleViewChange}
                onDrillDown={handleCalendarDrillDown}
                onSelectEvent={handleSelectEvent}
                onSelectSlot={handleSelectSlot}
                onShowMore={handleShowMore}
                doShowMoreDrillDown={!isMobile}
                eventPropGetter={eventPropGetter}
                dayPropGetter={isExpandedMobileWeek ? getMobileWeekDayProps : undefined}
                components={CALENDAR_COMPONENTS}
                views={CALENDAR_VIEWS}
                messages={calendarMessages}
                formats={calendarFormats}
                popup={false}
                showAllEvents={currentView === 'month'}
                selectable={Boolean(onCreateFromSlot)}
                dayLayoutAlgorithm={isExpandedMobileWeek ? layoutMobileWeekTimedEvents : 'no-overlap'}
                scrollToTime={scrollToTime}
                style={{ height: '100%' }}
              />
            </CalendarToolbarContext.Provider>
          </DayBannerContext.Provider>
        </CalendarActionsContext.Provider>
      </div>

      {isMobile ? (
        <CalendarMobileSidebar
          id={sidebarId}
          dialogRef={attachMobileSidebar}
          isClosing={isSidebarClosing}
          isDayMode={sidebarMode === 'day'}
          showingDayDetails={Boolean(mobileInspectorDate)}
          showModeSwitch={currentView === 'day' || Boolean(mobileInspectorDate)}
          onClose={closeMobileSidebar}
          onFinishClosing={finishClosingMobileSidebar}
          onSwitchMode={handleSwitchSidebarMode}
        >
          {sidebar}
        </CalendarMobileSidebar>
      ) : sidebar}
    </div>
  );
}
