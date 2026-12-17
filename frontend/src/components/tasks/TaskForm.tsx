import MaterialIcon from '../common/MaterialIcon';
import { PriorityIcon } from '../common/Icons';
import { ProgressCircleIcon } from '../common/StatusBadgeDropdown';
import { useForm, useWatch, Controller, type Control } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useEffect, useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useCreateTask, useUpdateTask, useDeleteTask, useTags, useCreateTag, useDeleteTag } from '../../hooks/useTasks';
import { useCreateRecurringTask } from '../../hooks/useRecurringTasks';
import { useProjects } from '../../hooks/useProjects';
import { toast } from '../../store/toastStore';
import type { Task, CreateTaskPayload, TaskStatus } from '../../types';
import type { ParsedQuickTask } from '../../api/ai';
import TimePicker from '../common/pickers/TimePicker';
import DatePicker from '../common/pickers/DatePicker';
import AttachmentList from './AttachmentList';
import AttachmentUpload from './AttachmentUpload';
import RecurringSelector, { type RecurrenceFormState } from './RecurringSelector';
import TimeSlotSuggestPopover from './TimeSlotSuggestPopover';
import TaskFormDropdown from './TaskFormDropdown';
import { getLocalTodayStr } from '../../utils/recurrenceLabel';
import styles from './TaskForm.module.css';

const COLOR_PALETTE = ['#7c5ff5', '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#ec4899'];

type TaskFormData = {
  title: string;
  description?: string;
  status: 'todo' | 'in_progress' | 'completed' | 'overdue';
  priority: 'high' | 'medium' | 'low';
  project_id?: string;
  start_date: string;
  due_date?: string;
  start_time?: string;
  end_time?: string;
};

interface TaskFormProps {
  task?: Task;
  initialData?: ParsedQuickTask;
  defaultStatus?: TaskStatus;
  defaultProjectId?: string;
  onSuccess: () => void;
  onCancel: () => void;
  onDraftSave?: (draft: ParsedQuickTask) => void;
  mobile?: boolean;
}

const today = () => getLocalTodayStr();

const sanitizeDate = (d?: string | null): string => {
  if (!d) return '';
  if (!d.includes('T')) return d;
  const parsed = new Date(d);
  if (isNaN(parsed.getTime())) return d.split('T')[0];
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}`;
};

function TaskTimeSuggestion({
  control,
  taskId,
  tagIds,
  tagNames,
  onSelectSlot,
}: {
  control: Control<TaskFormData>;
  taskId?: string;
  tagIds: string[];
  tagNames: string[];
  onSelectSlot: (start: string, end: string) => void;
}) {
  const [title, description, priority, projectId, startDate, startTime, endTime] = useWatch({
    control,
    name: ['title', 'description', 'priority', 'project_id', 'start_date', 'start_time', 'end_time'],
    exact: true,
  });

  return (
    <TimeSlotSuggestPopover
      excludeTaskId={taskId}
      title={title}
      description={description}
      priority={priority}
      projectId={projectId || null}
      tagIds={tagIds}
      tagNames={tagNames}
      targetDate={sanitizeDate(startDate) || today()}
      currentStartTime={startTime}
      currentEndTime={endTime}
      onSelectSlot={onSelectSlot}
    />
  );
}

function TaskDueDatePicker({ control, error }: { control: Control<TaskFormData>; error: boolean }) {
  const startDate = useWatch({ control, name: 'start_date', exact: true });
  return (
    <Controller
      control={control}
      name="due_date"
      render={({ field }) => (
        <DatePicker
          id="task-due"
          value={field.value}
          onChange={field.onChange}
          error={error}
          placeholder="YYYY-MM-DD"
          minDate={startDate}
        />
      )}
    />
  );
}

function TaskRecurrenceFields({
  control,
  value,
  onChange,
}: {
  control: Control<TaskFormData>;
  value: RecurrenceFormState;
  onChange: (next: RecurrenceFormState) => void;
}) {
  const [startDate, startTime] = useWatch({
    control,
    name: ['start_date', 'start_time'],
    exact: true,
  });
  return <RecurringSelector value={value} onChange={onChange} startDate={startDate || today()} startTime={startTime} />;
}

export default function TaskForm({
  task,
  initialData,
  defaultStatus = 'todo',
  defaultProjectId,
  onSuccess,
  onCancel,
  onDraftSave,
  mobile = false,
}: TaskFormProps) {
  const { t } = useTranslation();
  const isEdit = Boolean(task);
  const createTask = useCreateTask();
  const createRecurring = useCreateRecurringTask();
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();
  const createTag = useCreateTag();
  const deleteTag = useDeleteTag();
  const { data: tags = [] } = useTags();
  const { data: projects = [] } = useProjects();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showAttachmentFields, setShowAttachmentFields] = useState(false);

  useEffect(() => {
    if (!confirmDelete) return;
    const timeout = window.setTimeout(() => setConfirmDelete(false), 3500);
    return () => window.clearTimeout(timeout);
  }, [confirmDelete]);

  const handleDeleteTask = async () => {
    if (!task?.id) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    try {
      await deleteTask.mutateAsync(task.id);
      toast.success(t('task.delete_success', { defaultValue: `Đã xóa task “${task.title}”` }));
      onSuccess();
    } catch {
      toast.error(t('task.delete_error', { defaultValue: 'Không thể xóa task. Vui lòng thử lại.' }));
    }
  };

  // Dynamic schema with translations
  const schema = useMemo(
    () =>
      z.object({
        title: z.string().trim().min(1, t('form.err_title_required')),
        description: z.string().trim().optional(),
        status: z.enum(['todo', 'in_progress', 'completed', 'overdue']),
        priority: z.enum(['high', 'medium', 'low']),
        project_id: z.string().optional(),
        // start_date is required by the database schema
        start_date: z.string().min(1, t('form.err_start_date_required')),
        due_date: z.string().optional(),
        start_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional().or(z.literal('')),
        end_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional().or(z.literal('')),
      }).refine((d) => {
        if (d.start_date && d.due_date) return d.due_date >= d.start_date;
        return true;
      }, { message: t('form.err_due_date_after'), path: ['due_date'] })
        .refine((d) => {
          // Validate end_time is not earlier than start_time when on the same date
          if (d.start_date && d.due_date && d.start_date === d.due_date && d.start_time && d.end_time) {
            return d.end_time >= d.start_time;
          }
          return true;
        }, { message: t('form.err_end_time_after'), path: ['end_time'] }),
    [t]
  );

  // Selected tag IDs state
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>(() =>
    task?.task_tags?.map((tt) => tt.tags?.id).filter(Boolean) ?? initialData?.tag_ids ?? []
  );

  // New Tag Creation Form state
  const [showAddTag, setShowAddTag] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState(COLOR_PALETTE[0]);

  // Recurring rule state (Create mode & QuickAI draft mode)
  const buildRecurrenceState = (rec?: ParsedQuickTask['recurrence']): RecurrenceFormState => {
    if (!rec) {
      return {
        type: 'none',
        intervalValue: 1,
        daysOfWeek: [],
        dayOfMonth: new Date().getDate(),
        endDate: '',
        maxOccurrences: '',
      };
    }
    return {
      type: rec.recurrence_type,
      intervalValue: rec.interval_value ?? 1,
      daysOfWeek: rec.days_of_week ?? [],
      dayOfMonth: rec.day_of_month ?? new Date().getDate(),
      monthOfYear: rec.month_of_year ?? undefined,
      endDate: rec.end_date ? rec.end_date.slice(0, 10) : '',
      maxOccurrences: rec.max_occurrences ? String(rec.max_occurrences) : '',
    };
  };

  const [recurrence, setRecurrence] = useState<RecurrenceFormState>(() =>
    buildRecurrenceState(initialData?.recurrence)
  );

  const defaultValues = useMemo<TaskFormData>(() => ({
    title: task?.title ?? initialData?.title ?? '',
    description: task?.description ?? initialData?.description ?? '',
    status: task?.status ?? defaultStatus,
    priority: task?.priority ?? initialData?.priority ?? 'medium',
    project_id: task?.project_id ?? initialData?.project_id ?? defaultProjectId ?? '',
    start_date: sanitizeDate(task?.start_date ?? initialData?.start_date) || today(),
    due_date: sanitizeDate(task?.due_date ?? initialData?.due_date),
    // Postgres returns HH:MM:SS; the time picker expects HH:MM.
    start_time: (task?.start_time ?? initialData?.start_time)?.slice(0, 5) ?? '',
    end_time: (task?.end_time ?? initialData?.end_time)?.slice(0, 5) ?? '',
  }), [task, initialData, defaultStatus, defaultProjectId]);
  const [previousDefaults, setPreviousDefaults] = useState(defaultValues);

  if (previousDefaults !== defaultValues) {
    setPreviousDefaults(defaultValues);
    setSelectedTagIds(task?.task_tags?.map((tt) => tt.tags?.id).filter(Boolean) ?? initialData?.tag_ids ?? []);
    setRecurrence(buildRecurrenceState(initialData?.recurrence));
  }

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
    reset,
    setError,
    setValue,
  } = useForm<TaskFormData>({
    resolver: zodResolver(schema),
    defaultValues,
  });

  useEffect(() => {
    reset(defaultValues);
  }, [defaultValues, reset]);

  const toggleTagSelection = (tagId: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
    );
  };

  const handleCreateNewTag = async () => {
    if (!newTagName.trim()) return;
    try {
      const created = await createTag.mutateAsync({
        name: newTagName.trim(),
        color: newTagColor,
      });
      setSelectedTagIds((prev) => [...prev, created.id]);
      setNewTagName('');
      setShowAddTag(false);
      toast.success(`Đã tạo tag "${created.name}"`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Không tạo được tag');
    }
  };

  const selectedTagNames = useMemo(
    () =>
      selectedTagIds
        .map((id) => tags.find((tg) => tg.id === id)?.name)
        .filter((n): n is string => Boolean(n)),
    [selectedTagIds, tags]
  );

  const onSubmit = async (data: TaskFormData) => {
    try {
      const payload: CreateTaskPayload = {
        ...data,
        title: data.title,
        start_date: sanitizeDate(data.start_date) || today(),
        due_date: sanitizeDate(data.due_date) || null,
        project_id: data.project_id || null,
        // Time: empty string becomes null (interpreted as "all day")
        start_time: data.start_time || null,
        end_time: data.end_time || null,
        tag_ids: selectedTagIds,
      };

      if (onDraftSave) {
        const effectiveStart = sanitizeDate(data.start_date) || today();
        const effectiveEnd = sanitizeDate(recurrence.endDate) || null;
        if (recurrence.type !== 'none') {
          if (data.start_time && data.end_time && data.end_time < data.start_time) {
            setError('end_time', { message: t('form.err_end_time_after') });
            return;
          }
          if (effectiveEnd && effectiveEnd < effectiveStart) {
            toast.error('Ngày kết thúc lặp không được ở trước ngày bắt đầu');
            return;
          }
        }
        const parsedMax = recurrence.maxOccurrences ? parseInt(recurrence.maxOccurrences, 10) : null;
        onDraftSave({
          title: data.title,
          description: data.description?.trim() || null,
          priority: data.priority,
          start_date: effectiveStart,
          due_date: sanitizeDate(data.due_date) || null,
          start_time: data.start_time || null,
          end_time: data.end_time || null,
          project_id: data.project_id || null,
          tag_ids: selectedTagIds,
          recurrence:
            recurrence.type === 'none'
              ? null
              : {
                recurrence_type: recurrence.type,
                interval_value: recurrence.intervalValue,
                days_of_week: recurrence.type === 'weekly' ? recurrence.daysOfWeek : null,
                day_of_month:
                  recurrence.type === 'monthly' || recurrence.type === 'yearly'
                    ? recurrence.dayOfMonth
                    : null,
                month_of_year:
                  recurrence.type === 'yearly'
                    ? (recurrence.monthOfYear ?? Number(effectiveStart.slice(5, 7)))
                    : null,
                end_date: effectiveEnd,
                max_occurrences: parsedMax && parsedMax > 0 ? parsedMax : null,
              },
        });
        return;
      }

      if (isEdit && task) {
        await updateTask.mutateAsync({ id: task.id, payload });
      } else if (recurrence.type !== 'none') {
        if (data.start_time && data.end_time && data.end_time < data.start_time) {
          setError('end_time', { message: t('form.err_end_time_after') });
          return;
        }
        const effectiveStart = sanitizeDate(data.start_date) || today();
        const effectiveEnd = sanitizeDate(recurrence.endDate) || null;
        if (effectiveEnd && effectiveEnd < effectiveStart) {
          toast.error('Ngày kết thúc lặp không được ở trước ngày bắt đầu');
          return;
        }
        const parsedMax = recurrence.maxOccurrences
          ? parseInt(recurrence.maxOccurrences, 10)
          : null;
        await createRecurring.mutateAsync({
          title: data.title,
          description: data.description || null,
          priority: data.priority,
          project_id: data.project_id || null,
          tag_ids: selectedTagIds,
          start_date: effectiveStart,
          start_time: data.start_time || null,
          end_time: data.end_time || null,
          recurrence_type: recurrence.type,
          interval_value: recurrence.intervalValue,
          days_of_week: recurrence.type === 'weekly' ? recurrence.daysOfWeek : null,
          day_of_month:
            recurrence.type === 'monthly' || recurrence.type === 'yearly'
              ? recurrence.dayOfMonth
              : null,
          month_of_year:
            recurrence.type === 'yearly'
              ? (recurrence.monthOfYear ?? Number(effectiveStart.slice(5, 7)))
              : null,
          end_date: effectiveEnd,
          max_occurrences: parsedMax && parsedMax > 0 ? parsedMax : null,
          is_active: true,
        });
        toast.success(`🔁 Đã tạo lịch định kỳ "${data.title}"`);
      } else {
        await createTask.mutateAsync(payload);
      }
      onSuccess();
    } catch (err: unknown) {
      setError('root', {
        message: err instanceof Error ? err.message : 'Đã xảy ra lỗi',
      });
    }
  };


  const titleField = (
    <div className="form-group">
      <label className="form-label" htmlFor="task-title">
        {t('form.title_label')} <span style={{ color: 'var(--color-overdue)' }}>*</span>
      </label>
      <input
        id="task-title"
        type="text"
        className="form-input"
        placeholder={t('form.title_placeholder')}
        autoFocus={!mobile}
        {...register('title')}
      />
      {errors.title && <p className="form-error">{errors.title.message}</p>}
    </div>
  );

  const descriptionField = (
    <div className="form-group">
      <label className="form-label" htmlFor="task-desc">{t('form.desc_label')}</label>
      <textarea
        id="task-desc"
        className="form-textarea"
        placeholder={t('form.desc_placeholder')}
        rows={mobile ? 3 : isEdit ? 5 : 4}
        style={{ resize: 'vertical' }}
        {...register('description')}
      />
    </div>
  );

  const tagFields = (
    <div className="form-group">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <label className="form-label">Gán Nhãn (Tags)</label>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ fontSize: '12px', padding: '2px 8px' }}
          onClick={() => setShowAddTag((v) => !v)}
        >
          <MaterialIcon icon={showAddTag ? 'Close' : 'Add'} size={14} /> {showAddTag ? 'Đóng' : 'Tạo Tag mới'}
        </button>
      </div>

      {showAddTag && (
        <div style={{ padding: '10px 12px', borderRadius: 'var(--radius-md)', background: 'var(--color-surface-2)', border: '1.5px solid var(--color-border)', display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '8px' }}>
          <div style={{ display: 'flex', gap: '8px' }}>
            <input
              type="text"
              className="form-input"
              style={{ height: '34px', fontSize: '13px' }}
              placeholder="Tên Tag mới (VD: Học tập)..."
              value={newTagName}
              onChange={(e) => setNewTagName(e.target.value)}
            />
            <button type="button" className="btn btn-primary btn-sm" onClick={handleCreateNewTag} disabled={createTag.isPending || !newTagName.trim()}>
              {createTag.isPending ? 'Đang tạo...' : 'Tạo'}
            </button>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>Màu đại diện:</span>
            <div style={{ display: 'flex', gap: '6px' }}>
              {COLOR_PALETTE.map((c) => (
                <button key={c} type="button" onClick={() => setNewTagColor(c)} style={{ width: '20px', height: '20px', borderRadius: '50%', background: c, border: newTagColor === c ? '2px solid var(--color-text)' : '1px solid transparent', cursor: 'pointer', transform: newTagColor === c ? 'scale(1.15)' : 'scale(1)', transition: 'transform 0.1s ease' }} />
              ))}
            </div>
          </div>
        </div>
      )}

      <div className={styles.tagPillsWrapper}>
        <div className={styles.tagPills}>
          {tags.length === 0 && (
            <p style={{ fontSize: '12px', color: 'var(--color-text-muted)', margin: 0 }}>Chưa có tag nào. Hãy tạo tag đầu tiên →</p>
          )}
          {tags.map((tag) => {
            const active = selectedTagIds.includes(tag.id);
            return (
              <span
                key={tag.id}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 6px 3px 10px', borderRadius: '9999px', fontSize: '12px', fontWeight: active ? '600' : '400', border: `1.5px solid ${active ? (tag.color ?? 'var(--color-accent)') : 'var(--color-border)'}`, background: active ? (tag.color ? `${tag.color}25` : 'var(--color-accent-muted)') : 'var(--color-surface-2)', color: active ? (tag.color ?? 'var(--color-accent)') : 'var(--color-text-muted)', transition: 'all 0.15s ease', userSelect: 'none' }}
              >
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', flexShrink: 0, background: tag.color ?? '#6b7280' }} />
                <button type="button" onClick={() => toggleTagSelection(tag.id)} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'inherit', font: 'inherit', fontWeight: 'inherit', lineHeight: 1 }} title={active ? 'Bỏ chọn tag' : 'Chọn tag'}>
                  {tag.name}{active && <MaterialIcon icon="Check" size={13} />}
                </button>
                <button
                  type="button"
                  onClick={async (e) => {
                    e.stopPropagation();
                    try {
                      await deleteTag.mutateAsync(tag.id);
                      setSelectedTagIds((prev) => prev.filter((id) => id !== tag.id));
                      toast.success(`Đã xóa tag "${tag.name}"`);
                    } catch {
                      toast.error('Không thể xoá tag này. Vui lòng thử lại.');
                    }
                  }}
                  title="Xoá tag"
                  style={{ background: 'none', border: 'none', padding: '0 2px', cursor: 'pointer', lineHeight: 1, color: 'var(--color-text-muted)', fontSize: '11px', opacity: 0.6, transition: 'opacity 0.15s', flexShrink: 0 }}
                  onMouseEnter={(e) => (e.currentTarget.style.opacity = '1')}
                  onMouseLeave={(e) => (e.currentTarget.style.opacity = '0.6')}
                ><MaterialIcon icon="Close" size={14} /></button>
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );

  const statusFields = (
    <div className={styles.formRow}>
      <div className="form-group">
        <label className="form-label" htmlFor="task-status">{t('status.status_label')}</label>
        <Controller control={control} name="status" render={({ field }) => (
          <TaskFormDropdown id="task-status" value={field.value} onChange={field.onChange} options={[
            { value: 'todo', label: t('status.todo'), icon: <ProgressCircleIcon status="todo" size={14} /> },
            { value: 'in_progress', label: t('status.in_progress'), icon: <ProgressCircleIcon status="in_progress" size={14} /> },
            { value: 'completed', label: t('status.completed'), icon: <ProgressCircleIcon status="completed" size={14} /> },
            { value: 'overdue', label: t('status.overdue'), icon: <ProgressCircleIcon status="overdue" size={14} /> },
          ]} />
        )} />
      </div>
      <div className="form-group">
        <label className="form-label" htmlFor="task-priority">{t('priority.priority_label')}</label>
        <Controller control={control} name="priority" render={({ field }) => (
          <TaskFormDropdown id="task-priority" value={field.value} onChange={field.onChange} options={[
            { value: 'high', label: t('priority.high'), icon: <PriorityIcon priority="high" size={14} /> },
            { value: 'medium', label: t('priority.medium'), icon: <PriorityIcon priority="medium" size={14} /> },
            { value: 'low', label: t('priority.low'), icon: <PriorityIcon priority="low" size={14} /> },
          ]} />
        )} />
      </div>
    </div>
  );

  const projectField = (
    <div className="form-group">
      <label className="form-label" htmlFor="task-project">{t('project.label', 'Dự án')}</label>
      <Controller control={control} name="project_id" render={({ field }) => (
        <TaskFormDropdown
          id="task-project"
          value={field.value ?? ''}
          onChange={field.onChange}
          options={[
            { value: '', label: t('project.no_project', '(Không thuộc dự án nào)') },
            ...projects.map((project) => ({ value: project.id, label: project.name })),
          ]}
        />
      )} />
    </div>
  );

  const dateFields = (
    <>
      <div className={styles.formRow}>
        <div className="form-group">
          <label className="form-label" htmlFor="task-start">
            {t('form.start_date')} <span style={{ color: 'var(--color-overdue)' }}>*</span>
          </label>
          <Controller
            control={control}
            name="start_date"
            render={({ field }) => (
              <DatePicker
                id="task-start"
                value={field.value}
                onChange={field.onChange}
                error={Boolean(errors.start_date)}
                placeholder="YYYY-MM-DD"
              />
            )}
          />
          {errors.start_date && <p className="form-error">{errors.start_date.message}</p>}
        </div>
        <div className="form-group">
          <div className={styles.startTimeLabelRow}>
            <label className="form-label" htmlFor="task-start-time" style={{ marginBottom: 0 }}>
              {t('form.start_time')}
            </label>
            <TaskTimeSuggestion
              control={control}
              taskId={task?.id}
              tagIds={selectedTagIds}
              tagNames={selectedTagNames}
              onSelectSlot={(start, end) => {
                setValue('start_time', start, { shouldValidate: true, shouldDirty: true });
                setValue('end_time', end, { shouldValidate: true, shouldDirty: true });
              }}
            />
          </div>
          <Controller control={control} name="start_time" render={({ field }) => (
            <TimePicker id="task-start-time" value={field.value} onChange={field.onChange} error={Boolean(errors.start_time)} placeholder="--:--" />
          )} />
          {errors.start_time && <p className="form-error">{errors.start_time.message}</p>}
        </div>
      </div>
      <div className={styles.formRow}>
        <div className="form-group">
          <label className="form-label" htmlFor="task-due">{t('form.due_date')}</label>
          <TaskDueDatePicker control={control} error={Boolean(errors.due_date)} />
          {errors.due_date && <p className="form-error">{errors.due_date.message}</p>}
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="task-end-time">{t('form.end_time')}</label>
          <Controller control={control} name="end_time" render={({ field }) => (
            <TimePicker id="task-end-time" value={field.value} onChange={field.onChange} error={Boolean(errors.end_time)} placeholder="--:--" />
          )} />
          {errors.end_time && <p className="form-error">{errors.end_time.message}</p>}
        </div>
      </div>
    </>
  );

  const recurringFields = (
    <TaskRecurrenceFields control={control} value={recurrence} onChange={setRecurrence} />
  );

  const attachmentFields = task?.id && (
    <div className={styles.formAttachments}>
      <AttachmentList taskId={task.id} />
      <AttachmentUpload taskId={task.id} />
    </div>
  );

  const submitButton = (
    <button type="submit" id="task-form-submit" className="btn btn-primary" disabled={isSubmitting}>
      {isSubmitting
        ? (<><div className="spinner" /> {t('common.saving')}</>)
        : onDraftSave
          ? t('common.save')
          : isEdit
            ? t('common.update')
            : t('common.create_task')}
    </button>
  );

  const deleteButton = (
    <button
      type="button"
      className={confirmDelete ? styles.btnDeleteConfirm : styles.btnDelete}
      onClick={handleDeleteTask}
      disabled={deleteTask.isPending}
      title={confirmDelete ? 'Bấm lần nữa để xác nhận xóa' : 'Xóa công việc này'}
    >
      {deleteTask.isPending ? (
        <div className="spinner" style={{ width: 14, height: 14 }} />
      ) : confirmDelete ? (
        <>Xác nhận xoá?</>
      ) : (
        <>
          <MaterialIcon icon="DeleteOutlined" size={14} />
          <span>{t('common.delete', { defaultValue: 'Xóa' })}</span>
        </>
      )}
    </button>
  );

  return (
    <form onSubmit={handleSubmit(onSubmit)} className={mobile ? styles.mobileForm : styles.taskForm}>
      {mobile ? (
        <>
          <div className={styles.mobileFields}>
            {titleField}
            {tagFields}
            {projectField}
            {statusFields}
            {dateFields}
            {descriptionField}
            {!isEdit && (
              <details className={styles.mobileSection}>
                <summary>{t('form.repeat')} <MaterialIcon icon="ExpandMore" size={16} className={styles.mobileSectionChevron} /></summary>
                <div>{recurringFields}</div>
              </details>
            )}
            {isEdit && task?.id && (
              <details className={styles.mobileSection} onToggle={(event) => {
                if (event.currentTarget.open) setShowAttachmentFields(true);
              }}>
                <summary>{t('attachment.section_title')} <MaterialIcon icon="ExpandMore" size={16} className={styles.mobileSectionChevron} /></summary>
                {showAttachmentFields && (
                  <div className={styles.mobileAttachmentFields}>
                    <div className={styles.mobileAttachmentList}>
                      <AttachmentList key={task.id} taskId={task.id} hideHeading />
                    </div>
                    <AttachmentUpload key={task.id} taskId={task.id} />
                  </div>
                )}
              </details>
            )}
          </div>
          <div className={styles.mobileFooter}>
            {errors.root && <div className={styles.formError} role="alert">{errors.root.message}</div>}
            {submitButton}
            {isEdit && task?.id && deleteButton}
          </div>
        </>
      ) : (
        <div className={styles.formLayout}>
          <div className={styles.formLeft}>
            {titleField}
            {descriptionField}
            {tagFields}
            {errors.root && <div className={styles.formError}>{errors.root.message}</div>}
            <div className={styles.formLeftActions}>
              {submitButton}
              <button type="button" className="btn btn-secondary" onClick={onCancel}>{t('common.cancel')}</button>
              {isEdit && task?.id && deleteButton}
            </div>
          </div>
          <div className={styles.formRight}>
            {statusFields}
            {projectField}
            {dateFields}
            {!isEdit && recurringFields}
            {isEdit && task?.id && attachmentFields}
          </div>
        </div>
      )}
    </form>
  );
}
