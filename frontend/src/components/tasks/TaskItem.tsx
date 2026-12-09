import { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useUpdateTask, useDeleteTask, useAttachments } from '../../hooks/useTasks';
import { toast } from '../../store/toastStore';
import type { Task, TaskStatus } from '../../types';
import { EditIcon, TrashIcon, RepeatIcon } from '../common/Icons';
import StatusBadgeDropdown from '../common/StatusBadgeDropdown';
import AttachmentList from './AttachmentList';
import AttachmentUpload from './AttachmentUpload';
import styles from './TaskItem.module.css';

interface TaskItemProps {
  task: Task;
  onEdit: (task: Task) => void;
}

export default function TaskItem({ task, onEdit }: TaskItemProps) {
  const { t } = useTranslation();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showAttachments, setShowAttachments] = useState(false);
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();
  const { data: attachments = [] } = useAttachments(task.id);

  // Collapse newlines so the preview can use the full line.
  const descPreview = useMemo(() => {
    if (!task.description) return null;
    return task.description.replace(/[\r\n]+/g, ' ').trim();
  }, [task.description]);

  const handleSelectStatus = (newStatus: TaskStatus) => {
    updateTask.mutate({ id: task.id, payload: { status: newStatus } });
  };

  const handleDelete = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      setTimeout(() => setConfirmDelete(false), 3000);
      return;
    }
    try {
      await deleteTask.mutateAsync(task.id);
      toast.success(`Đã xóa task “${task.title}”`);
    } catch {
      toast.error('Không thể xóa task. Vui lòng thử lại.');
    }
  };

  const formatDate = (date: string | null) => {
    if (!date) return null;
    return new Date(date).toLocaleDateString('vi-VN', {
      day: '2-digit', month: '2-digit', year: 'numeric',
    });
  };

  // Compare against date string to prevent UTC timezone offset discrepancies.
  // If end_time is specified, compare full datetime; otherwise compare calendar day.
  const todayStr = new Date().toISOString().slice(0, 10);
  const isOverdue = (() => {
    if (!task.due_date || task.status === 'completed') return false;
    if (task.end_time) {
      const deadline = new Date(`${task.due_date}T${task.end_time}`);
      return deadline < new Date();
    }
    return task.due_date < todayStr;
  })();

  return (
    <div className={styles.taskItemWrap}>
      <div className={`${styles.taskItem} ${task.status === 'completed' ? styles.taskCompleted : ''}`} style={{ border: 'none', background: 'transparent' }}>
        {/* Left: Status Checkbox Dropdown */}
        <StatusBadgeDropdown
          status={task.status}
          onChangeStatus={handleSelectStatus}
          variant="checkbox"
          size="md"
        />

        {/* Info */}
        <div className={styles.taskMain}>
          <div className={styles.taskHeader}>
            <h3 className={`${styles.taskTitle} ${task.status === 'completed' ? styles.taskTitleCompleted : ''}`}>
              {task.title}
            </h3>
            <div className={styles.taskBadges}>
              {/* Quick Status Dropdown Badge */}
              <StatusBadgeDropdown
                status={task.status}
                onChangeStatus={handleSelectStatus}
              />
              <span className={`badge badge-${task.priority}`}>
                {t(`priority.with_emoji.${task.priority}`)}
              </span>
              {task.recurring_rule_id && (
                <span
                  className="badge"
                  title="Công việc tự động sinh định kỳ"
                  style={{
                    background: 'var(--color-accent-muted)',
                    color: 'var(--color-accent)',
                    border: '1px solid rgba(99, 102, 241, 0.3)',
                    fontSize: '11px',
                    textTransform: 'none',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <RepeatIcon size={11} />
                  <span>{t('common.recurring_badge')}</span>
                </span>
              )}
              {task.project && (
                <span
                  className="badge"
                  style={{
                    background: task.project.color ? `${task.project.color}20` : 'rgba(124, 95, 245, 0.15)',
                    color: task.project.color ?? 'var(--color-accent)',
                    border: `1px solid ${task.project.color ? `${task.project.color}50` : 'var(--color-accent)'}`,
                    fontSize: '11px',
                    textTransform: 'none',
                    fontWeight: 600,
                  }}
                >
                  📁 {task.project.name}
                </span>
              )}
              {(task.task_tags ?? []).map((tt) => (
                <span
                  key={tt.tag_id}
                  className="badge"
                  style={{
                    background: tt.tags?.color ? `${tt.tags.color}20` : 'var(--color-surface-2)',
                    color: tt.tags?.color ?? 'var(--color-text-muted)',
                    border: `1px solid ${tt.tags?.color ?? 'var(--color-border)'}`,
                    fontSize: '11px',
                    textTransform: 'none',
                  }}
                >
                  🏷️ {tt.tags?.name}
                </span>
              ))}
            </div>
          </div>

          {descPreview && (
            <p className={styles.taskDesc} title={task.description ?? undefined}>
              {descPreview}
            </p>
          )}

          <div className={styles.taskMeta}>
            {task.start_date && (
              <span className={styles.metaItem}>
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={styles.startDateIcon}
                >
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
                  <line x1="16" y1="2" x2="16" y2="6"/>
                  <line x1="8" y1="2" x2="8" y2="6"/>
                  <line x1="3" y1="10" x2="21" y2="10"/>
                  <polygon points="10 14 8 16 10 18 10 14" fill="currentColor" stroke="none"/>
                  <line x1="10" y1="16" x2="16" y2="16"/>
                </svg>
                {formatDate(task.start_date)}
              </span>
            )}
            {task.due_date && (
              <span className={`${styles.metaItem} ${isOverdue ? styles.metaOverdue : ''}`}>
                ⏰ {formatDate(task.due_date)}
                {isOverdue && ` · ${t('status.overdue')}`}
              </span>
            )}
            {task.completed_at && (
              <span className={`${styles.metaItem} ${styles.metaDone}`}>
                ✅ Hoàn thành {formatDate(task.completed_at.split('T')[0])}
              </span>
            )}
            {attachments.length > 0 && (
              <button
                type="button"
                className={`${styles.attachmentToggleBtn} ${showAttachments ? styles.attachmentToggleActive : ''}`}
                onClick={() => setShowAttachments((v) => !v)}
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg> {attachments.length} {t('attachment.section_title').toLowerCase()}
              </button>
            )}
          </div>
        </div>

        {/* Right: actions */}
        <div className={`${styles.taskActions} ${confirmDelete || showAttachments ? styles.taskActionsVisible : ''}`}>
          <button
            type="button"
            className={`${styles.attachmentToggleBtn} ${showAttachments ? styles.attachmentToggleActive : ''}`}
            onClick={() => setShowAttachments((v) => !v)}
            title={t('attachment.section_title')}
            style={{ padding: '4px 8px' }}
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>{attachments.length > 0 ? attachments.length : ''}
          </button>
          <button
            type="button"
            id={`edit-task-${task.id}`}
            className={`${styles.actionBtn} ${styles.editBtn}`}
            onClick={() => onEdit(task)}
            title="Sửa công việc"
            aria-label="Sửa công việc"
          >
            <EditIcon size={14} />
          </button>
          <button
            type="button"
            id={`delete-task-${task.id}`}
            className={`${styles.actionBtn} ${styles.deleteBtn} ${confirmDelete ? styles.deleteBtnConfirm : ''}`}
            onClick={handleDelete}
            disabled={deleteTask.isPending}
            title={confirmDelete ? 'Bấm lần nữa để xác nhận xoá' : 'Xoá công việc'}
            aria-label={confirmDelete ? 'Xác nhận xoá' : 'Xoá công việc'}
          >
            {deleteTask.isPending ? (
              <div className="spinner" style={{ width: 12, height: 12 }} />
            ) : confirmDelete ? (
              <>
                <TrashIcon size={14} />
                <span>Xác nhận</span>
              </>
            ) : (
              <TrashIcon size={14} />
            )}
          </button>
        </div>
      </div>

      {/* Expandable Attachments Panel */}
      {showAttachments && (
        <div className={styles.attachmentsPanel}>
          <AttachmentList taskId={task.id} />
          <AttachmentUpload taskId={task.id} />
        </div>
      )}
    </div>
  );
}

