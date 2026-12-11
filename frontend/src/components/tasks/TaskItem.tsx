import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useUpdateTask, useDeleteTask, useAttachments } from '../../hooks/useTasks';
import { toast } from '../../store/toastStore';
import type { Task, TaskStatus } from '../../types';
import { EditIcon, TrashIcon, RepeatIcon } from '../common/Icons';
import Modal from '../common/Modal';
import StatusBadgeDropdown from '../common/StatusBadgeDropdown';
import AttachmentList from './AttachmentList';
import AttachmentUpload from './AttachmentUpload';
import styles from './TaskItem.module.css';

interface TaskItemProps {
  task: Task;
  onEdit: (task: Task) => void;
  compact?: boolean;
}

export default function TaskItem({ task, onEdit, compact = false }: TaskItemProps) {
  const { t, i18n } = useTranslation();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showAttachments, setShowAttachments] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const actionsRef = useRef<HTMLDetailsElement>(null);
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();
  const { data: legacyAttachments } = useAttachments(task.attachment_count === undefined ? task.id : undefined);
  const attachmentCount = task.attachment_count ?? legacyAttachments?.length ?? 0;

  useEffect(() => {
    if (!confirmDelete) return;
    const timer = window.setTimeout(() => setConfirmDelete(false), 3000);
    return () => window.clearTimeout(timer);
  }, [confirmDelete]);

  useEffect(() => {
    if (!compact || !actionsOpen) return;

    const closeOutside = (event: PointerEvent) => {
      const menu = actionsRef.current;
      if (menu?.open && !menu.contains(event.target as Node)) menu.open = false;
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [actionsOpen, compact]);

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

  const statusControl = (
    <StatusBadgeDropdown status={task.status} onChangeStatus={handleSelectStatus} variant="checkbox" size="md" />
  );
  const statusAndPriority = (
    <>
      <StatusBadgeDropdown status={task.status} onChangeStatus={handleSelectStatus} />
      <span className={`badge badge-${task.priority}`}>{t(`priority.with_emoji.${task.priority}`)}</span>
    </>
  );
  const taskTitleClass = `${styles.taskTitle} ${task.status === 'completed' ? styles.taskTitleCompleted : ''}`;
  const description = descPreview && (
    <p className={styles.taskDesc} title={task.description ?? undefined}>{descPreview}</p>
  );
  const tags = task.task_tags ?? [];
  const attachmentIcon = (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
    </svg>
  );
  const attachmentToggle = attachmentCount > 0 && (
    <button
      type="button"
      className={`${styles.attachmentToggleBtn} ${showAttachments ? styles.attachmentToggleActive : ''}`}
      aria-expanded={showAttachments}
      onClick={() => setShowAttachments((visible) => !visible)}
    >
      {attachmentIcon}
      {attachmentCount} {t('attachment.section_title').toLowerCase()}
    </button>
  );
  const attachmentsPanel = !compact && showAttachments && (
    <div className={styles.attachmentsPanel}>
      <AttachmentList taskId={task.id} />
      <AttachmentUpload taskId={task.id} />
    </div>
  );

  const taskActions = (
    <>
      <button
        type="button"
        className={`${styles.attachmentToggleBtn} ${showAttachments ? styles.attachmentToggleActive : ''}`}
        aria-label={t('attachment.section_title')}
        title={t('attachment.section_title')}
        aria-expanded={showAttachments}
        onClick={() => {
          setShowAttachments((visible) => compact || !visible);
          const menu = actionsRef.current;
          if (menu) {
            menu.open = false;
            menu.querySelector('summary')?.focus();
          }
        }}
      >
        {attachmentIcon}
        {!compact && attachmentCount > 0 && attachmentCount}
      </button>
      <button
        type="button"
        id={`edit-task-${task.id}`}
        className={`${styles.actionBtn} ${styles.editBtn}`}
        aria-label={t('common.edit_task')}
        title={t('common.edit_task')}
        onClick={() => {
          if (actionsRef.current) actionsRef.current.open = false;
          onEdit(task);
        }}
      >
        <EditIcon size={14} />
      </button>
      <button
        type="button"
        id={`delete-task-${task.id}`}
        className={`${styles.actionBtn} ${styles.deleteBtn} ${confirmDelete ? styles.deleteBtnConfirm : ''}`}
        aria-label={t(confirmDelete ? 'attachment.confirm_delete' : 'quick_ai.btn_delete_task')}
        title={t(confirmDelete ? 'task_list.confirm_delete_hint' : 'quick_ai.btn_delete_task')}
        onClick={handleDelete}
        disabled={deleteTask.isPending}
      >
        {deleteTask.isPending ? (
          <div className="spinner" style={{ width: 12, height: 12 }} />
        ) : (
          <>
            <TrashIcon size={14} />
            {confirmDelete && <span>{t('task_list.confirm_action')}</span>}
          </>
        )}
      </button>
    </>
  );

  if (compact) {
    const locale = i18n.language.startsWith('en') ? 'en-US' : 'vi-VN';
    const dates = [
      { key: 'start', value: task.start_date, label: t('form.start_date'), icon: '▦' },
      { key: 'due', value: task.due_date, label: t('form.due_date'), icon: '⏰' },
      { key: 'done', value: task.completed_at, label: t('task_list.completed_date'), icon: '✓' },
    ];

    return (
      <div className={styles.taskItemWrap}>
        <div className={styles.compactTask}>
          <div className={styles.compactHeading}>
            {statusControl}
            <h3 className={taskTitleClass}>
              <button type="button" className={styles.compactTitle} title={task.title} onClick={() => onEdit(task)}>
                {task.title}
              </button>
            </h3>
            <details
              ref={actionsRef}
              className={styles.compactActions}
              onToggle={(event) => {
                const open = event.currentTarget.open;
                setActionsOpen(open);
                if (!open) setConfirmDelete(false);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape' && event.currentTarget.open) {
                  event.currentTarget.open = false;
                  event.currentTarget.querySelector('summary')?.focus();
                }
              }}
            >
              <summary className={styles.compactActionsTrigger} aria-label={t('task_list.card_actions')}>
                <span aria-hidden="true">⋯</span>
              </summary>
              <div className={styles.compactActionsMenu}>{taskActions}</div>
            </details>
          </div>
          {tags.length > 0 && (
            <div className={styles.compactTags}>
              {tags.slice(0, 3).map(({ tag_id, tags: tag }) => (
                <span key={tag_id} title={tag?.name} className={styles.compactTag} style={{ color: tag?.color || undefined }}>
                  {tag?.name}
                </span>
              ))}
              {tags.length > 3 && (
                <button type="button" className={styles.moreTags} aria-label={t('task_list.more_tags', { count: tags.length - 3 })} onClick={() => onEdit(task)}>
                  +{tags.length - 3}
                </button>
              )}
            </div>
          )}
          <div className={styles.compactBadges}>{statusAndPriority}</div>
          {description && <div className={styles.compactDescription}>{description}</div>}
          {dates.some(({ value }) => Boolean(value)) && <div className={styles.compactDates}>
            {dates.map(({ key, value, label, icon }) => {
              const isCompletion = key === 'done';
              const dateText = value && new Date(isCompletion ? value : value.slice(0, 10)).toLocaleDateString(locale, {
                day: '2-digit',
                month: '2-digit',
                year: '2-digit',
                timeZone: isCompletion ? undefined : 'UTC',
              });
              return (
                <span key={key} className={isCompletion ? styles.metaDone : key === 'due' && isOverdue ? styles.metaOverdue : undefined}>
                  {value && <time dateTime={value} aria-label={`${label}: ${dateText}`}>
                    <span aria-hidden="true">{icon}</span> {dateText}
                  </time>}
                </span>
              );
            })}
          </div>}
          {attachmentToggle && <div className={styles.compactAttachments}>{attachmentToggle}</div>}
        </div>
        {showAttachments && createPortal(
          <Modal isOpen onClose={() => setShowAttachments(false)} title={t('attachment.section_title')}>
            <div className={styles.compactAttachmentContent}>
              <AttachmentList taskId={task.id} />
              <AttachmentUpload taskId={task.id} />
            </div>
          </Modal>,
          document.body,
        )}
      </div>
    );
  }

  return (
    <div className={styles.taskItemWrap}>
      <div className={`${styles.taskItem} ${task.status === 'completed' ? styles.taskCompleted : ''}`} style={{ border: 'none', background: 'transparent' }}>
        {/* Left: Status Checkbox Dropdown */}
        {statusControl}

        {/* Info */}
        <div className={styles.taskMain}>
          <div className={styles.taskHeader}>
            <h3 className={taskTitleClass}>
              {task.title}
            </h3>
            <div className={styles.taskBadges}>
              {/* Quick Status Dropdown Badge */}
              {statusAndPriority}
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

          {description}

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
            {attachmentToggle}
          </div>
        </div>

        {/* Right: actions */}
        <div className={`${styles.taskActions} ${confirmDelete || showAttachments ? styles.taskActionsVisible : ''}`}>
          {taskActions}
        </div>
      </div>

      {/* Expandable Attachments Panel */}
      {attachmentsPanel}
    </div>
  );
}

