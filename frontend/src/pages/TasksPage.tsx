import { useState, useCallback, useMemo, useEffect, useRef, lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { useTasks, useTags } from '../hooks/useTasks';
import { useProjects } from '../hooks/useProjects';
import { useTaskFilters, type DueFilter } from '../hooks/useTaskFilters';
import { useGuideView } from '../hooks/useGuideView';
import { SlidingPillTrack } from '../components/common/SlidingPillTrack';
import TaskList from '../components/tasks/TaskList';
import TaskForm from '../components/tasks/TaskForm';
import Modal from '../components/common/Modal';
import SearchBar from '../components/common/filters/SearchBar';
import FilterBar from '../components/common/filters/FilterBar';
import ThemeToggle from '../components/common/ThemeToggle';
import { BrandLogo, NotificationBellIcon } from '../components/common/Icons';
import { UserAvatar } from '../components/common/UserAvatar';
import { useUnreadNotificationCount } from '../hooks/useNotifications';
import { getDefaultTasksView } from '../utils/preferences';
import { toast } from '../store/toastStore';
import type { Task, TaskStatus } from '../types';
import type { ParsedQuickTask } from '../api/ai';
import styles from './TasksPage.module.css';

const QuickAiModal = lazy(() => import('../components/ai/quick-ai/QuickAiModal'));
const CalendarView = lazy(() => import('../components/calendar/CalendarView'));
const KanbanBoard = lazy(() => import('../components/kanban/KanbanBoard'));

function ViewLoader() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 320 }}>
      <div className="spinner" style={{ width: 28, height: 28 }} />
    </div>
  );
}

type ViewMode = 'list' | 'kanban' | 'calendar';
const MOBILE_TASKS_QUERY = '(max-width: 768px)';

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
  const startOfWeek = new Date(now);
  startOfWeek.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  startOfWeek.setHours(0, 0, 0, 0);
  const endOfWeek = new Date(startOfWeek);
  endOfWeek.setDate(startOfWeek.getDate() + 6);
  endOfWeek.setHours(23, 59, 59, 999);
  return d >= startOfWeek && d <= endOfWeek;
}

function matchesDueFilter(task: Task, due: DueFilter): boolean {
  const now = new Date();
  switch (due) {
    case 'overdue': {
      if (!task.due_date || task.status === 'completed') return false;
      const todayStr = new Date().toISOString().slice(0, 10);
      if (task.end_time) {
        // Has explicit end time: compare full datetime
        return new Date(`${task.due_date}T${task.end_time}`) < now;
      }
      // Date only: overdue once the day has passed
      return task.due_date < todayStr;
    }
    case 'today':
      return !!task.due_date && isToday(task.due_date);
    case 'this_week':
      return !!task.due_date && isThisWeek(task.due_date);
    case 'no_date':
      return !task.due_date;
  }
}

export default function TasksPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, signOut } = useAuthStore();
  const { data: tasks = [] } = useTasks();
  const { data: tags = [] } = useTags();
  const { data: projects = [] } = useProjects();
  const unreadCount = useUnreadNotificationCount();

  const [viewMode, setViewMode] = useState<ViewMode>(() => getDefaultTasksView());
  const [isMobile, setIsMobile] = useState(() => window.matchMedia(MOBILE_TASKS_QUERY).matches);
  const [navigationOpen, setNavigationOpen] = useState(false);
  const navigationTriggerRef = useRef<HTMLButtonElement>(null);
  const navigationCloseRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const media = window.matchMedia(MOBILE_TASKS_QUERY);
    const onChange = () => {
      setIsMobile(media.matches);
      setNavigationOpen(false);
    };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (navigationOpen) navigationCloseRef.current?.focus();
  }, [navigationOpen]);

  const closeNavigation = () => {
    setNavigationOpen(false);
    if (navigationOpen) requestAnimationFrame(() => navigationTriggerRef.current?.focus());
  };

  const navigateFromSidebar = (path: string) => {
    closeNavigation();
    navigate(path);
  };
  useGuideView(viewMode === 'calendar' ? undefined : viewMode);
  const [modalOpen, setModalOpen] = useState(false);
  const [isQuickAiOpen, setIsQuickAiOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | undefined>(undefined);
  const [quickAiDraft, setQuickAiDraft] = useState<ParsedQuickTask | undefined>(undefined);
  const [creatingStatus, setCreatingStatus] = useState<TaskStatus>('todo');

  // Handle the Quick AI shortcut and clear its URL trigger after use.
  useEffect(() => {
    const handleQuickAiEvent = () => setIsQuickAiOpen(true);
    window.addEventListener('quickai:focus', handleQuickAiEvent);

    if (location.search.includes('quickai=focus')) {
      const timer = setTimeout(() => {
        setIsQuickAiOpen(true);
        navigate(location.pathname, { replace: true });
      }, 0);
      return () => {
        clearTimeout(timer);
        window.removeEventListener('quickai:focus', handleQuickAiEvent);
      };
    }

    return () => window.removeEventListener('quickai:focus', handleQuickAiEvent);
  }, [location.pathname, location.search, navigate]);
  const [projectsExpanded, setProjectsExpanded] = useState<boolean>(() => {
    return localStorage.getItem('sidebar_projects_expanded') === 'true';
  });

  const toggleProjectsExpanded = () => {
    setProjectsExpanded((prev) => {
      const next = !prev;
      localStorage.setItem('sidebar_projects_expanded', String(next));
      return next;
    });
  };

  // Filter state (URL-backed)
  const {
    filters,
    toggleStatus,
    togglePriority,
    setDue,
    setSort,
    toggleTag,
    setQuery,
    clearAll,
    activeFilterCount,
  } = useTaskFilters();

  // Filtered tasks for Kanban & stats
  const filteredTasksForKanban = useMemo(() => {
    return tasks.filter((task) => {
      // 1. Search query
      if (filters.q.trim()) {
        const q = normalise(filters.q.trim());
        const inTitle = normalise(task.title).includes(q);
        const inDesc = task.description ? normalise(task.description).includes(q) : false;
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

      // 5. Tag filter
      if (filters.tags.length > 0) {
        const taskTagIds = (task.task_tags ?? []).map((tt) => tt.tags?.id).filter(Boolean);
        const hasAll = filters.tags.every((tagId) => taskTagIds.includes(tagId));
        if (!hasAll) return false;
      }

      return true;
    });
  }, [tasks, filters]);

  // Result count
  const [resultCount, setResultCount] = useState<number | undefined>(undefined);
  const handleResultCount = useCallback((n: number) => setResultCount(n), []);

  const openCreate = (status: TaskStatus = 'todo') => {
    setCreatingStatus(status);
    setEditingTask(undefined);
    setQuickAiDraft(undefined);
    setModalOpen(true);
  };
  const openEdit = (task: Task) => {
    setEditingTask(task);
    setQuickAiDraft(undefined);
    setModalOpen(true);
  };
  const closeModal = () => {
    setModalOpen(false);
    setEditingTask(undefined);
    setQuickAiDraft(undefined);
  };

  const handleFormSuccess = () => {
    const msg = editingTask
      ? `Đã cập nhật công việc "${editingTask.title}"`
      : 'Tạo công việc mới thành công ✨';
    toast.success(msg);
    closeModal();
  };

  // Stats
  const stats = {
    total: tasks.length,
    todo: tasks.filter((t) => t.status === 'todo').length,
    in_progress: tasks.filter((t) => t.status === 'in_progress').length,
    completed: tasks.filter((t) => t.status === 'completed').length,
    overdue: tasks.filter((t) => t.status === 'overdue').length,
  };

  const hasActiveSearch = filters.q.trim().length > 0;
  const hasAnyFilter = activeFilterCount > 0 || hasActiveSearch;

  return (
    <div className={styles.tasksPage}>
      {/* Sidebar */}
      {isMobile && navigationOpen && (
        <div className={styles.navigationBackdrop} onClick={closeNavigation} aria-hidden="true" />
      )}
      <aside
        id="tasks-navigation"
        className={styles.sidebar}
        hidden={isMobile && !navigationOpen}
        aria-label={t('task_list.navigation')}
        role={isMobile ? 'dialog' : undefined}
        aria-modal={isMobile && navigationOpen ? true : undefined}
        onKeyDown={(event) => {
          if (!isMobile || !navigationOpen) return;
          if (event.key === 'Escape') {
            event.preventDefault();
            closeNavigation();
          }
          if (event.key === 'Tab') {
            const controls = event.currentTarget.querySelectorAll<HTMLElement>(
              'button:not(:disabled), [tabindex="0"]',
            );
            const first = controls[0];
            const last = controls[controls.length - 1];
            if (event.shiftKey && event.target === first) {
              event.preventDefault();
              last?.focus();
            } else if (!event.shiftKey && event.target === last) {
              event.preventDefault();
              first?.focus();
            }
          }
        }}
      >
        <div className={styles.sidebarBrand}>
          <div className={styles.sidebarLogoIcon}>
            <BrandLogo size={28} />
          </div>
          <span className={styles.sidebarName}>Task Manager</span>
          <button
            ref={navigationCloseRef}
            type="button"
            className={styles.navigationClose}
            aria-label={t('task_list.close_navigation')}
            onClick={closeNavigation}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>

        <nav className={styles.sidebarNav}>
          <button
            type="button"
            className={`${styles.sidebarNavItem} ${styles.active}`}
            onClick={() => {
              closeNavigation();
              setViewMode('list');
              clearAll();
            }}
            title={t('common.all_tasks')}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
              <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
              <path d="M9 12l2 2 4-4" />
              <path d="M9 17h6" />
            </svg>
            <span>{t('common.all_tasks')}</span>
          </button>

          {/* Notifications nav item */}
          <button
            type="button"
            className={styles.sidebarNavItem}
            onClick={() => navigateFromSidebar('/notifications')}
            title={t('common.notifications')}
          >
            <NotificationBellIcon size={18} count={unreadCount} />
            <span>{t('common.notifications')}</span>
          </button>

          {/* Recurring Schedules nav item */}
          <button
            type="button"
            className={styles.sidebarNavItem}
            onClick={() => navigateFromSidebar('/recurring')}
            title={t('common.recurring')}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m17 2 4 4-4 4" />
              <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
              <path d="m7 22-4-4 4-4" />
              <path d="M21 13v1a4 4 0 0 1-4 4H3" />
            </svg>
            <span>{t('common.recurring')}</span>
          </button>

          {/* Projects nav accordion (Collapsible) */}
          <div className={styles.projectNavGroup}>
            <div
              className={`${styles.sidebarNavItem} ${projectsExpanded ? styles.projectNavActive : ''}`}
              onClick={toggleProjectsExpanded}
              title={t('common.projects')}
              style={{ cursor: 'pointer', userSelect: 'none' }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
              </svg>
              <span style={{ flex: 1 }}>{t('common.projects')}</span>
              {projects.length > 0 && (
                <span className={styles.badgePill} style={{ background: 'var(--color-surface-2)', color: 'var(--color-text-muted)' }}>
                  {projects.length}
                </span>
              )}
              {/* Quick Add Button */}
              <button
                type="button"
                className={styles.projectQuickAddBtn}
                onClick={(e) => {
                  e.stopPropagation();
                  navigateFromSidebar('/projects');
                }}
                title="Tạo dự án mới"
                aria-label="Tạo dự án mới"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="12" y1="5" x2="12" y2="19" />
                  <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
              </button>
              {/* Chevron indicator */}
              <span className={`${styles.chevronIcon} ${projectsExpanded ? styles.chevronExpanded : ''}`}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </span>
            </div>

            {/* Sub-items (expanded) */}
            {projectsExpanded && (
              <div className={styles.projectSubList}>
                {projects.length === 0 ? (
                  <div className={styles.projectEmptyHint}>
                    <span>{t('project.no_projects', 'Chưa có dự án nào')}</span>
                    <button
                      type="button"
                      className={styles.projectCreateLink}
                      onClick={() => navigateFromSidebar('/projects')}
                    >
                      {t('project.create_new', '+ Tạo dự án mới')}
                    </button>
                  </div>
                ) : (
                  <>
                    {projects.map((project) => (
                      <div
                        key={project.id}
                        className={styles.projectSubItem}
                        onClick={() => navigateFromSidebar(`/projects/${project.id}`)}
                        title={t('project.open_project', { name: project.name, defaultValue: `Mở dự án: ${project.name}` })}
                      >
                        <span
                          className={styles.projectDot}
                          style={{ background: project.color ?? '#7c5ff5' }}
                        />
                        <span className={styles.projectName}>{project.name}</span>
                        <span className={styles.projectCount}>{project.task_count ?? 0}</span>
                      </div>
                    ))}

                    <button
                      type="button"
                      className={styles.projectManageAllBtn}
                      onClick={() => navigateFromSidebar('/projects')}
                    >
                      <span>{t('project.manage_projects', 'Quản lý dự án')}</span>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="9 18 15 12 9 6" />
                      </svg>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          <div style={{ height: 1, background: 'var(--color-sidebar-border)', margin: '6px 8px' }} />

          {/* Dashboard nav item */}
          <button
            type="button"
            className={styles.sidebarNavItem}
            onClick={() => navigateFromSidebar('/dashboard')}
            title={t('common.dashboard')}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="7" height="7" rx="1" />
              <rect x="14" y="3" width="7" height="7" rx="1" />
              <rect x="3" y="14" width="7" height="7" rx="1" />
              <rect x="14" y="14" width="7" height="7" rx="1" />
            </svg>
            <span>{t('common.dashboard')}</span>
          </button>

          {/* Account nav item */}
          <button
            type="button"
            className={styles.sidebarNavItem}
            onClick={() => navigateFromSidebar('/account')}
            title={t('common.account')}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
            </svg>
            <span>{t('common.account')}</span>
          </button>
        </nav>

        <div className={styles.sidebarFooter}>
          <div className={styles.sidebarUserRow}>
            <div
              onClick={() => navigateFromSidebar('/account')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') navigateFromSidebar('/account'); }}
              title={t('common.account')}
              style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0, cursor: 'pointer' }}
            >
              <div
                className={styles.sidebarAvatar}
                style={{
                  ...(user?.user_metadata?.avatar_url
                    ? { borderColor: 'transparent', background: 'transparent' }
                    : user?.user_metadata?.avatar_color
                      ? {
                        background: `${user.user_metadata.avatar_color}30`,
                        borderColor: user.user_metadata.avatar_color,
                        color: user.user_metadata.avatar_color,
                      }
                      : {}),
                  overflow: 'hidden',
                }}
              >
                <UserAvatar
                  avatarUrl={user?.user_metadata?.avatar_url as string | undefined}
                  letter={(user?.user_metadata?.display_name?.[0] ?? user?.email?.[0] ?? 'U').toUpperCase()}
                  alt={user?.user_metadata?.display_name ?? 'Avatar'}
                />
              </div>
              <div className={styles.sidebarUserInfo}>
                <p className={styles.sidebarUserName}>
                  {user?.user_metadata?.display_name ?? user?.email?.split('@')[0]}
                </p>
                <p className={styles.sidebarUserEmail}>{user?.email}</p>
              </div>
            </div>
            <button
              type="button"
              className={styles.logoutBtn}
              onClick={signOut}
              id="sign-out-btn"
              title={t('common.logout')}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24"
                fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </button>
          </div>
        </div>
      </aside>

      {/* Main */}
      <main className={styles.tasksMain} inert={isMobile && navigationOpen}>
        <header className={styles.tasksHeader}>
          <button
            ref={navigationTriggerRef}
            type="button"
            className={styles.navigationTrigger}
            aria-label={t('task_list.open_navigation')}
            aria-controls="tasks-navigation"
            aria-expanded={isMobile && navigationOpen}
            onClick={() => setNavigationOpen(true)}
          >
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <div>
            <h1 className={styles.tasksTitle}>
              <span>
                {viewMode === 'calendar'
                  ? t('common.task_calendar')
                  : viewMode === 'kanban'
                    ? t('kanban.title')
                    : t('common.task_list')}
              </span>
              {!isMobile && (
                <span className={styles.headerCountPill}>
                  {viewMode === 'calendar' ? tasks.length : stats.total}
                </span>
              )}
            </h1>
            <p className={styles.tasksSubtitle}>
              {viewMode === 'calendar'
                ? `${t('common.total')}: ${tasks.length} ${t('common.task').toLowerCase()}`
                : hasAnyFilter
                  ? `${t('common.filtering')}: ${viewMode === 'kanban' ? filteredTasksForKanban.length : (resultCount ?? '…')} / ${t('common.total')}: ${stats.total} ${t('common.task').toLowerCase()}`
                  : `${t('common.total')}: ${stats.total} ${t('common.task').toLowerCase()}`}
            </p>
          </div>
          {isMobile && <ThemeToggle variant="icon" />}

          <div className={styles.headerActions}>
            {!isMobile && <ThemeToggle variant="icon" size="sm" />}

            {/* View mode toggle */}
            <SlidingPillTrack
              activeKey={isMobile ? `mobile-${viewMode}` : viewMode}
              className={styles.viewToggle}
              pillClassName={styles.viewTogglePill}
            >
              <button
                type="button"
                id="view-list-btn"
                data-active={viewMode === 'list'}
                aria-pressed={viewMode === 'list'}
                className={`btn btn-sm ${styles.viewToggleBtn} ${viewMode === 'list' ? styles.viewToggleActive : styles.viewToggleInactive}`}
                onClick={() => setViewMode('list')}
                title={t('common.view_list')}
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                  <rect x="1" y="2" width="14" height="2.5" rx="1.25" fill="currentColor" />
                  <rect x="1" y="6.75" width="14" height="2.5" rx="1.25" fill="currentColor" />
                  <rect x="1" y="11.5" width="14" height="2.5" rx="1.25" fill="currentColor" />
                </svg>
                {t('common.view_list')}
              </button>
              <button
                type="button"
                id="view-kanban-btn"
                data-active={viewMode === 'kanban'}
                aria-pressed={viewMode === 'kanban'}
                className={`btn btn-sm ${styles.viewToggleBtn} ${viewMode === 'kanban' ? styles.viewToggleActive : styles.viewToggleInactive}`}
                onClick={() => setViewMode('kanban')}
                title={t('common.view_kanban')}
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                  <rect x="1" y="2" width="4" height="12" rx="1.5" fill="currentColor" />
                  <rect x="6" y="2" width="4" height="9" rx="1.5" fill="currentColor" />
                  <rect x="11" y="2" width="4" height="6" rx="1.5" fill="currentColor" />
                </svg>
                {t('common.view_kanban')}
              </button>
              <button
                type="button"
                id="view-calendar-btn"
                data-active={viewMode === 'calendar'}
                aria-pressed={viewMode === 'calendar'}
                className={`btn btn-sm ${styles.viewToggleBtn} ${viewMode === 'calendar' ? styles.viewToggleActive : styles.viewToggleInactive}`}
                onClick={() => setViewMode('calendar')}
                title={t('common.view_calendar')}
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                  <rect x="1" y="3" width="14" height="12" rx="2" stroke="currentColor" strokeWidth="1.5" fill="none" />
                  <path d="M5 1v4M11 1v4M1 7h14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
                {t('common.view_calendar')}
              </button>
            </SlidingPillTrack>

            {/* Quick AI Assistant Button */}
            <button
              type="button"
              id="open-quick-ai-btn"
              className={styles.quickAiBtn}
              onClick={() => setIsQuickAiOpen(true)}
              title={t('quick_ai.btn_open_tooltip', { defaultValue: 'Mở Trợ lý tạo việc bằng AI (Ctrl + Q)' })}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={styles.quickAiSparkle}>
                <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" />
                <path d="M5 3v4M19 17v4M3 5h4M17 19h4" />
              </svg>
              <span>{isMobile ? 'Quick AI' : t('quick_ai.btn_open', { defaultValue: 'Tạo bằng AI' })}</span>
              <kbd className={styles.quickAiKbd}>Ctrl Q</kbd>
            </button>

            <button
              type="button"
              id="create-task-btn"
              className={`btn btn-primary ${styles.createTaskBtn}`}
              onClick={() => openCreate('todo')}
            >
              {t('common.create_task')}
            </button>
          </div>
        </header>

        {/* --- Toolbar: Search & Filters (active in list and kanban views) --- */}
        {(viewMode === 'list' || viewMode === 'kanban') && (
          <div className={`${styles.tasksToolbar} ${viewMode === 'kanban' ? styles.tasksToolbarCompact : ''}`}>
            <SearchBar
              id="task-search"
              value={filters.q}
              onChange={setQuery}
              placeholder={isMobile ? t('task_list.mobile_search') : undefined}
              resultCount={!isMobile && hasAnyFilter ? (viewMode === 'kanban' ? filteredTasksForKanban.length : resultCount) : undefined}
            />
            <FilterBar
              selectedStatus={filters.status}
              onToggleStatus={toggleStatus}
              selectedPriority={filters.priority}
              onTogglePriority={togglePriority}
              selectedDue={filters.due}
              onSetDue={setDue}
              selectedSort={filters.sort}
              onSetSort={setSort}
              availableTags={tags}
              selectedTagIds={filters.tags}
              onToggleTag={toggleTag}
              activeFilterCount={activeFilterCount}
              onClearAll={clearAll}
              compactPopover={viewMode === 'kanban'}
              mobile={isMobile}
            />
            {viewMode === 'list' && (() => {
              const total = stats.total || 0;
              const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);
              const segWidth = (n: number) => (total > 0 ? `${(n / total) * 100}%` : '0%');
              const statItems = [
                {
                  key: 'todo' as const,
                  label: t('status.todo'),
                  count: stats.todo,
                  color: 'var(--color-todo)',
                  isOverdue: false,
                },
                {
                  key: 'in_progress' as const,
                  label: isMobile ? t('status.short_in_progress') : t('status.in_progress'),
                  count: stats.in_progress,
                  color: 'var(--color-in-progress)',
                  isOverdue: false,
                },
                {
                  key: 'completed' as const,
                  label: isMobile ? t('status.short_completed') : t('status.completed'),
                  count: stats.completed,
                  color: 'var(--color-completed)',
                  isOverdue: false,
                },
                {
                  key: 'overdue' as const,
                  label: t('status.overdue'),
                  count: stats.overdue,
                  color: 'var(--color-overdue)',
                  isOverdue: true,
                },
              ];

              return (
                <div className={styles.statsSummaryStrip}>
                  <div className={styles.statsProgressTrack} aria-label="Task status progress">
                    <div
                      className={styles.statsProgressSeg}
                      style={{ width: segWidth(stats.completed), background: 'var(--color-completed)' }}
                      title={`${t('status.completed')}: ${stats.completed} (${pct(stats.completed)}%)`}
                    />
                    <div
                      className={styles.statsProgressSeg}
                      style={{ width: segWidth(stats.in_progress), background: 'var(--color-in-progress)' }}
                      title={`${t('status.in_progress')}: ${stats.in_progress} (${pct(stats.in_progress)}%)`}
                    />
                    <div
                      className={styles.statsProgressSeg}
                      style={{ width: segWidth(stats.todo), background: 'var(--color-todo)' }}
                      title={`${t('status.todo')}: ${stats.todo} (${pct(stats.todo)}%)`}
                    />
                    <div
                      className={styles.statsProgressSeg}
                      style={{ width: segWidth(stats.overdue), background: 'var(--color-overdue)' }}
                      title={`${t('status.overdue')}: ${stats.overdue} (${pct(stats.overdue)}%)`}
                    />
                  </div>

                  <div className={styles.quickStatsBar}>
                    {statItems.map((item) => {
                      const active = filters.status.includes(item.key);
                      return (
                        <button
                          key={item.key}
                          type="button"
                          className={`${styles.quickStatItem} ${active ? styles.quickStatItemActive : ''} ${item.isOverdue && item.count > 0 ? styles.quickStatItemOverdue : ''}`}
                          onClick={() => toggleStatus(item.key)}
                          aria-pressed={active}
                          title={`Lọc: ${item.label}`}
                        >
                          <span className={styles.statDot} style={{ background: item.color }} />
                          <span className={styles.statLabel}>{item.label}</span>
                          <span className={`${styles.quickStatCount} ${item.isOverdue && item.count > 0 ? styles.overdue : ''}`}>
                            {item.count}
                          </span>
                          <span className={styles.quickStatPct}>{pct(item.count)}%</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        <div className={viewMode === 'calendar' || viewMode === 'kanban' ? styles.tasksContentCalendar : styles.tasksContent}>
          {viewMode === 'list' && (
            <TaskList
              onEdit={openEdit}
              filters={filters}
              onResultCount={handleResultCount}
              compactDisplayControls={isMobile}
            />
          )}
          {viewMode === 'kanban' && (
            <Suspense fallback={<ViewLoader />}>
              <KanbanBoard
                tasks={filteredTasksForKanban}
                onEdit={openEdit}
                onQuickAdd={openCreate}
              />
            </Suspense>
          )}
          {viewMode === 'calendar' && (
            <Suspense fallback={<ViewLoader />}>
              <CalendarView
                tasks={tasks}
                onEditTask={openEdit}
                onCreateFromSlot={(slot) => {
                  setEditingTask(undefined);
                  setCreatingStatus('todo');
                  setQuickAiDraft({
                    title: '',
                    description: null,
                    priority: 'medium',
                    start_date: slot.startDate,
                    due_date: slot.dueDate,
                    start_time: slot.startTime,
                    end_time: slot.endTime,
                    project_id: null,
                    tag_ids: [],
                    recurrence: null,
                  });
                  setModalOpen(true);
                }}
              />
            </Suspense>
          )}
        </div>
      </main>

      {/* Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={closeModal}
        title={editingTask ? t('common.edit_task') : t('common.new_task')}
        maxWidth="760px"
        mobileForm={isMobile}
      >
        <TaskForm
          task={editingTask}
          initialData={quickAiDraft}
          defaultStatus={creatingStatus}
          onSuccess={handleFormSuccess}
          onCancel={closeModal}
          mobile={isMobile}
        />
      </Modal>

      {/* Quick AI Assistant Modal */}
      {isQuickAiOpen && (
        <Suspense fallback={null}>
          <QuickAiModal
            isOpen={isQuickAiOpen}
            onClose={() => setIsQuickAiOpen(false)}
            projects={projects}
            tags={tags}
            onEditDetail={(taskData) => {
              setEditingTask(undefined);
              setQuickAiDraft(taskData);
              setModalOpen(true);
            }}
          />
        </Suspense>
      )}
    </div>
  );
}

