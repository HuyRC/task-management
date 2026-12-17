import MaterialIcon from '../common/MaterialIcon';
import { memo, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { format } from 'date-fns';
import type { Task, TaskStatus } from '../../types';
import StatusBadgeDropdown, { ProgressCircleIcon } from '../common/StatusBadgeDropdown';
import {
  type CalendarEvent,
  type CalendarViewType,
  STATUS_LIST,
  STATUS_ORDER,
  PRIORITY_ORDER,
  STATUS_BAR_STYLES,
  DARK_STATUS_BAR_STYLES,
  getTaskBarStyle,
  getTaskCardInlineStyle,
} from './calendarUtils';
import styles from './CalendarView.module.css';

export interface MonthStats {
  todo: number;
  in_progress: number;
  completed: number;
  overdue: number;
  total: number;
}

interface CalendarSidebarProps {
  activeInspectorDate: Date | null;
  currentView: CalendarViewType;
  currentDate: Date;
  inspectedDayEvents: CalendarEvent[];
  monthStats: MonthStats;
  statusFilter: TaskStatus | null;
  isDark: boolean;
  isEn: boolean;
  onCloseInspector: () => void;
  onToggleStatusFilter: (status: TaskStatus) => void;
  onClearStatusFilter: () => void;
  onEditTask: (task: Task) => void;
  onChangeStatus: (taskId: string, newStatus: TaskStatus) => void;
  onDeleteTask: (taskId: string, title: string) => void;
}

export const CalendarSidebar = memo(function CalendarSidebar({
  activeInspectorDate,
  currentView,
  currentDate,
  inspectedDayEvents,
  monthStats,
  statusFilter,
  isDark,
  isEn,
  onCloseInspector,
  onToggleStatusFilter,
  onClearStatusFilter,
  onEditTask,
  onChangeStatus,
  onDeleteTask,
}: CalendarSidebarProps) {
  const { t } = useTranslation();
  const [showCompletedInDay, setShowCompletedInDay] = useState(true);

  const groupedInspector = useMemo(() => {
    const sorted = [...inspectedDayEvents].sort((a, b) => {
      const sDiff = (STATUS_ORDER[a.resource.status] ?? 9) - (STATUS_ORDER[b.resource.status] ?? 9);
      if (sDiff !== 0) return sDiff;
      return (
        (PRIORITY_ORDER[a.resource.priority ?? 'medium'] ?? 1) -
        (PRIORITY_ORDER[b.resource.priority ?? 'medium'] ?? 1)
      );
    });

    const active = sorted.filter((ev) => ev.resource.status !== 'completed');
    return {
      total: sorted.length,
      allDayActive: active.filter((ev) => ev.allDay),
      timedActive: active.filter((ev) => !ev.allDay),
      completed: sorted.filter((ev) => ev.resource.status === 'completed'),
    };
  }, [inspectedDayEvents]);

  const renderTaskCard = (ev: CalendarEvent) => {
    const task = ev.resource;
    const status = task.status;
    const priority = task.priority ?? 'medium';
    const barStyle = getTaskBarStyle(status, priority, isDark);

    const metaLabel = task.start_time
      ? task.end_time
        ? `${task.start_time.slice(0, 5)} – ${task.end_time.slice(0, 5)}`
        : task.start_time.slice(0, 5)
      : t('calendar.all_day');

    return (
      <div
        key={task.id}
        onClick={() => onEditTask(task)}
        className={`${styles.dayTaskCard} ${priority === 'low' ? styles.eventPriorityLow : ''}`}
        style={getTaskCardInlineStyle(barStyle, priority, status)}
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

        <div className={styles.dayTaskBody}>
          <span
            className={`${styles.dayTaskTitle} ${
              priority === 'high'
                ? styles.eventTitleHigh
                : priority === 'low'
                ? styles.eventTitleLow
                : ''
            } ${status === 'completed' ? styles.eventTitleCompleted : ''}`}
          >
            {task.title}
          </span>
          <span className={styles.dayTaskTime}>{metaLabel}</span>
        </div>
      </div>
    );
  };

  return (
    <aside className={styles.sidebar}>
      {activeInspectorDate ? (
        <div className={styles.dayInspector}>
          <div className={styles.dayInspectorHeader}>
            <h4 className={styles.dayCountTitle}>
              <span className={styles.dayCountNum}>{inspectedDayEvents.length}</span>
              <span>
                {isEn
                  ? inspectedDayEvents.length === 1
                    ? 'task'
                    : 'tasks'
                  : 'công việc'}
              </span>
            </h4>
            {currentView !== 'day' && (
              <button
                type="button"
                className={styles.backBtn}
                onClick={onCloseInspector}
                title={t('time_suggest.close', { defaultValue: 'Đóng' })}
                aria-label={t('time_suggest.close', { defaultValue: 'Đóng' })}
                style={{ fontSize: '13px', lineHeight: 1, padding: '2px 4px' }}
              >
                <MaterialIcon icon="Close" size={16} />
              </button>
            )}
          </div>

          <div className={styles.dayInspectorList}>
            {groupedInspector.total === 0 ? (
              <p className={styles.emptyHint}>{t('calendar.no_events')}</p>
            ) : (
              <>
                {groupedInspector.allDayActive.length > 0 && (
                  <div className={styles.dayGroup}>
                    <div className={styles.dayGroupHeader}>
                      <span>
                        {isEn ? 'All-day / Multi-day' : 'Cả ngày / Kéo dài'} (
                        {groupedInspector.allDayActive.length})
                      </span>
                    </div>
                    {groupedInspector.allDayActive.map(renderTaskCard)}
                  </div>
                )}

                {groupedInspector.timedActive.length > 0 && (
                  <div className={styles.dayGroup}>
                    {(groupedInspector.allDayActive.length > 0 ||
                      groupedInspector.completed.length > 0) && (
                      <div className={styles.dayGroupHeader}>
                        <span>
                          {isEn ? 'Scheduled' : 'Theo khung giờ'} (
                          {groupedInspector.timedActive.length})
                        </span>
                      </div>
                    )}
                    {groupedInspector.timedActive.map(renderTaskCard)}
                  </div>
                )}

                {groupedInspector.completed.length > 0 && (
                  <div className={styles.dayGroup}>
                    <button
                      type="button"
                      className={styles.dayGroupToggle}
                      onClick={() => setShowCompletedInDay((v) => !v)}
                    >
                      <span>
                        {t('calendar.group_completed')} ({groupedInspector.completed.length})
                      </span>
                      <span><MaterialIcon icon={showCompletedInDay ? 'ArrowDropDown' : 'ChevronRight'} size={16} /></span>
                    </button>
                    {showCompletedInDay && groupedInspector.completed.map(renderTaskCard)}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className={styles.legendSection}>
            <div className={styles.sectionHeaderRow}>
              <p className={styles.sectionLabel}>
                {t('calendar.status_and_stats', { monthYear: format(currentDate, 'MM/yyyy') })}
              </p>
              {statusFilter && (
                <button
                  type="button"
                  className={styles.clearFilterBtn}
                  onClick={onClearStatusFilter}
                >
                  {t('calendar.clear_status_filter')}
                </button>
              )}
            </div>

            <div className={styles.legendList}>
              {STATUS_LIST.map((status) => {
                const barStyle = isDark
                  ? DARK_STATUS_BAR_STYLES[status]
                  : STATUS_BAR_STYLES[status];
                const isActive = statusFilter === status;
                const isDimmed = statusFilter !== null && !isActive;

                return (
                  <button
                    key={status}
                    type="button"
                    onClick={() => onToggleStatusFilter(status)}
                    className={`${styles.statusLegendPill} ${
                      isActive ? styles.statusLegendPillActive : ''
                    } ${isDimmed ? styles.statusLegendPillDimmed : ''}`}
                    style={{
                      backgroundColor: barStyle.bg,
                      borderColor: isActive ? barStyle.dot : barStyle.border,
                      borderLeftColor: barStyle.dot,
                      color: barStyle.text,
                    }}
                  >
                    <ProgressCircleIcon status={status} size={14} />
                    <span className={styles.statusLegendLabel}>{t(`status.${status}`)}</span>
                    <strong className={styles.statusLegendCount}>{monthStats[status]}</strong>
                  </button>
                );
              })}
            </div>
          </div>

          <div className={styles.divider} />

          <div className={styles.legendSection}>
            <p className={styles.sectionLabel}>{t('priority.priority_label', 'Độ ưu tiên')}</p>
            <div className={styles.legendList}>
              <div className={`${styles.prioritySamplePill} ${styles.prioritySampleHigh}`}>
                <span className={styles.prioritySampleTitleHigh}>
                  {t('calendar.priority_high_label')}
                </span>
              </div>
              <div className={`${styles.prioritySamplePill} ${styles.prioritySampleMedium}`}>
                <span className={styles.prioritySampleTitleMedium}>
                  {t('calendar.priority_medium_label')}
                </span>
              </div>
              <div className={`${styles.prioritySamplePill} ${styles.prioritySampleLow}`}>
                <span className={styles.prioritySampleTitleLow}>
                  {t('calendar.priority_low_label')}
                </span>
              </div>
            </div>
          </div>
        </>
      )}
    </aside>
  );
});
