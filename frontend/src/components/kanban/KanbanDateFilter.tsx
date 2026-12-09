/**
 * @file KanbanDateFilter.tsx
 * @description Date navigation and range filter bar for the Kanban board (Week / Month scopes).
 */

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

  return (
    <div className={styles.dateFilterBar}>
      {/* Scope Toggle: Week / Month */}
      <div className={styles.scopeGroup}>
        <button
          type="button"
          className={`${styles.scopeBtn} ${scope === 'week' ? styles.scopeBtnActive : ''}`}
          onClick={() => { onScopeChange('week'); onOffsetChange(0); }}
          title="Xem theo tuần"
        >
          📅 {t('calendar.week')}
        </button>
        <button
          type="button"
          className={`${styles.scopeBtn} ${scope === 'month' ? styles.scopeBtnActive : ''}`}
          onClick={() => { onScopeChange('month'); onOffsetChange(0); }}
          title="Xem theo tháng"
        >
          📆 {t('calendar.month')}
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
          ‹
        </button>
        <span className={styles.navLabel}>{label}</span>
        <button
          type="button"
          className={styles.navBtn}
          onClick={() => onOffsetChange(offset + 1)}
          title="Khoảng tiếp"
        >
          ›
        </button>
      </div>

      {/* Today shortcut */}
      {offset !== 0 && (
        <button
          type="button"
          className={styles.todayBtn}
          onClick={() => onOffsetChange(0)}
        >
          {t('calendar.today')}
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
