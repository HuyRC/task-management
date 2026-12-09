import { apiJson } from './client';
import type { Task, CreateTaskPayload, UpdateTaskPayload } from '../types';

// Task API

export function fetchTasks(): Promise<Task[]> {
  return apiJson<Task[]>('/tasks');
}

export function fetchTaskById(id: string): Promise<Task> {
  return apiJson<Task>(`/tasks/${id}`);
}

export function createTask(payload: CreateTaskPayload): Promise<Task> {
  return apiJson<Task>('/tasks', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function createTasksBatch(tasks: CreateTaskPayload[]): Promise<Task[]> {
  return apiJson<Task[]>('/tasks/batch', {
    method: 'POST',
    body: JSON.stringify({ tasks }),
  });
}

export function updateTask(id: string, payload: UpdateTaskPayload): Promise<Task> {
  return apiJson<Task>(`/tasks/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteTask(id: string): Promise<void> {
  return apiJson<void>(`/tasks/${id}`, {
    method: 'DELETE',
  });
}
