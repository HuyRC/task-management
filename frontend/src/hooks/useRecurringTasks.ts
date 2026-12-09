import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  fetchRecurringTasks,
  createRecurringTask,
  createRecurringTasksBatch,
  updateRecurringTask,
  toggleRecurringTask,
  triggerRecurringTaskNow,
  deleteRecurringTask,
  simulateRecurringCron,
} from '../api/recurring';
import type { CreateRecurringPayload, RecurringTask, UpdateRecurringPayload } from '../types';
import { ANALYTICS_KEY } from './useAnalytics';

const RECURRING_KEY = ['recurring-tasks'] as const;
const TASKS_KEY = ['tasks'] as const;

export function useRecurringTasks() {
  return useQuery({
    queryKey: RECURRING_KEY,
    queryFn: fetchRecurringTasks,
  });
}

export function useCreateRecurringTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateRecurringPayload) => createRecurringTask(payload),
    onSuccess: (data) => {
      qc.setQueryData<RecurringTask[]>(RECURRING_KEY, (old) =>
        old ? [data.rule, ...old] : [data.rule]
      );
      if (data.generated_task) {
        qc.invalidateQueries({ queryKey: TASKS_KEY });
        qc.invalidateQueries({ queryKey: ANALYTICS_KEY });
      }
    },
  });
}

export function useCreateRecurringTasksBatch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payloads: CreateRecurringPayload[]) => createRecurringTasksBatch(payloads),
    onSuccess: (items) => {
      const newRules = items.map((i) => i.rule);
      qc.setQueryData<RecurringTask[]>(RECURRING_KEY, (old) =>
        old ? [...newRules, ...old] : newRules
      );
      if (items.some((i) => i.generated_task)) {
        qc.invalidateQueries({ queryKey: TASKS_KEY });
        qc.invalidateQueries({ queryKey: ANALYTICS_KEY });
      }
    },
  });
}

export function useUpdateRecurringTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateRecurringPayload }) =>
      updateRecurringTask(id, payload),
    onSuccess: (updated) => {
      qc.setQueryData<RecurringTask[]>(RECURRING_KEY, (old) =>
        old ? old.map((r) => (r.id === updated.id ? updated : r)) : [updated]
      );
      qc.invalidateQueries({ queryKey: TASKS_KEY });
      qc.invalidateQueries({ queryKey: ANALYTICS_KEY });
    },
  });
}

export function useToggleRecurringTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => toggleRecurringTask(id),
    onSuccess: (updated) => {
      qc.setQueryData<RecurringTask[]>(RECURRING_KEY, (old) =>
        old ? old.map((r) => (r.id === updated.id ? updated : r)) : [updated]
      );
    },
  });
}

export function useTriggerRecurringTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => triggerRecurringTaskNow(id),
    onSuccess: (data) => {
      qc.setQueryData<RecurringTask[]>(RECURRING_KEY, (old) =>
        old ? old.map((r) => (r.id === data.rule.id ? data.rule : r)) : [data.rule]
      );
      if (data.generated_task) {
        qc.invalidateQueries({ queryKey: TASKS_KEY });
        qc.invalidateQueries({ queryKey: ANALYTICS_KEY });
      }
    },
  });
}

export function useDeleteRecurringTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteRecurringTask(id),
    onSuccess: (_void, deletedId) => {
      qc.setQueryData<RecurringTask[]>(RECURRING_KEY, (old) =>
        old ? old.filter((r) => r.id !== deletedId) : []
      );
    },
  });
}

export function useSimulateRecurringCron() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (date: string) => simulateRecurringCron(date),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: RECURRING_KEY });
      qc.invalidateQueries({ queryKey: TASKS_KEY });
      qc.invalidateQueries({ queryKey: ANALYTICS_KEY });
    },
  });
}
