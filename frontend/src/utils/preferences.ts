export type DefaultTasksView = 'list' | 'kanban' | 'calendar';

const DEFAULT_VIEW_KEY = 'app_tasks_default_view';

export function getDefaultTasksView(): DefaultTasksView {
  if (typeof localStorage === 'undefined') return 'list';
  const saved = localStorage.getItem(DEFAULT_VIEW_KEY);
  if (saved === 'list' || saved === 'kanban' || saved === 'calendar') {
    return saved;
  }
  return 'list';
}

export function setDefaultTasksView(view: DefaultTasksView): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(DEFAULT_VIEW_KEY, view);
  }
}
