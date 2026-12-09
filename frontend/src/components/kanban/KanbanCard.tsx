import React, { useState, useMemo } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useTranslation } from 'react-i18next';
import { useDeleteTask } from '../../hooks/useTasks';
import { toast } from '../../store/toastStore';
import type { Task } from '../../types';
import { EditIcon, TrashIcon } from '../common/Icons';
import styles from './KanbanCard.module.css';

interface KanbanCardProps {
  task: Task;
  onEdit: (task: Task) => void;
  isOverlay?: boolean;
}

export default function KanbanCard({ task, onEdit, isOverlay = false }: KanbanCardProps) {
  const { t } = useTranslation();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const deleteTask = useDeleteTask();

  const descPreview = useMemo(() => {
    if (!task.description) return null;
    return task.description.replace(/[\r\n]+/g, ' ').trim();
  }, [task.description]);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    data: {
      type: 'Task',
      task,
    },
    disabled: isOverlay,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const handleDelete = async (e: React.MouseEvent) => {
    e.stopPropagation();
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

  const handleEditClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onEdit(task);
  };

  const formatDate = (date: string | null) => {
    if (!date) return null;
    return new Date(date).toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
    });
  };

  const isOverdue =
    task.due_date &&
    task.status !== 'completed' &&
    new Date(task.due_date) < new Date();

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={`
        ${styles.kanbanCard}
        ${isDragging ? styles.kanbanCardDragging : ''}
        ${isOverlay ? styles.kanbanCardOverlay : ''}
        ${task.status === 'completed' ? styles.cardCompleted : ''}
      `}
      onClick={() => {
        if (!isDragging && !isOverlay) {
          onEdit(task);
        }
      }}
    >
      {/* Card Header */}
      <div className={styles.cardHeader}>
        <h4 className={styles.cardTitle}>{task.title}</h4>
        <div className={`${styles.cardActions} ${confirmDelete ? styles.cardActionsVisible : ''}`} onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            className={`${styles.actionBtn} ${styles.editBtn}`}
            onClick={handleEditClick}
            title="Sửa công việc"
            aria-label="Sửa công việc"
          >
            <EditIcon size={13} />
          </button>
          <button
            type="button"
            className={`${styles.actionBtn} ${styles.deleteBtn} ${confirmDelete ? styles.deleteBtnConfirm : ''}`}
            onClick={handleDelete}
            disabled={deleteTask.isPending}
            title={confirmDelete ? 'Bấm lần nữa để xác nhận xoá' : 'Xoá công việc'}
            aria-label={confirmDelete ? 'Xác nhận xoá' : 'Xoá công việc'}
          >
            {deleteTask.isPending ? (
              <div className="spinner" style={{ width: 11, height: 11 }} />
            ) : confirmDelete ? (
              <>
                <TrashIcon size={13} />
                <span>Xác nhận</span>
              </>
            ) : (
              <TrashIcon size={13} />
            )}
          </button>
        </div>
      </div>

      {/* Description Preview */}
      {descPreview && (
        <p className={styles.cardDesc} title={task.description ?? undefined}>{descPreview}</p>
      )}

      {/* Badges */}
      <div className={styles.cardBadges}>
        <span className={`badge badge-${task.priority}`}>
          {t(`priority.with_emoji.${task.priority}`)}
        </span>

        {task.project && (
          <span
            className={styles.tagBadge}
            style={{
              background: task.project.color ? `${task.project.color}18` : 'rgba(124, 95, 245, 0.15)',
              color: task.project.color ?? 'var(--color-accent)',
              border: `1px solid ${task.project.color ? `${task.project.color}40` : 'var(--color-accent)'}`,
              fontWeight: 600,
            }}
          >
            📁 {task.project.name}
          </span>
        )}

        {(task.task_tags ?? []).map((tt) => (
          <span
            key={tt.tag_id}
            className={styles.tagBadge}
            style={{
              background: tt.tags?.color ? `${tt.tags.color}18` : 'var(--color-surface-2)',
              color: tt.tags?.color ?? 'var(--color-text-muted)',
              border: `1px solid ${tt.tags?.color ? `${tt.tags.color}40` : 'var(--color-border)'}`,
            }}
          >
            🏷️ {tt.tags?.name}
          </span>
        ))}
      </div>

      {/* Meta Info */}
      {(task.start_date || task.due_date || task.start_time) && (
        <div className={styles.cardMeta}>
          {task.due_date && (
            <span className={`${styles.metaItem} ${isOverdue ? styles.metaOverdue : ''}`}>
              ⏰ {formatDate(task.due_date)}
              {task.end_time && ` (${task.end_time.slice(0, 5)})`}
              {isOverdue && ' · Quá hạn'}
            </span>
          )}
          {!task.due_date && task.start_date && (
            <span className={styles.metaItem}>
              📅 {formatDate(task.start_date)}
              {task.start_time && ` (${task.start_time.slice(0, 5)})`}
            </span>
          )}
          {task.completed_at && (
            <span className={`${styles.metaItem} ${styles.metaDone}`}>
              ✅ Đã xong
            </span>
          )}
        </div>
      )}
    </div>
  );
}
