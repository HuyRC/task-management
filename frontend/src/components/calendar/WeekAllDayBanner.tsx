import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { format, isSameDay, type Locale } from 'date-fns';
import type { Task, TaskStatus } from '../../types';
import StatusBadgeDropdown from '../common/StatusBadgeDropdown';
import {
  type WeekAllDayLayout,
  getTaskBarStyle,
  getTaskCardInlineStyle,
} from './calendarUtils';
import styles from './CalendarView.module.css';

interface WeekAllDayBannerProps {
  layout: WeekAllDayLayout;
  currentLocale: Locale;
  inspectedDate: Date | null;
  isDark: boolean;
  isEn: boolean;
  isMobile: boolean;
  onSelectDay: (date: Date) => void;
  onToggleInspectDate: (date: Date) => void;
  onEditTask: (task: Task) => void;
  onChangeStatus: (taskId: string, newStatus: TaskStatus) => void;
  onDeleteTask: (taskId: string, title: string) => void;
}

export const WeekAllDayBanner = memo(function WeekAllDayBanner({
  layout,
  currentLocale,
  inspectedDate,
  isDark,
  isEn,
  isMobile,
  onSelectDay,
  onToggleInspectDate,
  onEditTask,
  onChangeStatus,
  onDeleteTask,
}: WeekAllDayBannerProps) {
  const { t } = useTranslation();
  const { days, segments, overflowByCol, rowCount } = layout;
  const hasAnyAllDay = segments.length > 0;
  const today = new Date();

  return (
    <div className={styles.weekTopWrapper}>
      {/* Weekday header row above All-day */}
      <div className={styles.weekHeaderRow}>
        <div className={styles.weekHeaderGutter} />
        <div className={styles.weekHeaderGrid}>
          {days.map((date) => {
            const isSunday = date.getDay() === 0;
            const isTodayCol = isSameDay(date, today);
            return (
              <button
                key={format(date, 'yyyy-MM-dd')}
                type="button"
                className={`${styles.weekHeaderDayBtn} ${
                  isSunday ? styles.weekHeaderSunday : ''
                } ${isTodayCol ? styles.weekHeaderToday : ''}`}
                onClick={() => onSelectDay(date)}
              >
                {isMobile ? (
                  <>
                    <span>{format(date, 'EEE', { locale: currentLocale })}</span>
                    <strong>{format(date, 'dd')}</strong>
                  </>
                ) : format(date, 'dd EEE', { locale: currentLocale })}
              </button>
            );
          })}
        </div>
      </div>

      {/* All-day spanning grid below weekday header */}
      {hasAnyAllDay && (
        <div className={styles.dayAllDayPanel}>
          <div className={styles.dayAllDayGutter}>
            <span className={styles.dayAllDayGutterTitle}>{t('calendar.all_day')}</span>
          </div>

          <div className={styles.weekAllDaySpanGrid}>
            {segments.map(({ ev, row, startCol, span, continuesPrior, continuesAfter }) => {
              const task = ev.resource;
              const status = task.status;
              const priority = task.priority ?? 'medium';
              const barStyle = getTaskBarStyle(status, priority, isDark);

              return (
                <div
                  key={`${task.id}-${startCol}`}
                  onClick={() => onEditTask(task)}
                  className={`${styles.weekAllDayCard} ${priority === 'low' ? styles.eventPriorityLow : ''}`}
                  style={{
                    ...getTaskCardInlineStyle(barStyle, priority, status),
                    gridColumn: `${startCol + 1} / span ${span}`,
                    gridRow: row + 1,
                    marginLeft: continuesPrior ? 0 : isMobile ? 1 : 3,
                    marginRight: continuesAfter ? 0 : isMobile ? 1 : 3,
                    borderLeft: continuesPrior ? 'none' : `${isMobile ? 2 : 3}px solid ${barStyle.dot}`,
                    borderTopLeftRadius: continuesPrior ? 0 : '4px',
                    borderBottomLeftRadius: continuesPrior ? 0 : '4px',
                    borderTopRightRadius: continuesAfter ? 0 : '4px',
                    borderBottomRightRadius: continuesAfter ? 0 : '4px',
                  }}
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
                </div>
              );
            })}

            {overflowByCol.map((extraCount, colIdx) => {
              if (extraCount <= 0) return null;
              const date = days[colIdx];
              const isSelected = Boolean(inspectedDate && isSameDay(inspectedDate, date));
              return (
                <div
                  key={`more-${colIdx}`}
                  className={styles.weekAllDayMoreCell}
                  style={{ gridColumn: colIdx + 1, gridRow: rowCount + 1 }}
                >
                  <button
                    type="button"
                    className={`${styles.weekAllDayMoreBtn} ${
                      isSelected ? styles.weekAllDayMoreBtnActive : ''
                    }`}
                    onClick={() => onToggleInspectDate(date)}
                    aria-label={t('calendar.show_more', { count: extraCount })}
                  >
                    {isMobile ? `+${extraCount}` : isEn ? `+${extraCount} more` : `+${extraCount} việc`}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
});
