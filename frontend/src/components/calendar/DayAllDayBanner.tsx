import MaterialIcon from '../common/MaterialIcon';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { startOfDay, isSameDay, differenceInCalendarDays } from 'date-fns';
import type { Task, TaskStatus } from '../../types';
import StatusBadgeDropdown from '../common/StatusBadgeDropdown';
import {
  type CalendarEvent,
  getTaskBarStyle,
  getTaskCardInlineStyle,
} from './calendarUtils';
import styles from './CalendarView.module.css';

interface DayAllDayBannerProps {
  currentDate: Date;
  events: CalendarEvent[];
  expanded: boolean;
  isDark: boolean;
  isEn: boolean;
  onToggleExpanded: () => void;
  onEditTask: (task: Task) => void;
  onChangeStatus: (taskId: string, newStatus: TaskStatus) => void;
  onDeleteTask: (taskId: string, title: string) => void;
}

export const DayAllDayBanner = memo(function DayAllDayBanner({
  currentDate,
  events,
  expanded,
  isDark,
  isEn,
  onToggleExpanded,
  onEditTask,
  onChangeStatus,
  onDeleteTask,
}: DayAllDayBannerProps) {
  const { t } = useTranslation();

  if (events.length === 0) return null;

  const total = events.length;
  const hasOverflow = total > 9;
  const visibleEvents = hasOverflow && !expanded ? events.slice(0, 8) : events;
  const currentDayStart = startOfDay(currentDate);

  return (
    <div className={styles.dayAllDayPanel}>
      <div className={styles.dayAllDayGutter}>
        <span className={styles.dayAllDayGutterTitle}>{t('calendar.all_day')}</span>
        <span className={styles.dayAllDayGutterCount}>
          {total} {isEn ? (total === 1 ? 'task' : 'tasks') : 'việc'}
        </span>
      </div>

      <div className={styles.dayAllDayContent}>
        <div className={styles.dayAllDayGrid}>
          {visibleEvents.map((ev) => {
            const task = ev.resource;
            const status = task.status;
            const priority = task.priority ?? 'medium';
            const barStyle = getTaskBarStyle(status, priority, isDark);

            const isMultiDay = !isSameDay(ev.start, ev.end);
            let spanLabel: string | null = null;
            if (isMultiDay) {
              const evStartDay = startOfDay(ev.start);
              const totalDays = differenceInCalendarDays(startOfDay(ev.end), evStartDay) + 1;
              const dayIdx = Math.max(
                1,
                Math.min(totalDays, differenceInCalendarDays(currentDayStart, evStartDay) + 1)
              );
              spanLabel = isEn ? `Day ${dayIdx}/${totalDays}` : `Ngày ${dayIdx}/${totalDays}`;
            }

            return (
              <div
                key={task.id}
                onClick={() => onEditTask(task)}
                className={`${styles.dayAllDayCard} ${priority === 'low' ? styles.eventPriorityLow : ''}`}
                style={getTaskCardInlineStyle(barStyle, priority, status)}
                title={task.title}
              >
                <span
                  className={`${styles.eventIconWrap} ${priority === 'high' ? styles.highIconWrap : ''}`}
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
                <span
                  className={`${styles.dayAllDayCardTitle} ${
                    priority === 'high'
                      ? styles.eventTitleHigh
                      : priority === 'low'
                      ? styles.eventTitleLow
                      : ''
                  } ${status === 'completed' ? styles.eventTitleCompleted : ''}`}
                >
                  {task.title}
                </span>
                {spanLabel && <span className={styles.dayAllDaySpanBadge}>{spanLabel}</span>}
              </div>
            );
          })}

          {hasOverflow && !expanded && (
            <button type="button" className={styles.dayAllDayMoreBtn} onClick={onToggleExpanded}>
              {isEn ? `+${total - 8} more tasks` : `+${total - 8} công việc khác`}
            </button>
          )}
        </div>

        {hasOverflow && expanded && (
          <button
            type="button"
            className={styles.dayAllDayCollapseBtn}
            onClick={onToggleExpanded}
          >
            {isEn ? 'Collapse' : 'Thu gọn'} <MaterialIcon icon="ArrowDropUp" size={14} />
          </button>
        )}
      </div>
    </div>
  );
});
