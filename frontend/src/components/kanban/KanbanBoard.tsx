import { useState, useMemo } from 'react';
import {
  DndContext,
  DragOverlay,
  closestCorners,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragStartEvent,
  type DragEndEvent,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { useTranslation } from 'react-i18next';
import { useUpdateTask } from '../../hooks/useTasks';
import { useMobileViewport } from '../../hooks/useMobileViewport';
import type { Task, TaskStatus } from '../../types';
import KanbanColumn from './KanbanColumn';
import KanbanCard from './KanbanCard';
import KanbanDateFilter, {
  type KanbanScope,
  type KanbanDateRange,
} from './KanbanDateFilter';
import { getWeekRange, getMonthRange } from './kanbanDateUtils';
import styles from './KanbanBoard.module.css';

interface KanbanBoardProps {
  tasks: Task[]; // Pre-filtered by search, priority, and tags from TasksPage
  onEdit: (task: Task) => void;
  onQuickAdd: (status: TaskStatus) => void;
}

const COLUMNS: { id: TaskStatus; colorVar: string }[] = [
  { id: 'todo',        colorVar: 'var(--color-todo)' },
  { id: 'in_progress', colorVar: 'var(--color-in-progress)' },
  { id: 'completed',   colorVar: 'var(--color-completed)' },
  { id: 'overdue',     colorVar: 'var(--color-overdue)' },
];

// --- Utilities ---

/**
 * Determines whether a task overlaps with a given date range [start, end].
 */
function isInRange(task: Task, range: KanbanDateRange): boolean {
  const { start, end } = range;
  if (!task.start_date && !task.due_date) return false;

  const refDate = task.start_date ?? task.due_date!;
  const taskStart = task.start_date ?? refDate;
  const taskEnd   = task.due_date   ?? refDate;

  // Intersect check: taskStart <= end && taskEnd >= start
  return taskStart <= end && taskEnd >= start;
}

// --- Component ---

export default function KanbanBoard({
  tasks,
  onEdit,
  onQuickAdd,
}: KanbanBoardProps) {
  const { t } = useTranslation();
  const updateTask = useUpdateTask();
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const isMobile = useMobileViewport();

  // Date filtering state
  const [scope, setScope] = useState<KanbanScope>('week');
  const [offset, setOffset] = useState(0);

  // Compute active range based on scope and offset
  const range: KanbanDateRange = useMemo(
    () => (scope === 'week' ? getWeekRange(offset) : getMonthRange(offset)),
    [scope, offset]
  );

  // Filter tasks intersecting the active range
  const displayedTasks = useMemo(() => {
    return tasks.filter((task) => isInRange(task, range));
  }, [tasks, range]);

  // Group by status
  const tasksByStatus = useMemo(() => {
    const map: Record<TaskStatus, Task[]> = {
      todo: [], in_progress: [], completed: [], overdue: [],
    };
    displayedTasks.forEach((task) => {
      if (map[task.status]) map[task.status].push(task);
      else map.todo.push(task);
    });
    return map;
  }, [displayedTasks]);

  // DnD sensors
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragStart = (event: DragStartEvent) => {
    const task = tasks.find((t) => t.id === event.active.id);
    if (task) setActiveTask(task);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveTask(null);
    if (!over) return;

    const activeId = active.id as string;
    const sourceTask = tasks.find((t) => t.id === activeId);
    if (!sourceTask) return;

    let targetStatus: TaskStatus | null = null;

    if (over.data.current?.type === 'Column') {
      targetStatus = over.data.current.status as TaskStatus;
    } else if (COLUMNS.some((col) => col.id === over.id)) {
      targetStatus = over.id as TaskStatus;
    } else if (over.data.current?.type === 'Task') {
      targetStatus = over.data.current.task.status as TaskStatus;
    } else {
      const overTask = tasks.find((t) => t.id === over.id);
      if (overTask) targetStatus = overTask.status;
    }

    if (targetStatus && targetStatus !== sourceTask.status) {
      updateTask.mutate({ id: activeId, payload: { status: targetStatus } });
    }
  };

  return (
    <div className={styles.kanbanBoardContainer}>
      {/* Date Filter Bar */}
      <KanbanDateFilter
        scope={scope}
        onScopeChange={(s) => { setScope(s); setOffset(0); }}
        offset={offset}
        onOffsetChange={setOffset}
        range={range}
        taskCount={displayedTasks.length}
      />

      {/* Board */}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setActiveTask(null)}
      >
        <div className={styles.kanbanBoard}>
          {COLUMNS.map((column) => (
            <KanbanColumn
              key={column.id}
              status={column.id}
              title={t(`status.${column.id}`)}
              color={column.colorVar}
              tasks={tasksByStatus[column.id] ?? []}
              onEdit={onEdit}
              onQuickAdd={onQuickAdd}
              isMobile={isMobile}
            />
          ))}
        </div>

        <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.18, 0.67, 0.6, 1.22)' }}>
          {activeTask ? (
            <KanbanCard task={activeTask} onEdit={() => {}} isMobile={isMobile} isOverlay />
          ) : null}
        </DragOverlay>
      </DndContext>
    </div>
  );
}
