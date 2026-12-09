import { apiJson } from './client';
import type {
  RecurringTask,
  CreateRecurringPayload,
  UpdateRecurringPayload,
  Task,
} from '../types';

export function fetchRecurringTasks(): Promise<RecurringTask[]> {
  return apiJson<RecurringTask[]>('/recurring-tasks');
}

export function createRecurringTask(
  payload: CreateRecurringPayload
): Promise<{ rule: RecurringTask; generated_task: Task | null }> {
  return apiJson<{ rule: RecurringTask; generated_task: Task | null }>('/recurring-tasks', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function createRecurringTasksBatch(
  rules: CreateRecurringPayload[]
): Promise<{ rule: RecurringTask; generated_task: Task | null }[]> {
  return apiJson<{ rule: RecurringTask; generated_task: Task | null }[]>('/recurring-tasks/batch', {
    method: 'POST',
    body: JSON.stringify({ rules }),
  });
}

export function updateRecurringTask(
  id: string,
  payload: UpdateRecurringPayload
): Promise<RecurringTask> {
  return apiJson<RecurringTask>(`/recurring-tasks/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function toggleRecurringTask(id: string): Promise<RecurringTask> {
  return apiJson<RecurringTask>(`/recurring-tasks/${id}/toggle`, {
    method: 'PATCH',
  });
}

export function triggerRecurringTaskNow(
  id: string
): Promise<{ rule: RecurringTask; generated_task: Task | null }> {
  return apiJson<{ rule: RecurringTask; generated_task: Task | null }>(`/recurring-tasks/${id}/trigger`, {
    method: 'POST',
  });
}

export function deleteRecurringTask(id: string): Promise<void> {
  return apiJson<void>(`/recurring-tasks/${id}`, {
    method: 'DELETE',
  });
}

export function simulateRecurringCron(
  date: string
): Promise<{ simulated_date: string; spawned_count: number }> {
  return apiJson<{ simulated_date: string; spawned_count: number }>('/recurring-tasks/simulate', {
    method: 'POST',
    body: JSON.stringify({ date }),
  });
}
