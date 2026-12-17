import MaterialIcon from '../common/MaterialIcon';
import { memo, useContext, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { format, parseISO, startOfDay, addDays, isSameDay } from 'date-fns';
import { vi, enUS } from 'date-fns/locale';
import { useThemeStore } from '../../store/themeStore';
import StatusBadgeDropdown from '../common/StatusBadgeDropdown';
import { SlidingPillTrack } from '../common/SlidingPillTrack';
import { CalendarToolbarContext, DayBannerContext, useCalendarActions } from './CalendarContext';
import {
  type CalendarEvent,
  PRIORITY_CONFIG,
  getTaskBarStyle,
  groupCalendarEventsByDay,
  localizer,
} from './calendarUtils';
import styles from './CalendarView.module.css';

export const EventComponent = memo(function EventComponent({ event }: { event: CalendarEvent }) {
  const { t } = useTranslation();
  if (event.monthOverflowCount) {
    return (
      <button className={styles.monthOverflowBtn} type="button" aria-label={t('calendar.show_more', { count: event.monthOverflowCount })}>
        {event.title}
      </button>
    );
  }
  return <CalendarTaskEvent event={event} />;
});

function CalendarTaskEvent({ event }: { event: CalendarEvent }) {
  const { t } = useTranslation();
  const { resolvedTheme } = useThemeStore();
  const isDark = resolvedTheme === 'dark';
  const { onChangeStatus, onDeleteTask } = useCalendarActions();

  const task = event.resource;
  const status = task.status;
  const priority = task.priority ?? 'medium';
  const prio = PRIORITY_CONFIG[priority] ?? PRIORITY_CONFIG.medium;
  const barStyle = getTaskBarStyle(status, priority, isDark);

  const timeStr = useMemo(() => {
    if (!task.start_time) return null;
    const st = task.start_time.slice(0, 5);
    if (task.end_time) {
      return `${st} – ${task.end_time.slice(0, 5)}`;
    }
    return st;
  }, [task.start_time, task.end_time]);

  const tooltipDateStr = useMemo(() => {
    const s = task.start_date ? format(parseISO(task.start_date), 'dd/MM/yyyy') : null;
    const d = task.due_date ? format(parseISO(task.due_date), 'dd/MM/yyyy') : null;
    let base: string | null = null;
    if (s && d) base = s === d ? s : `${s} → ${d}`;
    else if (d) base = `${t('form.due_date')}: ${d}`;
    else if (s) base = `${t('form.start_date')}: ${s}`;

    if (base && timeStr) return `${base} (${timeStr})`;
    return base;
  }, [task.start_date, task.due_date, timeStr, t]);

  const fullTooltip = [
    task.title,
    tooltipDateStr ? `${t('calendar.time_label')} ${tooltipDateStr}` : null,
    `${t('calendar.status_tooltip')} ${t(`status.with_emoji.${task.status}`)}`,
    `${t('calendar.priority_tooltip')} ${prio.emoji} ${t(`priority.${priority}`)}`,
    task.task_tags && task.task_tags.length > 0
      ? `🏷️ ${task.task_tags.map((tt) => tt.tags?.name).filter(Boolean).join(', ')}`
      : null,
    task.description ? `📝 ${task.description}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  const durationMin = (event.end.getTime() - event.start.getTime()) / 60000;
  const isTallTimedEvent = !event.allDay && durationMin >= 45;

  return (
    <div
      className={`${styles.eventChip} ${isTallTimedEvent ? styles.eventChipTall : ''} ${
        status === 'completed' ? styles.eventChipCompleted : ''
      }`}
      title={fullTooltip}
    >
      <div className={styles.eventHeaderRow}>
        <span className={`${styles.eventIconWrap} ${priority === 'high' ? styles.highIconWrap : ''}`}>
          <StatusBadgeDropdown
            status={status}
            onChangeStatus={(newStatus) => onChangeStatus(task.id, newStatus)}
            onDelete={() => onDeleteTask(task.id, task.title)}
            variant="checkbox"
            size="sm"
          />
        </span>

        <span
          className={`${styles.eventTitle} ${
            priority === 'high'
              ? styles.eventTitleHigh
              : priority === 'low'
              ? styles.eventTitleLow
              : ''
          } ${status === 'completed' ? styles.eventTitleCompleted : ''}`}
          style={{ color: barStyle.text }}
        >
          {task.title}
        </span>
      </div>
    </div>
  );
}

export const AgendaEventComponent = memo(function AgendaEventComponent({
  event,
}: {
  event: CalendarEvent;
}) {
  const { resolvedTheme } = useThemeStore();
  const isDark = resolvedTheme === 'dark';
  const { onChangeStatus, onDeleteTask } = useCalendarActions();

  const task = event.resource;
  const status = task.status;
  const priority = task.priority ?? 'medium';
  const agendaStyle = getTaskBarStyle(status, priority, isDark, 'agenda');

  const timeBadge = task.start_time
    ? task.end_time
      ? `${task.start_time.slice(0, 5)}–${task.end_time.slice(0, 5)}`
      : task.start_time.slice(0, 5)
    : null;

  return (
    <div
      className={priority === 'low' ? styles.eventPriorityLow : undefined}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        backgroundColor: priority === 'low' ? 'var(--color-surface, #ffffff)' : agendaStyle.bg,
        border: `1px solid ${priority === 'low' ? `color-mix(in srgb, ${agendaStyle.dot} 55%, transparent)` : agendaStyle.border}`,
        borderLeft: `3.5px solid ${agendaStyle.dot}`,
        borderRadius: '6px',
        padding: '4px 9px',
        color: agendaStyle.text,
        fontSize: '12px',
        fontWeight: '500',
        boxShadow: priority === 'high' ? '0 2px 5px rgba(15, 23, 42, 0.12)' : '0 1px 2px rgba(0, 0, 0, 0.04)',
        opacity: status === 'completed' ? 0.72 : 1,
        maxWidth: '100%',
      }}
    >
      <span
        className={priority === 'high' ? styles.highIconWrap : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        <StatusBadgeDropdown
          status={status}
          onChangeStatus={(newStatus) => onChangeStatus(task.id, newStatus)}
          onDelete={() => onDeleteTask(task.id, task.title)}
          variant="checkbox"
          size="sm"
        />
      </span>

      {timeBadge && (
        <span
          style={{
            fontSize: '10.5px',
            fontWeight: 600,
            opacity: 0.85,
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          {timeBadge}
        </span>
      )}

      <span
        style={{
          fontWeight: priority === 'high' ? '700' : priority === 'low' ? '400' : '600',
          color: agendaStyle.text,
          textDecoration: status === 'completed' ? 'line-through' : 'none',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          maxWidth: '240px',
        }}
      >
        {task.title}
      </span>
      {task.description && (
        <span
          style={{
            color: priority === 'high' ? 'rgba(255, 255, 255, 0.85)' : 'var(--color-text-muted)',
            fontSize: '11px',
            maxWidth: '160px',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          — {task.description}
        </span>
      )}
    </div>
  );
});

const AGENDA_LENGTH = 30;

interface CustomAgendaProps {
  date: Date;
  events: CalendarEvent[];
  onSelectEvent?: (event: CalendarEvent) => void;
}

export function CustomAgendaView({ date, events, onSelectEvent }: CustomAgendaProps) {
  const { t, i18n } = useTranslation();
  const currentLocale = i18n.language.startsWith('en') ? enUS : vi;
  const today = new Date();
  const [collapsedDays, setCollapsedDays] = useState<Record<string, boolean>>({});

  const toggleDayCollapse = (key: string) => {
    setCollapsedDays((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const agendaRows = useMemo(() => {
    const start = startOfDay(date);
    return groupCalendarEventsByDay(events, start, addDays(start, AGENDA_LENGTH))
      .map((dayEvents, index) => ({
        day: addDays(start, index),
        dayEvents: dayEvents.sort((a, b) =>
          Number(b.allDay) - Number(a.allDay) || a.start.getTime() - b.start.getTime()
        ),
      }));
  }, [date, events]);

  return (
    <div className={`rbc-agenda-view ${styles.agendaWrapper}`}>
      <div className={styles.agendaScroll}>
        <table className="rbc-agenda-table">
          <thead>
            <tr>
              <th className={`rbc-header ${styles.agendaStickyTh} ${styles.agendaDateCol}`}>
                {t('calendar.col_date')}
              </th>
              <th className={`rbc-header ${styles.agendaStickyTh}`}>{t('calendar.col_event')}</th>
            </tr>
          </thead>
          <tbody>
            {agendaRows.map(({ day, dayEvents }) => {
              const dayKey = format(day, 'yyyy-MM-dd');
              const isTodayRow = isSameDay(day, today);
              const isCollapsed = Boolean(collapsedDays[dayKey]);
              const dateLabel = (
                <span>
                  {format(day, 'dd/MM/yyyy')}
                  <span className={styles.agendaWeekday}> ({format(day, 'EEE', { locale: currentLocale })})</span>
                </span>
              );

              if (dayEvents.length === 0) {
                return (
                  <tr
                    key={dayKey}
                    className={`${styles.agendaEmptyRow} ${isTodayRow ? styles.agendaTodayRow : ''}`}
                  >
                    <td className={`rbc-agenda-date-cell ${styles.agendaDateEmpty} ${styles.agendaDateCol}`}>
                      <div className={styles.agendaDateCellInner}>
                        {dateLabel}
                        <span className={`${styles.noDatesCount} ${styles.agendaEmptyCount}`}>0</span>
                      </div>
                    </td>
                    <td className={`rbc-agenda-event-cell ${styles.agendaMutedCell}`}>
                      {t('calendar.no_tasks_day')}
                    </td>
                  </tr>
                );
              }

              return (
                <tr key={dayKey} className={isTodayRow ? styles.agendaTodayRow : undefined}>
                  <td className={`rbc-agenda-date-cell ${styles.agendaDateCol}`}>
                    <button
                      type="button"
                      className={`${styles.agendaDateCellInner} ${styles.agendaDateToggle}`}
                      aria-expanded={!isCollapsed}
                      onClick={() => toggleDayCollapse(dayKey)}
                    >
                      {dateLabel}
                      <span className={styles.agendaDayMeta}>
                        <span className={styles.noDatesCount}>{dayEvents.length}</span>
                        <span className={styles.agendaChevron} aria-hidden="true"><MaterialIcon icon={isCollapsed ? 'ChevronRight' : 'ArrowDropDown'} size={16} /></span>
                      </span>
                    </button>
                  </td>
                  <td className="rbc-agenda-event-cell">
                    {isCollapsed ? (
                      <button
                        type="button"
                        className={styles.agendaCollapsedBtn}
                        onClick={() => toggleDayCollapse(dayKey)}
                      >
                        {t('calendar.collapsed_tasks', { count: dayEvents.length })}
                      </button>
                    ) : (
                      <div className={styles.agendaWrapGrid}>
                        {dayEvents.map((ev) => (
                          <div
                            key={`${dayKey}-${ev.id}`}
                            className={styles.agendaCardClickWrap}
                            onClick={() => onSelectEvent?.(ev)}
                          >
                            <AgendaEventComponent event={ev} />
                          </div>
                        ))}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

CustomAgendaView.range = (start: Date) => {
  const s = startOfDay(start);
  return [s, addDays(s, AGENDA_LENGTH)];
};

CustomAgendaView.navigate = (date: Date, action: string) => {
  switch (action) {
    case 'PREV':
      return addDays(date, -AGENDA_LENGTH);
    case 'NEXT':
      return addDays(date, AGENDA_LENGTH);
    case 'TODAY':
      return new Date();
    default:
      return date;
  }
};

CustomAgendaView.title = (start: Date, { localizer: loc }: { localizer: typeof localizer }) => {
  const end = addDays(start, AGENDA_LENGTH);
  return loc.format({ start, end }, 'dayRangeHeaderFormat');
};

interface ToolbarProps {
  label: string;
  onNavigate: (action: 'PREV' | 'NEXT' | 'TODAY') => void;
  onView: (view: string) => void;
  view: string;
}

export function CustomToolbar({ label, onNavigate, onView, view }: ToolbarProps) {
  const { t } = useTranslation();
  const dayBanner = useContext(DayBannerContext);
  const { actions, target } = useContext(CalendarToolbarContext);
  const previousLabel = t('calendar.previous_period');
  const nextLabel = t('calendar.next_period');

  const toolbar = (
      <div className={styles.toolbar}>
        <div className={styles.toolbarDateRow}>
          <div className={styles.toolbarNav}>
            <button
              type="button"
              className={`btn btn-secondary btn-sm ${styles.toolbarBtn}`}
              onClick={() => onNavigate('TODAY')}
            >
              {t('calendar.today')}
            </button>
            <button
              type="button"
              className={`btn btn-ghost btn-sm ${styles.toolbarBtn}`}
              onClick={() => onNavigate('PREV')}
              title={previousLabel}
              aria-label={previousLabel}
            >
              <MaterialIcon icon="ChevronLeft" size={18} />
            </button>
            <button
              type="button"
              className={`btn btn-ghost btn-sm ${styles.toolbarBtn}`}
              onClick={() => onNavigate('NEXT')}
              title={nextLabel}
              aria-label={nextLabel}
            >
              <MaterialIcon icon="ChevronRight" size={18} />
            </button>
          </div>
          <h2 className={styles.toolbarLabel} title={label}>{label}</h2>
        </div>

        <SlidingPillTrack
          activeKey={view}
          className={styles.toolbarViews}
          pillClassName={styles.toolbarViewPill}
        >
          {(['month', 'week', 'day', 'agenda'] as const).map((v) => (
            <button
              key={v}
              type="button"
              data-active={view === v}
              className={`btn btn-sm ${styles.toolbarBtn} ${styles.toolbarViewBtn} ${
                view === v ? styles.toolbarViewBtnActive : styles.toolbarViewBtnInactive
              }`}
              onClick={() => onView(v)}
            >
              <span>{t(`calendar.${v}`)}</span>
            </button>
          ))}
        </SlidingPillTrack>
        {actions}
      </div>
  );

  return (
    <>
      {target ? createPortal(toolbar, target) : toolbar}
      {dayBanner}
    </>
  );
}
