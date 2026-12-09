import type { ProjectStatus } from '../../types';

export const PROJECT_COLORS = [
  '#7c5ff5', '#3b82f6', '#10b981', '#f59e0b',
  '#ef4444', '#ec4899', '#8b5cf6', '#06b6d4',
  '#84cc16', '#f97316', '#6366f1', '#14b8a6',
];

export const DEFAULT_PROJECT_COLOR = '#7c5ff5';

export interface ProjectFormState {
  name: string;
  description: string;
  color: string;
  status: ProjectStatus;
  due_date: string;
}

export function formatProjectDate(dateStr?: string | null): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function checkProjectOverdue(dateStr?: string | null, status?: ProjectStatus): boolean {
  if (!dateStr || status === 'completed') return false;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return false;
  d.setHours(23, 59, 59, 999);
  return d.getTime() < Date.now();
}
