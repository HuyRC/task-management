import { useState } from 'react';
import {
  useToggleRecurringTask,
  useTriggerRecurringTask,
  useUpdateRecurringTask,
  useDeleteRecurringTask,
} from './useRecurringTasks';
import { getLocalTodayStr } from '../utils/recurrenceLabel';
import type { RecurrenceFormState } from '../components/tasks/RecurringSelector';
import { toast } from '../store/toastStore';
import type { RecurringTask, TaskPriority } from '../types';

export function formatShortRecurringDate(d: string | null | undefined, isEn: boolean): string {
  if (!d) return '—';
  const clean = d.slice(0, 10).split('-');
  if (clean.length !== 3) return d;
  return isEn ? `${clean[1]}/${clean[2]}/${clean[0]}` : `${clean[2]}/${clean[1]}/${clean[0]}`;
}

export function useRecurringRuleActions(isEn: boolean, onTriggered?: (id: string) => void) {
  const toggleRule = useToggleRecurringTask();
  const triggerNow = useTriggerRecurringTask();
  const updateRule = useUpdateRecurringTask();
  const deleteRule = useDeleteRecurringTask();

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [triggeringId, setTriggeringId] = useState<string | null>(null);

  const [editingRule, setEditingRule] = useState<RecurringTask | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPriority, setEditPriority] = useState<TaskPriority>('medium');
  const [editProjectId, setEditProjectId] = useState('');
  const [editStartDate, setEditStartDate] = useState('');
  const [editStartTime, setEditStartTime] = useState('');
  const [editEndTime, setEditEndTime] = useState('');
  const [editRecurrence, setEditRecurrence] = useState<RecurrenceFormState>({
    type: 'daily',
    intervalValue: 1,
    daysOfWeek: [],
    dayOfMonth: 1,
    endDate: '',
    maxOccurrences: '',
  });

  const openEditModal = (rule: RecurringTask) => {
    setEditingRule(rule);
    setEditTitle(rule.title);
    setEditPriority(rule.priority);
    setEditProjectId(rule.project_id ?? '');
    setEditStartDate(rule.start_date ? rule.start_date.slice(0, 10) : getLocalTodayStr());
    setEditStartTime(rule.start_time ? rule.start_time.slice(0, 5) : '');
    setEditEndTime(rule.end_time ? rule.end_time.slice(0, 5) : '');
    setEditRecurrence({
      type: rule.recurrence_type,
      intervalValue: rule.interval_value ?? 1,
      daysOfWeek: rule.days_of_week ?? [],
      dayOfMonth: rule.day_of_month ?? 1,
      monthOfYear: rule.month_of_year ?? (rule.start_date ? Number(rule.start_date.slice(5, 7)) : undefined),
      endDate: rule.end_date ? rule.end_date.slice(0, 10) : '',
      maxOccurrences: rule.max_occurrences ? String(rule.max_occurrences) : '',
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRule || !editTitle.trim()) return;

    if (editRecurrence.type === 'none') {
      toast.error(isEn ? 'Please select a repeat frequency or delete the rule' : 'Vui lòng chọn chu kỳ lặp hoặc xóa lịch này');
      return;
    }
    if (editRecurrence.endDate && editStartDate && editRecurrence.endDate < editStartDate) {
      toast.error(isEn ? 'End date cannot be before start date' : 'Ngày kết thúc lặp không được ở trước ngày bắt đầu');
      return;
    }
    if (editStartTime && editEndTime && editEndTime < editStartTime) {
      toast.error(isEn ? 'End time cannot be before start time' : 'Giờ kết thúc không được ở trước giờ bắt đầu');
      return;
    }

    try {
      const parsedMax = editRecurrence.maxOccurrences
        ? parseInt(editRecurrence.maxOccurrences, 10)
        : null;
      await updateRule.mutateAsync({
        id: editingRule.id,
        payload: {
          title: editTitle.trim(),
          priority: editPriority,
          project_id: editProjectId || null,
          start_date: editStartDate || undefined,
          start_time: editStartTime || null,
          end_time: editEndTime || null,
          recurrence_type: editRecurrence.type,
          interval_value: editRecurrence.intervalValue,
          days_of_week: editRecurrence.type === 'weekly' ? editRecurrence.daysOfWeek : null,
          day_of_month:
            editRecurrence.type === 'monthly' || editRecurrence.type === 'yearly'
              ? editRecurrence.dayOfMonth
              : null,
          month_of_year:
            editRecurrence.type === 'yearly'
              ? (editRecurrence.monthOfYear ?? (editStartDate ? Number(editStartDate.slice(5, 7)) : null))
              : null,
          end_date: editRecurrence.endDate || null,
          max_occurrences: parsedMax && parsedMax > 0 ? parsedMax : null,
        },
      });
      toast.success(isEn ? 'Recurring schedule updated' : 'Đã cập nhật lịch định kỳ');
      setEditingRule(null);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : (isEn ? 'Failed to update rule' : 'Không thể cập nhật lịch'));
    }
  };

  const handleToggle = async (id: string) => {
    try {
      const updated = await toggleRule.mutateAsync(id);
      toast.success(
        updated.is_active
          ? (isEn ? 'Recurring rule resumed' : 'Đã bật lại lịch định kỳ')
          : (isEn ? 'Recurring rule paused' : 'Đã tạm dừng lịch định kỳ')
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : (isEn ? 'Could not update rule' : 'Không thể cập nhật'));
    }
  };

  const handleTrigger = async (id: string, title: string) => {
    setTriggeringId(id);
    try {
      await triggerNow.mutateAsync(id);
      onTriggered?.(id);
      toast.success(
        isEn ? `Created task "${title}" for today` : `Đã tạo task "${title}" cho hôm nay`
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : (isEn ? 'Could not create task' : 'Không thể tạo task'));
    } finally {
      setTriggeringId(null);
    }
  };

  const handleDelete = async (id: string, title: string) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      setTimeout(() => setConfirmDeleteId((prev) => (prev === id ? null : prev)), 3000);
      return;
    }
    try {
      await deleteRule.mutateAsync(id);
      setConfirmDeleteId(null);
      toast.success(
        isEn
          ? `Deleted recurring rule "${title}" (past tasks kept)`
          : `Đã xóa lịch "${title}" (các task cũ vẫn được giữ)`
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : (isEn ? 'Delete failed' : 'Không thể xóa'));
    }
  };

  return {
    confirmDeleteId,
    setConfirmDeleteId,
    triggeringId,
    editingRule,
    setEditingRule,
    editTitle,
    setEditTitle,
    editPriority,
    setEditPriority,
    editProjectId,
    setEditProjectId,
    editStartDate,
    setEditStartDate,
    editStartTime,
    setEditStartTime,
    editEndTime,
    setEditEndTime,
    editRecurrence,
    setEditRecurrence,
    isSavingEdit: updateRule.isPending,
    openEditModal,
    handleSaveEdit,
    handleToggle,
    handleTrigger,
    handleDelete,
  };
}
