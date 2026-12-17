/**
 * @file KanbanDateFilter.tsx
 * @description Date navigation and range filter bar for the Kanban board (Week / Month scopes).
 */

import MaterialIcon from '../common/MaterialIcon';
import { useTranslation } from 'react-i18next';
import {
  buildLabel,
  type KanbanDateRange,
  type KanbanScope,
} from './kanbanDateUtils';
import styles from './KanbanDateFilter.module.css';

export type { KanbanScope, KanbanDateRange };

interface KanbanDateFilterProps {
  scope: KanbanScope;
  onScopeChange: (scope: KanbanScope) => void;
  offset: number;           // 0 = current, -1 = previous, +1 = next
  onOffsetChange: (offset: number) => void;
  range: KanbanDateRange;
  taskCount: number;        // Number of visible tasks matching active range
}

// Component

export default function KanbanDateFilter({
  scope,
  onScopeChange,
  offset,
  onOffsetChange,
  range,
  taskCount,
}: KanbanDateFilterProps) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language === 'vi' ? 'vi-VN' : 'en-US';
  const label = buildLabel(scope, range, locale);
  const startDate = new Date(range.start + 'T12:00:00');
  const endDate = new Date(range.end + 'T12:00:00');
  const shortStart = startDate.toLocaleDateString(locale, { day: '2-digit', month: '2-digit' });
  const shortEnd = endDate.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: '2-digit' });
  const compactLabel = scope === 'week'
    ? `${shortStart} – ${shortEnd}`
    : startDate.toLocaleDateString(locale, { month: '2-digit', year: 'numeric' });

  return (
    <div className={styles.dateFilterBar}>
      {/* Scope Toggle: Week / Month */}
      <div className={styles.scopeGroup}>
        <button
          type="button"
          className={`${styles.scopeBtn} ${scope === 'week' ? styles.scopeBtnActive : ''}`}
          onClick={() => { onScopeChange('week'); onOffsetChange(0); }}
          aria-pressed={scope === 'week'}
          title="Xem theo tuần"
        >
          <span className={styles.scopeIcon} aria-hidden="true"><MaterialIcon icon="CalendarViewWeekOutlined" size={16} /></span>{t('calendar.week')}
        </button>
        <button
          type="button"
          className={`${styles.scopeBtn} ${scope === 'month' ? styles.scopeBtnActive : ''}`}
          onClick={() => { onScopeChange('month'); onOffsetChange(0); }}
          aria-pressed={scope === 'month'}
          title="Xem theo tháng"
        >
          <span className={styles.scopeIcon} aria-hidden="true"><MaterialIcon icon="CalendarMonthOutlined" size={16} /></span>{t('calendar.month')}
        </button>
      </div>

      {/* Navigator */}
      <div className={styles.navGroup}>
        <button
          type="button"
          className={styles.navBtn}
          onClick={() => onOffsetChange(offset - 1)}
          title="Khoảng trước"
        >
          <MaterialIcon icon="ChevronLeft" size={18} />
        </button>
        <span className={styles.navLabel} title={label}>
          <span className={styles.fullLabel}>{label}</span>
          <span className={styles.compactLabel}>{compactLabel}</span>
        </span>
        <button
          type="button"
          className={styles.navBtn}
          onClick={() => onOffsetChange(offset + 1)}
          title="Khoảng tiếp"
        >
          <MaterialIcon icon="ChevronRight" size={18} />
        </button>
      </div>

      {/* Today shortcut */}
      {offset !== 0 && (
        <button
          type="button"
          className={styles.todayBtn}
          aria-label={t('calendar.today')}
          title={t('calendar.today')}
          onClick={() => onOffsetChange(0)}
        >
          <span className={styles.fullLabel}>{t('calendar.today')}</span>
          <span className={styles.compactLabel} aria-hidden="true"><MaterialIcon icon="RestartAlt" size={16} /></span>
        </button>
      )}

      {/* Task count */}
      <div className={styles.rangeInfo}>
        <span className={styles.taskCountBadge}>{taskCount}</span>
        <span>{t('common.task').toLowerCase()}</span>
      </div>
    </div>
  );
}
