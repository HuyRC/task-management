import {
  formatShortRecurringDate,
  useRecurringRuleActions,
} from '../../hooks/useRecurringRuleActions';
import { formatRecurrenceSummary } from '../../utils/recurrenceLabel';
import { RepeatIcon, EditIcon, TrashIcon, FolderIcon } from '../common/Icons';
import RecurringSelector from './RecurringSelector';
import DatePicker from '../common/pickers/DatePicker';
import TimePicker from '../common/pickers/TimePicker';
import type { Project, RecurringTask, TaskPriority } from '../../types';

const PRIORITY_DOT: Record<string, string> = {
  high: '#ef4444',
  medium: '#f59e0b',
  low: '#10b981',
};

function PlusCircleIcon({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <path d="M12 8v8" />
      <path d="M8 12h8" />
    </svg>
  );
}

interface RecurringEditFormProps {
  isEn: boolean;
  projects: Project[];
  styles: Record<string, string>;
  actions: ReturnType<typeof useRecurringRuleActions>;
  cancelLabel: string;
}

export function RecurringEditForm({
  isEn,
  projects,
  styles,
  actions,
  cancelLabel,
}: RecurringEditFormProps) {
  return (
    <form onSubmit={actions.handleSaveEdit} className={styles.editForm}>
      <div className={styles.editField}>
        <label className={styles.editLabel}>
          {isEn ? 'Task title' : 'Tiêu đề công việc'}
        </label>
        <input
          type="text"
          className="form-input"
          value={actions.editTitle}
          onChange={(e) => actions.setEditTitle(e.target.value)}
          required
          autoFocus
        />
      </div>

      <div className={styles.editGrid2}>
        <div className={styles.editField}>
          <label className={styles.editLabel}>{isEn ? 'Priority' : 'Độ ưu tiên'}</label>
          <select
            className="form-select"
            value={actions.editPriority}
            onChange={(e) => actions.setEditPriority(e.target.value as TaskPriority)}
          >
            <option value="high">🔴 {isEn ? 'High' : 'Cao'}</option>
            <option value="medium">🟡 {isEn ? 'Medium' : 'Trung bình'}</option>
            <option value="low">🟢 {isEn ? 'Low' : 'Thấp'}</option>
          </select>
        </div>

        <div className={styles.editField}>
          <label className={styles.editLabel}>{isEn ? 'Project' : 'Dự án'}</label>
          <select
            className="form-select"
            value={actions.editProjectId}
            onChange={(e) => actions.setEditProjectId(e.target.value)}
          >
            <option value="">{isEn ? '(No project)' : '(Không thuộc dự án)'}</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className={styles.editGrid3}>
        <div className={styles.editField}>
          <label className={styles.editLabel}>{isEn ? 'Start date' : 'Ngày bắt đầu'}</label>
          <DatePicker value={actions.editStartDate} onChange={actions.setEditStartDate} placeholder="YYYY-MM-DD" />
        </div>
        <div className={styles.editField}>
          <label className={styles.editLabel}>{isEn ? 'Start time' : 'Giờ bắt đầu'}</label>
          <TimePicker value={actions.editStartTime} onChange={actions.setEditStartTime} placeholder="--:--" />
        </div>
        <div className={styles.editField}>
          <label className={styles.editLabel}>{isEn ? 'End time' : 'Giờ kết thúc'}</label>
          <TimePicker value={actions.editEndTime} onChange={actions.setEditEndTime} placeholder="--:--" />
        </div>
      </div>

      <RecurringSelector
        value={actions.editRecurrence}
        onChange={actions.setEditRecurrence}
        startDate={actions.editStartDate}
        startTime={actions.editStartTime}
      />

      <div className={styles.editFooter}>
        <button
          type="button"
          className={styles.cancelEditBtn}
          onClick={() => actions.setEditingRule(null)}
        >
          {cancelLabel}
        </button>
        <button
          type="submit"
          className={styles.saveEditBtn}
          disabled={actions.isSavingEdit}
        >
          {actions.isSavingEdit
            ? (isEn ? 'Saving...' : 'Đang lưu...')
            : (isEn ? '✓ Save changes' : '✓ Lưu thay đổi')}
        </button>
      </div>
    </form>
  );
}

interface RecurringRuleCardProps {
  rule: RecurringTask;
  isEn: boolean;
  variant: 'page' | 'modal';
  styles: Record<string, string>;
  alreadyCreatedToday?: boolean;
  actions: ReturnType<typeof useRecurringRuleActions>;
}

export function RecurringRuleCard({
  rule,
  isEn,
  variant,
  styles,
  alreadyCreatedToday = false,
  actions,
}: RecurringRuleCardProps) {
  const isConfirming = actions.confirmDeleteId === rule.id;
  const isTriggering = actions.triggeringId === rule.id;
  const isPaused = !rule.is_active;
  const progressPct = rule.max_occurrences
    ? Math.min(100, Math.round((rule.occurrences / rule.max_occurrences) * 100))
    : null;

  const summary = formatRecurrenceSummary(
    {
      recurrence_type: rule.recurrence_type,
      interval_value: rule.interval_value,
      days_of_week: rule.days_of_week,
      day_of_month: rule.day_of_month,
      month_of_year: rule.month_of_year,
      start_time: rule.start_time,
      start_date: rule.start_date,
      end_date: rule.end_date,
      max_occurrences: rule.max_occurrences,
    },
    isEn
  );

  const renderEditAndDelete = () => (
    <>
      <button
        type="button"
        className={styles.editRuleBtn}
        onClick={() => actions.openEditModal(rule)}
        title={isEn ? 'Edit schedule' : 'Chỉnh sửa lịch lặp'}
      >
        <EditIcon size={13} />
        <span>{isEn ? 'Edit' : 'Chỉnh sửa'}</span>
      </button>

      <button
        type="button"
        className={`btn-delete-std ${isConfirming ? 'btn-delete-std-confirm' : ''}`}
        onClick={() => actions.handleDelete(rule.id, rule.title)}
        title={
          isConfirming
            ? (isEn ? 'Click again to confirm delete' : 'Bấm lần nữa để xác nhận xoá')
            : (isEn ? 'Delete schedule' : 'Xoá lịch')
        }
        aria-label={isConfirming ? (isEn ? 'Confirm' : 'Xác nhận') : (isEn ? 'Delete' : 'Xoá')}
      >
        <TrashIcon size={14} />
        {isConfirming && <span>{isEn ? 'Confirm' : 'Xác nhận'}</span>}
      </button>
    </>
  );

  return (
    <div className={`${styles.card} ${isPaused ? styles.cardPaused : ''}`}>
      <div className={styles.cardTop}>
        <div className={styles.cardTitleGroup}>
          <span
            className={styles.priorityDot}
            style={{ background: PRIORITY_DOT[rule.priority] ?? '#f59e0b' }}
            title={rule.priority}
          />
          {variant === 'page' ? (
            <h3 className={styles.cardTitle}>{rule.title}</h3>
          ) : (
            <h4 className={styles.cardTitle}>{rule.title}</h4>
          )}
          {rule.project && (
            <span
              className={styles.projectPill}
              style={{
                borderColor: rule.project.color ? `${rule.project.color}55` : undefined,
                color: rule.project.color ?? undefined,
              }}
            >
              <FolderIcon size={11} />
              <span>{rule.project.name}</span>
            </span>
          )}
        </div>

        <label className={styles.switch} title={rule.is_active ? 'Tạm dừng' : 'Bật lại'}>
          <input
            type="checkbox"
            checked={rule.is_active}
            onChange={() => actions.handleToggle(rule.id)}
          />
          <span className={styles.slider} />
        </label>
      </div>

      <div className={styles.cardMeta}>
        <span className={styles.scheduleBadge}>
          <RepeatIcon size={variant === 'page' ? 13 : 12} style={{ color: 'var(--color-accent)', flexShrink: 0 }} />
          <span>{summary}</span>
        </span>

        {variant === 'modal' && (
          <>
            <span className={styles.metaChip}>
              {isEn ? 'Next:' : 'Lần tới:'}{' '}
              <strong>
                {rule.is_active ? formatShortRecurringDate(rule.next_occurrence, isEn) : (isEn ? 'Paused' : 'Đã dừng')}
              </strong>
            </span>
            <span className={styles.metaChip}>
              {isEn ? 'Created:' : 'Đã tạo:'}{' '}
              <strong>
                {rule.occurrences}
                {rule.max_occurrences ? `/${rule.max_occurrences}` : ''}
              </strong>
            </span>
          </>
        )}
      </div>

      {variant === 'page' && (
        <div className={styles.cardStats}>
          <div className={styles.statItem}>
            <span className={styles.statLabel}>{isEn ? 'Next run' : 'Lần tới'}</span>
            <span className={styles.statValue}>
              {rule.is_active ? formatShortRecurringDate(rule.next_occurrence, isEn) : (isEn ? 'Paused' : 'Đã dừng')}
            </span>
          </div>

          <div className={styles.statDivider} />

          <div className={styles.statItem}>
            <span className={styles.statLabel}>{isEn ? 'Created' : 'Đã tạo'}</span>
            <span className={styles.statValue}>
              {rule.occurrences}
              {rule.max_occurrences ? `/${rule.max_occurrences}` : ''}
            </span>
          </div>

          {progressPct !== null && (
            <div className={styles.progressWrap} title={`${progressPct}%`}>
              <div className={styles.progressTrack}>
                <div className={styles.progressFill} style={{ width: `${progressPct}%` }} />
              </div>
            </div>
          )}
        </div>
      )}

      <div className={styles.cardActions}>
        <button
          type="button"
          className={`${styles.triggerBtn} ${variant === 'page' && (alreadyCreatedToday || isPaused) ? styles.triggerBtnDone : ''}`}
          onClick={() => actions.handleTrigger(rule.id, rule.title)}
          disabled={isTriggering || (variant === 'page' && (alreadyCreatedToday || isPaused))}
          title={
            variant === 'page' && isPaused
              ? (isEn ? 'Schedule is paused — resume it to create a task' : 'Lịch đang tạm dừng — bật lại để tạo task')
              : variant === 'page' && alreadyCreatedToday
                ? (isEn ? 'Task already exists for today' : 'Đã tạo task cho ngày hôm nay rồi')
                : (isEn ? 'Create 1 task for today right now' : 'Tạo ngay 1 task cho hôm nay')
          }
        >
          <PlusCircleIcon size={13} />
          <span>
            {isTriggering
              ? '...'
              : variant === 'page' && alreadyCreatedToday
                ? (isEn ? 'Created today' : 'Đã tạo hôm nay')
                : (isEn ? 'Create task' : 'Tạo task')}
          </span>
        </button>

        {variant === 'page' ? (
          <div className={styles.cardActionsRight}>{renderEditAndDelete()}</div>
        ) : (
          renderEditAndDelete()
        )}
      </div>
    </div>
  );
}
