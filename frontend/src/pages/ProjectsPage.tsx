import { useState, useMemo, useCallback, lazy, Suspense } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import MobilePageNavigation from '../components/common/MobilePageNavigation';
import { useAuthStore } from '../store/authStore';
import { useProjects, useCreateProject, useUpdateProject, useDeleteProject } from '../hooks/useProjects';
import { useTasks } from '../hooks/useTasks';
import { useUnreadNotificationCount } from '../hooks/useNotifications';
import { useListPagination } from '../hooks/useListPagination';
import { useGuideView } from '../hooks/useGuideView';
import { useMobileViewport } from '../hooks/useMobileViewport';
import Modal from '../components/common/Modal';
import TaskForm from '../components/tasks/TaskForm';
import ProjectFormModal, {
  type ProjectFormState,
} from '../components/projects/ProjectFormModal';
import { DEFAULT_PROJECT_COLOR } from '../components/projects/projectUtils';
import { ProjectDirectoryView } from '../components/projects/ProjectDirectoryView';
import { ProjectWorkspaceView } from '../components/projects/ProjectWorkspaceView';
import { BrandLogo, FolderIcon, NotificationBellIcon } from '../components/common/Icons';
import { UserAvatar } from '../components/common/UserAvatar';
import { toast } from '../store/toastStore';
import type { Task, Project, TaskStatus } from '../types';
import styles from './ProjectsPage.module.css';

const AiDecomposeModal = lazy(() => import('../components/ai/project-decompose/AiDecomposeModal'));

export default function ProjectsPage() {
  const { t, i18n } = useTranslation();
  const isEn = Boolean(i18n.language?.startsWith('en'));
  const isMobile = useMobileViewport();
  const navigate = useNavigate();
  const { projectId: routeProjectId } = useParams<{ projectId?: string }>();
  const { user, signOut } = useAuthStore();

  const { data: projects = [], isLoading: projectsLoading } = useProjects();
  const { data: allTasks = [] } = useTasks();
  const unreadCount = useUnreadNotificationCount();

  const createProject = useCreateProject();
  const updateProject = useUpdateProject();
  const deleteProject = useDeleteProject();

  const [archiveTab, setArchiveTab] = useState<'active' | 'archived'>('active');
  const [viewMode, setViewMode] = useState<'list' | 'kanban'>('list');
  useGuideView(routeProjectId ? viewMode : undefined);
  const [taskModalDefaultStatus, setTaskModalDefaultStatus] = useState<TaskStatus>('todo');
  const [searchQuery, setSearchQuery] = useState('');
  const [switcherQuery, setSwitcherQuery] = useState('');

  const activeProjects = useMemo(() => projects.filter((p) => !p.is_archived), [projects]);
  const archivedProjects = useMemo(() => projects.filter((p) => p.is_archived), [projects]);
  const baseProjects = archiveTab === 'active' ? activeProjects : archivedProjects;

  const displayedProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return baseProjects;
    return baseProjects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.description && p.description.toLowerCase().includes(q))
    );
  }, [baseProjects, searchQuery]);

  const projectsPagination = useListPagination(displayedProjects, {
    storageKey: 'projects_pagination',
    defaultPageSize: 6,
    pageSizeOptions: [6, 12, 18, 24],
  });

  const switcherProjects = useMemo(() => {
    const q = switcherQuery.trim().toLowerCase();
    const list = projects.filter((p) => !p.is_archived || p.id === routeProjectId);
    if (!q) return list;
    return list.filter((p) => p.name.toLowerCase().includes(q));
  }, [projects, switcherQuery, routeProjectId]);

  const isWorkspaceView = Boolean(routeProjectId);

  const selectedProject: Project | undefined = useMemo(() => {
    if (!routeProjectId) return undefined;
    return projects.find((p) => p.id === routeProjectId);
  }, [projects, routeProjectId]);

  const projectTasks = useMemo(() => {
    if (!selectedProject) return [];
    return allTasks.filter((t) => t.project_id === selectedProject.id);
  }, [allTasks, selectedProject]);

  const { completedCount, progress } = useMemo(() => {
    if (!selectedProject || projectTasks.length === 0) {
      return { completedCount: 0, progress: 0 };
    }
    const done = projectTasks.filter((t) => t.status === 'completed').length;
    return {
      completedCount: done,
      progress: Math.round((done / projectTasks.length) * 100),
    };
  }, [selectedProject, projectTasks]);

  const [showCreateProject, setShowCreateProject] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [deletingProject, setDeletingProject] = useState<Project | null>(null);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | undefined>();
  const [aiDecomposeOpen, setAiDecomposeOpen] = useState(false);

  const handleSelectProject = useCallback(
    (id: string) => {
      setSwitcherQuery('');
      navigate(`/projects/${id}`);
    },
    [navigate]
  );

  const handleChangeArchiveTab = useCallback((tab: 'active' | 'archived') => {
    setArchiveTab(tab);
    setSearchQuery('');
  }, []);

  const handleCreateProject = async (data: ProjectFormState) => {
    try {
      const created = await createProject.mutateAsync({
        name: data.name,
        description: data.description || undefined,
        color: data.color,
        status: data.status,
        due_date: data.due_date || undefined,
      });
      navigate(`/projects/${created.id}`);
      setShowCreateProject(false);
      toast.success(
        t('project.toast_created', {
          name: created.name,
          defaultValue: `Đã tạo dự án "${created.name}"`,
        })
      );
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : t('project.toast_create_failed', 'Không tạo được dự án')
      );
    }
  };

  const handleUpdateProject = async (data: ProjectFormState) => {
    if (!editingProject) return;
    try {
      await updateProject.mutateAsync({
        id: editingProject.id,
        payload: {
          name: data.name,
          description: data.description || undefined,
          color: data.color,
          status: data.status,
          due_date: data.due_date || undefined,
        },
      });
      setEditingProject(null);
      toast.success(t('project.toast_updated', 'Đã cập nhật dự án'));
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : t('project.toast_update_failed', 'Không cập nhật được dự án')
      );
    }
  };

  const handleToggleArchive = useCallback(
    async (project: Project, archive: boolean) => {
      try {
        await updateProject.mutateAsync({
          id: project.id,
          payload: { is_archived: archive },
        });
        toast.success(
          archive
            ? t('project.toast_archived', {
              name: project.name,
              defaultValue: `Đã lưu trữ dự án "${project.name}"`,
            })
            : t('project.toast_unarchived', {
              name: project.name,
              defaultValue: `Đã khôi phục dự án "${project.name}"`,
            })
        );
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : 'Không thay đổi được trạng thái lưu trữ');
      }
    },
    [updateProject, t]
  );

  const handleDeleteProject = async () => {
    if (!deletingProject) return;
    try {
      await deleteProject.mutateAsync(deletingProject.id);
      if (routeProjectId === deletingProject.id) {
        navigate('/projects');
      }
      setDeletingProject(null);
      toast.success(
        t('project.toast_deleted', {
          name: deletingProject.name,
          defaultValue: `Đã xoá dự án "${deletingProject.name}"`,
        })
      );
    } catch (err: unknown) {
      toast.error(
        err instanceof Error ? err.message : t('project.toast_delete_failed', 'Không xoá được dự án')
      );
    }
  };

  const handleCreateTask = useCallback((defaultStatus: TaskStatus = 'todo') => {
    setTaskModalDefaultStatus(defaultStatus);
    setEditingTask(undefined);
    setTaskModalOpen(true);
  }, []);

  const handleEditTask = useCallback((task: Task) => {
    setEditingTask(task);
    setTaskModalOpen(true);
  }, []);

  return (
    <div className={styles.projectsPage} data-mobile-navigation-page>
      <MobilePageNavigation
        sidebarClassName={styles.appSidebar}
        title={isWorkspaceView && selectedProject ? selectedProject.name : t('project.sidebar_title', 'Dự án')}
        subtitle={!isWorkspaceView ? `${activeProjects.length} ${t('project.tab_active', 'đang hoạt động').toLowerCase()} · ${archivedProjects.length} ${t('project.tab_archived', 'đã lưu trữ').toLowerCase()}` : undefined}
      >
        <div
          className={styles.sidebarBrand}
          onClick={() => navigate('/tasks')}
          style={{ cursor: 'pointer' }}
        >
          <BrandLogo size={28} />
          <span className={styles.sidebarName}>Task Manager</span>
        </div>

        <nav className={styles.appSidebarNav}>
          <button type="button" className={styles.appNavItem} onClick={() => navigate('/tasks')}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
              <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
              <path d="M9 12l2 2 4-4" /><path d="M9 17h6" />
            </svg>
            <span>{t('common.all_tasks')}</span>
          </button>

          <button type="button" className={styles.appNavItem} onClick={() => navigate('/notifications')}>
            <NotificationBellIcon size={18} count={unreadCount} />
            <span>{t('common.notifications')}</span>
          </button>

          <button type="button" className={styles.appNavItem} onClick={() => navigate('/recurring')}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m17 2 4 4-4 4" />
              <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
              <path d="m7 22-4-4 4-4" />
              <path d="M21 13v1a4 4 0 0 1-4 4H3" />
            </svg>
            <span>{t('common.recurring')}</span>
          </button>

          <button
            type="button"
            className={`${styles.appNavItem} ${styles.appNavItemActive}`}
            onClick={() => {
              if (isWorkspaceView) navigate('/projects');
            }}
          >
            <FolderIcon size={18} />
            <span>{t('common.projects')}</span>
          </button>

          <div style={{ height: 1, background: 'var(--color-sidebar-border)', margin: '6px 8px' }} />

          <button type="button" className={styles.appNavItem} onClick={() => navigate('/dashboard')}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="7" height="7" rx="1" />
              <rect x="14" y="3" width="7" height="7" rx="1" />
              <rect x="3" y="14" width="7" height="7" rx="1" />
              <rect x="14" y="14" width="7" height="7" rx="1" />
            </svg>
            <span>{t('common.dashboard')}</span>
          </button>

          <button type="button" className={styles.appNavItem} onClick={() => navigate('/account')}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
            </svg>
            <span>{t('common.account')}</span>
          </button>
        </nav>

        <div className={styles.appSidebarFooter}>
          <div className={styles.sidebarUserRow}>
            <div
              onClick={() => navigate('/account')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') navigate('/account'); }}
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
              title={t('common.logout')}
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </button>
          </div>
        </div>
      </MobilePageNavigation>

      <main className={styles.main}>
        {!isWorkspaceView ? (
          <ProjectDirectoryView
            totalProjectsCount={projects.length}
            activeCount={activeProjects.length}
            archivedCount={archivedProjects.length}
            archiveTab={archiveTab}
            searchQuery={searchQuery}
            projectsLoading={projectsLoading}
            displayedProjectsCount={displayedProjects.length}
            pagination={projectsPagination}
            onSearchChange={setSearchQuery}
            onChangeArchiveTab={handleChangeArchiveTab}
            onCreateProject={() => setShowCreateProject(true)}
            onSelectProject={handleSelectProject}
            onToggleArchive={handleToggleArchive}
            onEditProject={setEditingProject}
            onDeleteProject={setDeletingProject}
          />
        ) : !selectedProject ? (
          <div className={styles.emptyState}>
            {projectsLoading ? (
              <div className="spinner" style={{ width: 28, height: 28 }} />
            ) : (
              <>
                <div className={styles.emptyIconCircle}>
                  <FolderIcon size={28} />
                </div>
                <h2 className={styles.emptyTitle}>{t('project.not_found', 'Không tìm thấy dự án')}</h2>
                <button type="button" className="btn btn-primary" onClick={() => navigate('/projects')}>
                  ← {t('project.back_to_list', 'Quay lại danh sách dự án')}
                </button>
              </>
            )}
          </div>
        ) : (
          <ProjectWorkspaceView
            selectedProject={selectedProject}
            switcherProjects={switcherProjects}
            switcherQuery={switcherQuery}
            projectTasks={projectTasks}
            completedCount={completedCount}
            progress={progress}
            viewMode={viewMode}
            isEn={isEn}
            onSwitcherQueryChange={setSwitcherQuery}
            onBackToProjects={() => navigate('/projects')}
            onSelectProject={handleSelectProject}
            onCreateProject={() => setShowCreateProject(true)}
            onChangeViewMode={setViewMode}
            onToggleArchive={handleToggleArchive}
            onEditProject={setEditingProject}
            onDeleteProject={setDeletingProject}
            onOpenAiDecompose={() => setAiDecomposeOpen(true)}
            onCreateTask={handleCreateTask}
            onEditTask={handleEditTask}
          />
        )}
      </main>

      <Modal
        isOpen={showCreateProject}
        onClose={() => setShowCreateProject(false)}
        title={t('project.new_project_modal_title', 'Tạo dự án mới')}
      >
        <ProjectFormModal
          onSubmit={handleCreateProject}
          onCancel={() => setShowCreateProject(false)}
          isPending={createProject.isPending}
          title={t('project.create_btn', 'Tạo dự án')}
        />
      </Modal>

      <Modal
        isOpen={Boolean(editingProject)}
        onClose={() => setEditingProject(null)}
        title={t('project.edit_project_modal_title', {
          name: editingProject?.name,
          defaultValue: `Chỉnh sửa: ${editingProject?.name}`,
        })}
      >
        {editingProject && (
          <ProjectFormModal
            initial={{
              name: editingProject.name,
              description: editingProject.description ?? '',
              color: editingProject.color ?? DEFAULT_PROJECT_COLOR,
              status: editingProject.status ?? 'active',
              due_date: editingProject.due_date ?? '',
            }}
            onSubmit={handleUpdateProject}
            onCancel={() => setEditingProject(null)}
            isPending={updateProject.isPending}
            title={t('project.update_btn', 'Cập nhật')}
          />
        )}
      </Modal>

      <Modal
        isOpen={Boolean(deletingProject)}
        onClose={() => setDeletingProject(null)}
        title={t('project.delete_project_modal_title', 'Xoá dự án')}
      >
        {deletingProject && (
          <div className={styles.deleteConfirm}>
            <p>
              {t('project.delete_confirm_msg', {
                name: deletingProject.name,
                defaultValue: `Bạn có chắc muốn xoá dự án "${deletingProject.name}"?`,
              })}
            </p>
            <div className={styles.deleteWarning}>
              {t(
                'project.delete_warning',
                '⚠️ Các công việc trong dự án sẽ không bị xoá, chúng sẽ trở thành công việc tự do (không thuộc dự án nào).'
              )}
            </div>
            <div className={styles.modalActions}>
              <button className="btn btn-secondary" onClick={() => setDeletingProject(null)}>
                {t('project.cancel', 'Huỷ')}
              </button>
              <button
                className="btn btn-primary"
                style={{ background: 'var(--color-overdue)' }}
                onClick={handleDeleteProject}
                disabled={deleteProject.isPending}
              >
                {deleteProject.isPending
                  ? t('project.deleting_btn', 'Đang xoá...')
                  : t('project.delete_btn', 'Xoá dự án')}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={taskModalOpen}
        onClose={() => {
          setTaskModalOpen(false);
          setEditingTask(undefined);
        }}
        title={
          editingTask
            ? t('common.edit_task', 'Sửa Công Việc')
            : t('common.new_task', 'Tạo Công Việc Mới')
        }
        maxWidth="760px"
        mobileForm={isMobile}
      >
        <TaskForm
          mobile={isMobile}
          task={editingTask}
          defaultStatus={taskModalDefaultStatus}
          defaultProjectId={selectedProject?.id}
          onSuccess={() => {
            toast.success(
              editingTask
                ? t('project.toast_task_updated', 'Đã cập nhật công việc')
                : t('project.toast_task_created', 'Tạo công việc thành công ✨')
            );
            setTaskModalOpen(false);
            setEditingTask(undefined);
          }}
          onCancel={() => {
            setTaskModalOpen(false);
            setEditingTask(undefined);
          }}
        />
      </Modal>

      {aiDecomposeOpen && selectedProject && (
        <Suspense fallback={null}>
          <AiDecomposeModal
            project={selectedProject}
            onClose={() => setAiDecomposeOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
