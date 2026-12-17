import MaterialIcon from '../common/MaterialIcon';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { useTranslation } from 'react-i18next';
import type { Task, TaskStatus } from '../../types';
import KanbanCard from './KanbanCard';
import styles from './KanbanColumn.module.css';

interface KanbanColumnProps {
  status: TaskStatus;
  title: string;
  color: string;
  tasks: Task[];
  onEdit: (task: Task) => void;
  onQuickAdd: (status: TaskStatus) => void;
  isMobile: boolean;
}

export default function KanbanColumn({
  status,
  title,
  color,
  tasks,
  onEdit,
  onQuickAdd,
  isMobile,
}: KanbanColumnProps) {
  const { t } = useTranslation();
  const { setNodeRef, isOver } = useDroppable({
    id: status,
    data: {
      type: 'Column',
      status,
    },
  });

  const taskIds = tasks.map((t) => t.id);

  return (
    <div
      ref={setNodeRef}
      className={`${styles.kanbanColumn} ${isOver ? styles.kanbanColumnIsOver : ''}`}
    >
      {/* Column Header */}
      <div className={styles.columnHeader}>
        <div className={styles.headerLeft}>
          <span
            className={styles.statusIndicator}
            style={{ backgroundColor: color, color }}
          />
          <h3 className={styles.columnTitle}>{title}</h3>
          <span className={styles.countBadge}>{tasks.length}</span>
        </div>

        <button
          type="button"
          className={styles.addBtnHeader}
          onClick={() => onQuickAdd(status)}
          title={`+ ${t('kanban.add_task')} (${title})`}
        >
          <MaterialIcon icon="Add" size={16} />
        </button>
      </div>

      {/* Card List */}
      <div className={styles.cardList}>
        <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
          {tasks.map((task) => (
            <KanbanCard key={task.id} task={task} onEdit={onEdit} isMobile={isMobile} />
          ))}
        </SortableContext>

        {tasks.length === 0 && (
          <div className={styles.emptyDropZone}>
            <span className={styles.emptyIcon}><MaterialIcon icon="InboxOutlined" size={26} /></span>
            <span>{isOver ? t('kanban.empty_drop_hint') : t('kanban.empty_column')}</span>
          </div>
        )}
      </div>

      {/* Column Footer */}
      <div className={styles.columnFooter}>
        <button
          type="button"
          className={styles.quickAddBtn}
          onClick={() => onQuickAdd(status)}
        >
          <MaterialIcon icon="Add" size={16} />
          <span>{t('kanban.add_task')}</span>
        </button>
      </div>
    </div>
  );
}
