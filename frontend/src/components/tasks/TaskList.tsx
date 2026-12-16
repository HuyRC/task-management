import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useTasks } from '../../hooks/useTasks';
import type { Task } from '../../types';
import type { TaskFilters, DueFilter } from '../../hooks/useTaskFilters';
import { PaginationToolbar } from '../common/filters/ListSearchAndPagination';
import TaskItem from './TaskItem';
import styles from './TaskList.module.css';

interface TaskListProps {
  onEdit?: (task: Task) => void;
  onEditTask?: (task: Task) => void;
  /** Optional custom tasks array (e.g. filtered by project) */
  tasks?: Task[];
  /** All active filters from useTaskFilters (already debounced for q) */
  filters?: TaskFilters;
  /** Callback so parent can know how many results are showing */
  onResultCount?: (count: number) => void;
  compactDisplayControls?: boolean;
  inlineDisplayMode?: boolean;
}

type DisplayMode = 'pages' | 'infinite';

const STORAGE_MODE_KEY = 'task_list_display_mode';
const STORAGE_PAGE_SIZE_KEY = 'task_list_page_size';
const PAGE_SIZE_OPTIONS = [10, 15, 20, 50];

// Helpers

/** Normalise string for case-insensitive, accent-insensitive search */
function normalise(str: string) {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function isToday(dateStr: string): boolean {
  const today = new Date();
  const d = new Date(dateStr);
  return (
    d.getFullYear() === today.getFullYear() &&
    d.getMonth() === today.getMonth() &&
    d.getDate() === today.getDate()
  );
}

function isThisWeek(dateStr: string): boolean {
  const now = new Date();
  const d = new Date(dateStr);
  // Start of this week (Monday)
  const startOfWeek = new Date(now);
  startOfWeek.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  startOfWeek.setHours(0, 0, 0, 0);
  // End of this week (Sunday)
  const endOfWeek = new Date(startOfWeek);
  endOfWeek.setDate(startOfWeek.getDate() + 6);
  endOfWeek.setHours(23, 59, 59, 999);
  return d >= startOfWeek && d <= endOfWeek;
}

function matchesDueFilter(task: Task, due: DueFilter): boolean {
  const now = new Date();
  switch (due) {
    case 'overdue':
      return !!task.due_date &&
        task.status !== 'completed' &&
        new Date(task.due_date) < now;
    case 'today':
      return !!task.due_date && isToday(task.due_date);
    case 'this_week':
      return !!task.due_date && isThisWeek(task.due_date);
    case 'no_date':
      return !task.due_date;
  }
}

const PRIORITY_WEIGHT: Record<string, number> = {
  high: 3,
  medium: 2,
  low: 1,
};

/**
 * Generates an array of page numbers with ellipsis markers for pagination navigation.
 */
function getPageNumbers(current: number, total: number): (number | 'ellipsis')[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }

  const pages: (number | 'ellipsis')[] = [1];

  if (current > 3) {
    pages.push('ellipsis');
  }

  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  for (let i = start; i <= end; i++) {
    pages.push(i);
  }

  if (current < total - 2) {
    pages.push('ellipsis');
  }

  pages.push(total);
  return pages;
}

// --- Component ---

export default function TaskList({
  onEdit,
  onEditTask,
  tasks: propTasks,
  filters: propFilters,
  onResultCount,
  compactDisplayControls = false,
  inlineDisplayMode = false,
}: TaskListProps) {
  const { t } = useTranslation();
  const { data: fetchedTasks, isLoading: isTasksLoading, isError } = useTasks();
  const handleEdit = onEdit ?? onEditTask ?? (() => {});
  const tasks = propTasks ?? fetchedTasks;
  const isLoading = propTasks ? false : isTasksLoading;

  const filters = useMemo<TaskFilters>(
    () =>
      propFilters ?? {
        q: '',
        status: [],
        priority: [],
        due: null,
        tags: [],
        sort: 'createdAt_desc',
      },
    [propFilters]
  );

  const topRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const displayMenuRef = useRef<HTMLDetailsElement>(null);
  const showDisplayMenu = compactDisplayControls && !inlineDisplayMode;

  useEffect(() => {
    if (!showDisplayMenu) return;

    const closeMenuOutside = (event: PointerEvent) => {
      const menu = displayMenuRef.current;
      if (menu?.open && !menu.contains(event.target as Node)) menu.open = false;
    };
    document.addEventListener('pointerdown', closeMenuOutside);
    return () => document.removeEventListener('pointerdown', closeMenuOutside);
  }, [showDisplayMenu]);

  // Display Mode & Page Size (Persisted in localStorage)
  const [mode, setMode] = useState<DisplayMode>(() => {
    const saved = localStorage.getItem(STORAGE_MODE_KEY);
    return saved === 'infinite' ? 'infinite' : 'pages';
  });

  const [pageSize, setPageSize] = useState<number>(() => {
    const saved = localStorage.getItem(STORAGE_PAGE_SIZE_KEY);
    const parsed = Number(saved);
    return PAGE_SIZE_OPTIONS.includes(parsed) ? parsed : 15;
  });

  // Pagination & infinite scroll states
  const [rawCurrentPage, setCurrentPage] = useState<number>(1);
  const [prevFilters, setPrevFilters] = useState(filters);
  const [prevPageSize, setPrevPageSize] = useState(pageSize);
  const [visibleCount, setVisibleCount] = useState<number>(pageSize);
  const [isAutoLoadingMore, setIsAutoLoadingMore] = useState<boolean>(false);

  const handleModeChange = (newMode: DisplayMode) => {
    setMode(newMode);
    localStorage.setItem(STORAGE_MODE_KEY, newMode);
    setCurrentPage(1);
    setVisibleCount(pageSize);
  };

  const handlePageSizeChange = (newSize: number) => {
    setPageSize(newSize);
    localStorage.setItem(STORAGE_PAGE_SIZE_KEY, String(newSize));
    setCurrentPage(1);
    setVisibleCount(newSize);
  };

  // --- Filtering & Sorting ---
  const filteredTasks = useMemo(() => {
    if (!tasks) return [];

    const result = tasks.filter((task) => {
      // 1. Search query (title + description)
      if (filters.q.trim()) {
        const q = normalise(filters.q.trim());
        const inTitle = normalise(task.title).includes(q);
        const inDesc  = task.description ? normalise(task.description).includes(q) : false;
        if (!inTitle && !inDesc) return false;
      }

      // 2. Status filter
      if (filters.status.length > 0 && !filters.status.includes(task.status)) {
        return false;
      }

      // 3. Priority filter
      if (filters.priority.length > 0 && !filters.priority.includes(task.priority)) {
        return false;
      }

      // 4. Due date filter
      if (filters.due && !matchesDueFilter(task, filters.due)) {
        return false;
      }

      // 5. Tag filter — task must have ALL selected tags
      if (filters.tags.length > 0) {
        const taskTagIds = (task.task_tags ?? []).map((tt) => tt.tags?.id).filter(Boolean);
        const hasAll = filters.tags.every((tagId) => taskTagIds.includes(tagId));
        if (!hasAll) return false;
      }

      return true;
    });

    // 6. Sort result
    result.sort((a, b) => {
      switch (filters.sort) {
        case 'dueDate_asc': {
          if (!a.due_date && !b.due_date) return 0;
          if (!a.due_date) return 1;
          if (!b.due_date) return -1;
          return new Date(a.due_date).getTime() - new Date(b.due_date).getTime();
        }
        case 'dueDate_desc': {
          if (!a.due_date && !b.due_date) return 0;
          if (!a.due_date) return 1;
          if (!b.due_date) return -1;
          return new Date(b.due_date).getTime() - new Date(a.due_date).getTime();
        }
        case 'priority_desc': {
          const diff = (PRIORITY_WEIGHT[b.priority] ?? 0) - (PRIORITY_WEIGHT[a.priority] ?? 0);
          if (diff !== 0) return diff;
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        }
        case 'priority_asc': {
          const diff = (PRIORITY_WEIGHT[a.priority] ?? 0) - (PRIORITY_WEIGHT[b.priority] ?? 0);
          if (diff !== 0) return diff;
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        }
        case 'createdAt_asc': {
          return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        }
        case 'createdAt_desc':
        default: {
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        }
      }
    });

    return result;
  }, [tasks, filters]);

  // Reset pagination window when filter criteria changes
  if (filters !== prevFilters || pageSize !== prevPageSize) {
    setPrevFilters(filters);
    setPrevPageSize(pageSize);
    setCurrentPage(1);
    setVisibleCount(pageSize);
  }

  // Notify parent component of current result count
  useEffect(() => {
    onResultCount?.(filteredTasks.length);
  }, [filteredTasks.length, onResultCount]);

  // --- Visible Task Slicing ---
  const totalTasks = filteredTasks.length;
  const totalPages = Math.max(1, Math.ceil(totalTasks / pageSize));
  const currentPage = Math.min(rawCurrentPage, totalPages);

  const displayedTasks = useMemo(() => {
    if (mode === 'pages') {
      const from = (currentPage - 1) * pageSize;
      const to = from + pageSize;
      return filteredTasks.slice(from, to);
    } else {
      return filteredTasks.slice(0, visibleCount);
    }
  }, [filteredTasks, mode, currentPage, pageSize, visibleCount]);

  // Auto load more tasks via IntersectionObserver in infinite scroll mode
  const handleLoadMore = useCallback(() => {
    if (visibleCount >= totalTasks) return;
    setIsAutoLoadingMore(true);
    setTimeout(() => {
      setVisibleCount((prev) => Math.min(prev + pageSize, totalTasks));
      setIsAutoLoadingMore(false);
    }, 200);
  }, [visibleCount, totalTasks, pageSize]);

  useEffect(() => {
    if (mode !== 'infinite') return;
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const [first] = entries;
        if (first.isIntersecting && visibleCount < totalTasks && !isAutoLoadingMore) {
          handleLoadMore();
        }
      },
      { rootMargin: '200px' }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [mode, visibleCount, totalTasks, isAutoLoadingMore, handleLoadMore]);

  // Smooth pagination page transition
  const goToPage = (pageNumber: number) => {
    if (pageNumber < 1 || pageNumber > totalPages || pageNumber === currentPage) return;
    setCurrentPage(pageNumber);
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const scrollToTop = () => {
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Render states

  if (isLoading) return <TaskListSkeleton />;

  if (isError) {
    return (
      <div className={styles.emptyState}>
        <div className={styles.emptyStateIcon}>⚠️</div>
        <p className={styles.emptyStateTitle}>{t('task_list.load_error')}</p>
      </div>
    );
  }

  if (!tasks || tasks.length === 0) {
    return (
      <div className={styles.emptyState}>
        <div className={styles.emptyStateIcon}>✦</div>
        <p className={styles.emptyStateTitle}>{t('task_list.empty_title')}</p>
        <p className={styles.emptyStateSub}>{t('task_list.empty_hint')}</p>
      </div>
    );
  }

  const hasActiveFilters =
    filters.q.trim() ||
    filters.status.length ||
    filters.priority.length ||
    filters.due ||
    filters.tags.length;

  if (filteredTasks.length === 0 && hasActiveFilters) {
    return (
      <div className={styles.emptyState}>
        <div className={styles.emptyStateIcon}>🔍</div>
        <p className={styles.emptyStateTitle}>{t('task_list.no_results')}</p>
        <p className={styles.emptyStateSub}>
          {t('task_list.adjust_filters')}
        </p>
      </div>
    );
  }

  const pageNumbers = getPageNumbers(currentPage, totalPages);
  const startIndex = (currentPage - 1) * pageSize + 1;
  const endIndex = Math.min(currentPage * pageSize, totalTasks);
  const shownCount = Math.min(visibleCount, totalTasks);
  const summaryText = mode === 'pages'
    ? t('pagination.showing_range', {
      from: startIndex,
      to: endIndex,
      total: totalTasks,
      defaultValue: `Hiển thị ${startIndex} - ${endIndex} trên ${totalTasks} công việc`,
    })
    : t('pagination.showing_count', {
      count: shownCount,
      total: totalTasks,
      defaultValue: `Hiển thị ${shownCount} trên ${totalTasks} công việc`,
    });

  const pageSizeControl = (
    <div className={styles.pageSizeWrapper}>
      <label htmlFor="page-size-select">{t('pagination.per_page', 'Mỗi trang')}:</label>
      <select
        id="page-size-select"
        className={styles.pageSizeSelect}
        value={pageSize}
        onChange={(event) => handlePageSizeChange(Number(event.target.value))}
      >
        {PAGE_SIZE_OPTIONS.map((size) => (
          <option key={size} value={size}>{size}</option>
        ))}
      </select>
    </div>
  );

  return (
    <div className={compactDisplayControls ? `${styles.container} ${styles.compactContainer}` : styles.container} ref={topRef}>
      {/* --- Toolbar: Mode Switcher & Page Size --- */}
      {compactDisplayControls && inlineDisplayMode && (
        <div className={`${styles.mobileControlsBar} ${styles.inlineModeBar}`}>
          <PaginationToolbar
            modeOnly
            mode={mode}
            startIndex={startIndex}
            endIndex={endIndex}
            visibleCount={shownCount}
            totalItems={totalTasks}
            itemLabel={t('common.all_tasks')}
            pageSize={pageSize}
            pageSizeOptions={PAGE_SIZE_OPTIONS}
            onPageSizeChange={handlePageSizeChange}
            onModeChange={handleModeChange}
          />
        </div>
      )}
      {showDisplayMenu && (
        <div className={styles.mobileControlsBar}>
          <div className={styles.summaryText}>{summaryText}</div>
          <details
            ref={displayMenuRef}
            className={styles.displayMenu}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && event.currentTarget.open) {
                event.currentTarget.open = false;
                event.currentTarget.querySelector('summary')?.focus();
              }
            }}
          >
            <summary className={styles.displayTrigger}>
              {t('pagination.display_options')}
              <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </summary>
            <div className={styles.displayOptions}>
              {(['infinite', 'pages'] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={mode === option}
                  onClick={() => {
                    handleModeChange(option);
                    const menu = displayMenuRef.current;
                    if (menu) {
                      menu.open = false;
                      menu.querySelector('summary')?.focus();
                    }
                  }}
                >
                  {t(option === 'infinite' ? 'pagination.mode_infinite' : 'pagination.mode_pages')}
                  {mode === option && <span aria-hidden="true">✓</span>}
                </button>
              ))}
            </div>
          </details>
        </div>
      )}
      {!compactDisplayControls && <div className={styles.controlsBar}>
        <div className={styles.summaryText}>{summaryText}</div>

        <div className={styles.toolbarRight}>
          {mode === 'pages' && pageSizeControl}

          {/* Mode Switcher: Pagination vs Infinite Scroll */}
          <div className={styles.modeSwitcher} role="group" aria-label="Display mode">
            <button
              type="button"
              className={`${styles.modeBtn} ${mode === 'pages' ? styles.modeBtnActive : ''}`}
              onClick={() => handleModeChange('pages')}
              title={t('pagination.mode_pages', 'Phân trang')}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <rect width="18" height="18" x="3" y="3" rx="2" />
                <path d="M3 9h18M9 21V9" />
              </svg>
              <span>{t('pagination.mode_pages', 'Phân trang')}</span>
            </button>

            <button
              type="button"
              className={`${styles.modeBtn} ${mode === 'infinite' ? styles.modeBtnActive : ''}`}
              onClick={() => handleModeChange('infinite')}
              title={t('pagination.mode_infinite', 'Cuộn vô tận')}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 5v14M19 12l-7 7-7-7" />
              </svg>
              <span>{t('pagination.mode_infinite', 'Cuộn vô tận')}</span>
            </button>
          </div>
        </div>
      </div>}

      {/* --- Task Items List --- */}
      <div className={styles.taskList}>
        {displayedTasks.map((task) => (
          <TaskItem key={task.id} task={task} onEdit={handleEdit} compact={compactDisplayControls} />
        ))}
      </div>

      {/* --- Mode 1: Pagination Navigation Bar --- */}
      {mode === 'pages' && totalPages > 1 && (
        <nav className={styles.paginationBar} aria-label="Pagination Navigation" data-mobile-pagination>
          {/* First page button */}
          <button
            type="button"
            className={styles.pageBtn}
            onClick={() => goToPage(1)}
            disabled={currentPage === 1}
            title={t('pagination.first_page', 'Trang đầu')}
            aria-label="First page"
          >
            «
          </button>

          {/* Previous page button */}
          <button
            type="button"
            className={styles.pageBtn}
            onClick={() => goToPage(currentPage - 1)}
            disabled={currentPage === 1}
            title={t('pagination.prev_page', 'Trang trước')}
            aria-label="Previous page"
          >
            ‹
          </button>

          {/* Page number list */}
          {pageNumbers.map((num, idx) =>
            num === 'ellipsis' ? (
              <span key={`ellipsis-${idx}`} className={styles.pageEllipsis}>
                …
              </span>
            ) : (
              <button
                key={num}
                type="button"
                className={`${styles.pageBtn} ${currentPage === num ? styles.pageBtnActive : ''}`}
                onClick={() => goToPage(num)}
                aria-current={currentPage === num ? 'page' : undefined}
              >
                {num}
              </button>
            )
          )}

          {/* Next page button */}
          <button
            type="button"
            className={styles.pageBtn}
            onClick={() => goToPage(currentPage + 1)}
            disabled={currentPage === totalPages}
            title={t('pagination.next_page', 'Trang sau')}
            aria-label="Next page"
          >
            ›
          </button>

          {/* Last page button */}
          <button
            type="button"
            className={styles.pageBtn}
            onClick={() => goToPage(totalPages)}
            disabled={currentPage === totalPages}
            title={t('pagination.last_page', 'Trang cuối')}
            aria-label="Last page"
          >
            »
          </button>
        </nav>
      )}

      {/* --- Mode 2: Infinite Scroll Indicator & Sentinel --- */}
      {mode === 'infinite' && (
        <div className={styles.infiniteFooter}>
          {visibleCount < totalTasks ? (
            <>
              {/* Intersection sentinel */}
              <div ref={sentinelRef} className={styles.infiniteSentinel} />

              {isAutoLoadingMore ? (
                <div className={styles.infiniteLoader}>
                  <div className={styles.spinner} />
                  <span>{t('pagination.loading_more', 'Đang tải thêm...')}</span>
                </div>
              ) : (
                <button
                  type="button"
                  className={styles.pageBtn}
                  style={{ width: 'auto', padding: '6px 16px' }}
                  onClick={handleLoadMore}
                >
                  {t('pagination.load_more', 'Tải thêm công việc')} ↓
                </button>
              )}
            </>
          ) : totalTasks > pageSize ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
              <span className={styles.allLoadedBadge}>
                {t('pagination.all_loaded', {
                  total: totalTasks,
                  defaultValue: `Đã hiển thị toàn bộ ${totalTasks} công việc ✨`,
                })}
              </span>
              <button
                type="button"
                className={styles.backToTopBtn}
                onClick={scrollToTop}
                title={t('pagination.back_to_top', 'Lên đầu')}
              >
                ↑ {t('pagination.back_to_top', 'Lên đầu')}
              </button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

function TaskListSkeleton() {
  return (
    <div className={styles.skeleton}>
      {[1, 2, 3].map((i) => (
        <div key={i} className={styles.skeletonItem}>
          <div className="skeleton" style={{ height: 18, width: '60%' }} />
          <div className="skeleton" style={{ height: 12, width: '35%' }} />
          <div className="skeleton" style={{ height: 12, width: '45%' }} />
        </div>
      ))}
    </div>
  );
}
