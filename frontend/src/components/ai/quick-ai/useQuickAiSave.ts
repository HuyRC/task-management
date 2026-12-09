import { useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { type ParsedQuickTask, type ParsedQuickProject } from '../../../api/ai';
import { createTasksBatch as createTasksBatchApi } from '../../../api/tasks';
import { createRecurringTasksBatch as createRecurringTasksBatchApi } from '../../../api/recurring';
import { createProject as createProjectApi } from '../../../api/projects';
import { PROJECTS_KEY } from '../../../hooks/useProjects';
import { ANALYTICS_KEY } from '../../../hooks/useAnalytics';
import { toast } from '../../../store/toastStore';
import type { RecurringTask } from '../../../types';
import { cleanDate, getLocalDateString, padTime } from './quickAiUtils';

interface UseQuickAiSaveOptions {
  isEn: boolean;
  previewTasks: ParsedQuickTask[];
  previewProjects: ParsedQuickProject[];
  setPreviewTasks: React.Dispatch<React.SetStateAction<ParsedQuickTask[]>>;
  setPreviewProjects: React.Dispatch<React.SetStateAction<ParsedQuickProject[]>>;
  onSaveComplete: () => void;
}

/**
 * Saves tasks, recurring tasks, and new projects from the Quick AI preview.
 */
export function useQuickAiSave({
  isEn,
  previewTasks,
  previewProjects,
  setPreviewTasks,
  setPreviewProjects,
  onSaveComplete,
}: UseQuickAiSaveOptions) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [isSaving, setIsSaving] = useState(false);

  const handleConfirmSaveAll = useCallback(async () => {
    if ((previewTasks.length === 0 && previewProjects.length === 0) || isSaving) return;

    setIsSaving(true);
    let didCreateProject = false;
    let didCreateNormalTask = false;
    let hasGeneratedRecurringTask = false;
    const createdRecurringRules: RecurringTask[] = [];

    try {
      const saveTaskList = async (
        entries: { task: ParsedQuickTask; idx: number }[],
        overrideProjectId?: string,
        savedSet?: Set<number>
      ) => {
        const normalEntries = entries.filter(({ task }) => !task.recurrence);
        const recurringEntries = entries.filter(({ task }) => Boolean(task.recurrence));
        const ops: Promise<void>[] = [];

        if (normalEntries.length > 0) {
          const payloads = normalEntries.map(({ task }) => {
            let startDate = cleanDate(task.start_date) || getLocalDateString();
            const dueDate = cleanDate(task.due_date) || (task.start_time ? startDate : null);
            if (startDate && dueDate && startDate > dueDate) startDate = dueDate;

            return {
              title: task.title,
              description: task.description ?? undefined,
              status: 'todo' as const,
              priority: task.priority,
              start_date: startDate,
              due_date: dueDate,
              start_time: padTime(task.start_time),
              end_time: padTime(task.end_time),
              project_id: overrideProjectId ?? (task.project_id || null),
              tag_ids: Array.isArray(task.tag_ids) ? task.tag_ids : [],
            };
          });
          ops.push(
            createTasksBatchApi(payloads).then(() => {
              didCreateNormalTask = true;
              normalEntries.forEach(({ idx }) => savedSet?.add(idx));
            })
          );
        }

        if (recurringEntries.length > 0) {
          const recPayloads = recurringEntries.map(({ task }) => {
            const rec = task.recurrence!;
            const startDate = cleanDate(task.start_date) || getLocalDateString();
            const startTime = padTime(task.start_time);
            const rawEndTime = padTime(task.end_time);
            const endTime = rawEndTime && startTime && rawEndTime < startTime ? null : rawEndTime;
            const rawEndDate = cleanDate(rec.end_date) || null;
            const endDate = rawEndDate && rawEndDate >= startDate ? rawEndDate : null;

            return {
              title: task.title,
              description: task.description ?? null,
              priority: task.priority,
              project_id: overrideProjectId ?? (task.project_id || null),
              tag_ids: Array.isArray(task.tag_ids) ? task.tag_ids : [],
              start_date: startDate,
              start_time: startTime,
              end_time: endTime,
              recurrence_type: rec.recurrence_type,
              interval_value: rec.interval_value ?? 1,
              days_of_week: rec.recurrence_type === 'weekly' ? (rec.days_of_week ?? null) : null,
              day_of_month:
                rec.recurrence_type === 'monthly' || rec.recurrence_type === 'yearly'
                  ? (rec.day_of_month ?? Number(startDate.slice(8, 10)))
                  : null,
              month_of_year:
                rec.recurrence_type === 'yearly'
                  ? (rec.month_of_year ?? Number(startDate.slice(5, 7)))
                  : null,
              end_date: endDate,
              max_occurrences: rec.max_occurrences ?? null,
              is_active: true,
            };
          });
          ops.push(
            createRecurringTasksBatchApi(recPayloads).then((results) => {
              for (const item of results) {
                createdRecurringRules.push(item.rule);
                if (item.generated_task) hasGeneratedRecurringTask = true;
              }
              recurringEntries.forEach(({ idx }) => savedSet?.add(idx));
            })
          );
        }

        await Promise.all(ops);
      };

      const savedProjectIndices = new Set<number>();
      const savedTaskIndices = new Set<number>();

      try {
        const rootOps: Promise<void>[] = [];

        if (previewProjects.length > 0) {
          rootOps.push(
            Promise.all(
              previewProjects.map(async (proj, pIdx) => {
                const createdProj = await createProjectApi({
                  name: (proj.name.trim() || 'Dự án mới').slice(0, 100),
                  description: proj.description ? proj.description.trim().slice(0, 500) : undefined,
                  color: proj.color || '#7c5ff5',
                  due_date: cleanDate(proj.due_date) || null,
                });
                didCreateProject = true;
                savedProjectIndices.add(pIdx);

                if (Array.isArray(proj.tasks) && proj.tasks.length > 0) {
                  await saveTaskList(
                    proj.tasks.map((ct, idx) => ({ task: ct, idx })),
                    createdProj.id
                  );
                }
              })
            ).then(() => undefined)
          );
        }

        if (previewTasks.length > 0) {
          rootOps.push(
            saveTaskList(
              previewTasks.map((task, idx) => ({ task, idx })),
              undefined,
              savedTaskIndices
            )
          );
        }

        await Promise.all(rootOps);
      } catch (saveErr) {
        if (savedProjectIndices.size > 0) {
          setPreviewProjects((prev) => prev.filter((_, i) => !savedProjectIndices.has(i)));
        }
        if (savedTaskIndices.size > 0) {
          setPreviewTasks((prev) => prev.filter((_, i) => !savedTaskIndices.has(i)));
        }
        throw saveErr;
      }

      const successCount = previewTasks.length + previewProjects.length;
      toast.success(
        previewProjects.length > 0 && previewTasks.length === 0
          ? isEn
            ? `Created ${previewProjects.length} project(s) successfully!`
            : `Đã tạo ${previewProjects.length} dự án thành công!`
          : successCount === 1
            ? t('quick_ai.toasts.saved_single_success', {
                title: previewTasks[0]?.title || previewProjects[0]?.name,
              })
            : t('quick_ai.toasts.saved_multi_success', { count: successCount })
      );

      onSaveComplete();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      toast.error(msg || t('quick_ai.toasts.save_error'));
    } finally {
      if (createdRecurringRules.length > 0) {
        qc.setQueryData<RecurringTask[]>(['recurring-tasks'], (old) =>
          old ? [...createdRecurringRules, ...old] : createdRecurringRules
        );
      }
      if (didCreateProject) {
        qc.invalidateQueries({ queryKey: PROJECTS_KEY });
      }
      if (didCreateNormalTask || hasGeneratedRecurringTask) {
        qc.invalidateQueries({ queryKey: ['tasks'] });
        qc.invalidateQueries({ queryKey: ANALYTICS_KEY });
      }
      setIsSaving(false);
    }
  }, [isEn, isSaving, onSaveComplete, previewProjects, previewTasks, qc, setPreviewProjects, setPreviewTasks, t]);

  return { isSaving, handleConfirmSaveAll };
}
