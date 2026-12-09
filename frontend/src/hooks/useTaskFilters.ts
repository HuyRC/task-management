import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { TaskStatus, TaskPriority } from '../types';

// Filter types

export type DueFilter = 'overdue' | 'today' | 'this_week' | 'no_date';

export type SortOption =
  | 'createdAt_desc'
  | 'dueDate_asc'
  | 'priority_desc'
  | 'createdAt_asc'
  | 'dueDate_desc'
  | 'priority_asc';

export interface TaskFilters {
  /** Debounced search query (synced to URL as ?q=) */
  q: string;
  status: TaskStatus[];
  priority: TaskPriority[];
  due: DueFilter | null;
  tags: string[];
  sort: SortOption;
}

// Helpers to parse URL params
const ALL_STATUSES: TaskStatus[] = ['todo', 'in_progress', 'completed', 'overdue'];
const ALL_PRIORITIES: TaskPriority[] = ['high', 'medium', 'low'];
const ALL_DUE: DueFilter[] = ['overdue', 'today', 'this_week', 'no_date'];
const ALL_SORTS: SortOption[] = [
  'createdAt_desc',
  'dueDate_asc',
  'priority_desc',
  'createdAt_asc',
  'dueDate_desc',
  'priority_asc',
];

function parseMulti<T extends string>(raw: string | null, allowed: T[]): T[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => s.trim() as T)
    .filter((s) => allowed.includes(s));
}

// Hook

export function useTaskFilters() {
  const [searchParams, setSearchParams] = useSearchParams();

  // Parse current URL params → filters
  const filters: TaskFilters = useMemo(() => ({
    q: searchParams.get('q') ?? '',
    status: parseMulti(searchParams.get('status'), ALL_STATUSES),
    priority: parseMulti(searchParams.get('priority'), ALL_PRIORITIES),
    due: (ALL_DUE.includes(searchParams.get('due') as DueFilter)
      ? searchParams.get('due') as DueFilter
      : null),
    tags: searchParams.get('tags')?.split(',').filter(Boolean) ?? [],
    sort: (ALL_SORTS.includes(searchParams.get('sort') as SortOption)
      ? (searchParams.get('sort') as SortOption)
      : 'createdAt_desc'),
  }), [searchParams]);

  // Setters

  /** Update one or more filter keys; pass null/[] to clear that key */
  const setFilters = useCallback(
    (partial: Partial<TaskFilters>) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);

        if (partial.q !== undefined) {
          if (partial.q) next.set('q', partial.q);
          else next.delete('q');
        }
        if (partial.status !== undefined) {
          if (partial.status.length) next.set('status', partial.status.join(','));
          else next.delete('status');
        }
        if (partial.priority !== undefined) {
          if (partial.priority.length) next.set('priority', partial.priority.join(','));
          else next.delete('priority');
        }
        if (partial.due !== undefined) {
          if (partial.due) next.set('due', partial.due);
          else next.delete('due');
        }
        if (partial.tags !== undefined) {
          if (partial.tags.length) next.set('tags', partial.tags.join(','));
          else next.delete('tags');
        }
        if (partial.sort !== undefined) {
          if (partial.sort !== 'createdAt_desc') next.set('sort', partial.sort);
          else next.delete('sort');
        }

        return next;
      }, { replace: true }); // replace so Back button doesn't loop through every keystroke
    },
    [setSearchParams],
  );

  /** Toggle a single status value in the multi-select */
  const toggleStatus = useCallback(
    (s: TaskStatus) =>
      setFilters({
        status: filters.status.includes(s)
          ? filters.status.filter((x) => x !== s)
          : [...filters.status, s],
      }),
    [filters.status, setFilters],
  );

  /** Toggle a single priority value */
  const togglePriority = useCallback(
    (p: TaskPriority) =>
      setFilters({
        priority: filters.priority.includes(p)
          ? filters.priority.filter((x) => x !== p)
          : [...filters.priority, p],
      }),
    [filters.priority, setFilters],
  );

  /** Toggle a single tag id */
  const toggleTag = useCallback(
    (tagId: string) =>
      setFilters({
        tags: filters.tags.includes(tagId)
          ? filters.tags.filter((x) => x !== tagId)
          : [...filters.tags, tagId],
      }),
    [filters.tags, setFilters],
  );

  /** Set or clear the due date filter */
  const setDue = useCallback(
    (due: DueFilter | null) => setFilters({ due }),
    [setFilters],
  );

  /** Set sort option */
  const setSort = useCallback(
    (sort: SortOption) => setFilters({ sort }),
    [setFilters],
  );

  /** Set the search query (raw, undelayed) */
  const setQuery = useCallback(
    (q: string) => setFilters({ q }),
    [setFilters],
  );

  /** Clear all filters + query */
  const clearAll = useCallback(
    () => setSearchParams({}, { replace: true }),
    [setSearchParams],
  );

  /** Number of active filters (excluding search query) */
  const activeFilterCount =
    filters.status.length +
    filters.priority.length +
    (filters.due ? 1 : 0) +
    filters.tags.length +
    (filters.sort !== 'createdAt_desc' ? 1 : 0);

  return {
    filters,
    setFilters,
    toggleStatus,
    togglePriority,
    toggleTag,
    setDue,
    setSort,
    setQuery,
    clearAll,
    activeFilterCount,
  };
}
