import { memo, lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMobileViewport } from '../../hooks/useMobileViewport';
import type { Project, Task, TaskStatus } from '../../types';
import { SlidingPillTrack } from '../common/SlidingPillTrack';
import TaskList from '../tasks/TaskList';
import ThemeToggle from '../common/ThemeToggle';
import {
  EditIcon,
  TrashIcon,
  ArchiveIcon,
  RestoreIcon,
  ListIcon,
  KanbanIcon,
} from '../common/Icons';
import {
  DEFAULT_PROJECT_COLOR,
  formatProjectDate,
  checkProjectOverdue,
} from './projectUtils';
import styles from '../../pages/ProjectsPage.module.css';

const KanbanBoard = lazy(() => import('../kanban/KanbanBoard'));

interface ProjectWorkspaceViewProps {
  selectedProject: Project;
  switcherProjects: Project[];
  switcherQuery: string;
  projectTasks: Task[];
  completedCount: number;
  progress: number;
  viewMode: 'list' | 'kanban';
  isEn: boolean;
  onSwitcherQueryChange: (val: string) => void;
  onBackToProjects: () => void;
  onSelectProject: (id: string) => void;
  onCreateProject: () => void;
  onChangeViewMode: (mode: 'list' | 'kanban') => void;
  onToggleArchive: (project: Project, archive: boolean) => void;
  onEditProject: (project: Project) => void;
  onDeleteProject: (project: Project) => void;
  onOpenAiDecompose: () => void;
  onCreateTask: (defaultStatus?: TaskStatus) => void;
  onEditTask: (task: Task) => void;
}

export const ProjectWorkspaceView = memo(function ProjectWorkspaceView({
  selectedProject,
  switcherProjects,
  switcherQuery,
  projectTasks,
  completedCount,
  progress,
  viewMode,
  isEn,
  onSwitcherQueryChange,
  onBackToProjects,
  onSelectProject,
  onCreateProject,
  onChangeViewMode,
  onToggleArchive,
  onEditProject,
  onDeleteProject,
  onOpenAiDecompose,
  onCreateTask,
  onEditTask,
}: ProjectWorkspaceViewProps) {
  const { t } = useTranslation();
  const isMobile = useMobileViewport();
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  const switcherRef = useRef<HTMLDivElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(e.target as Node)) {
        setSwitcherOpen(false);
      }
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <>
      <div className={styles.workspaceHeaderWrap}>
        <div className={styles.workspaceHeader}>
          <div className={styles.workspaceHeaderLeft}>
            <button
              type="button"
              className={styles.backToProjectsBtn}
              onClick={onBackToProjects}
              title={t('project.back_to_list', 'Danh sách dự án')}
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="15 18 9 12 15 6" />
              </svg>
              <span>{t('project.sidebar_title', 'Dự án')}</span>
            </button>

            <span className={styles.headerSep}>/</span>

            <div className={styles.switcherWrap} ref={switcherRef}>
              <button
                type="button"
                className={styles.switcherTrigger}
                onClick={() => setSwitcherOpen((v) => !v)}
                title={t('project.switch_project', 'Chuyển nhanh dự án')}
              >
                <span
                  className={styles.projectColorDot}
                  style={{ background: selectedProject.color ?? DEFAULT_PROJECT_COLOR }}
                />
                <span className={styles.topBarName}>{selectedProject.name}</span>
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ opacity: 0.6 }}
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>

              {switcherOpen && (
                <div className={styles.switcherPopover}>
                  <input
                    type="text"
                    className={styles.switcherSearch}
                    placeholder={t('project.search_placeholder', 'Tìm dự án...')}
                    value={switcherQuery}
                    onChange={(e) => onSwitcherQueryChange(e.target.value)}
                    autoFocus
                  />
                  <div className={styles.switcherList}>
                    {switcherProjects.length === 0 ? (
                      <div className={styles.switcherEmpty}>
                        {t('project.no_search_results', 'Không tìm thấy dự án nào.')}
                      </div>
                    ) : (
                      switcherProjects.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          className={`${styles.switcherItem} ${
                            p.id === selectedProject.id ? styles.switcherItemActive : ''
                          }`}
                          onClick={() => {
                            setSwitcherOpen(false);
                            onSelectProject(p.id);
                          }}
                        >
                          <span
                            className={styles.navDot}
                            style={{ background: p.color ?? DEFAULT_PROJECT_COLOR }}
                          />
                          <span className={styles.switcherItemName}>{p.name}</span>
                          <span className={styles.switcherItemCount}>{p.task_count ?? 0}</span>
                        </button>
                      ))
                    )}
                  </div>
                  <button
                    type="button"
                    className={styles.switcherCreateBtn}
                    onClick={() => {
                      setSwitcherOpen(false);
                      onCreateProject();
                    }}
                  >
                    {t('project.create_new', '+ Tạo dự án mới')}
                  </button>
                </div>
              )}
            </div>

            <span className={styles.workspaceProgressPill}>
              {completedCount}/{projectTasks.length} · {progress}%
            </span>

            {selectedProject.due_date && (
              <span
                className={`${styles.dueBadge} ${
                  checkProjectOverdue(selectedProject.due_date, selectedProject.status)
                    ? styles.dueBadgeOverdue
                    : ''
                }`}
              >
                {formatProjectDate(selectedProject.due_date)}
              </span>
            )}

            {selectedProject.is_archived && (
              <span className={styles.archivedTag}>
                {t('project.archived_badge', 'Đã lưu trữ')}
              </span>
            )}
          </div>

          <div className={styles.topBarActions}>
            <ThemeToggle variant="icon" size="sm" className={styles.desktopTheme} />

            <SlidingPillTrack
              activeKey={viewMode}
              className={styles.viewSwitcher}
              pillClassName={styles.viewSwitcherPill}
            >
              <button
                type="button"
                data-active={viewMode === 'list'}
                className={`${styles.viewBtn} ${viewMode === 'list' ? styles.viewBtnActive : ''}`}
                onClick={() => onChangeViewMode('list')}
                title={t('project.view_list', 'Danh sách')}
              >
                <ListIcon size={14} />
                <span>{t('project.view_list', 'Danh sách')}</span>
              </button>
              <button
                type="button"
                data-active={viewMode === 'kanban'}
                className={`${styles.viewBtn} ${
                  viewMode === 'kanban' ? styles.viewBtnActive : ''
                }`}
                onClick={() => onChangeViewMode('kanban')}
                title={t('project.view_kanban', 'Kanban')}
              >
                <KanbanIcon size={14} />
                <span>{t('project.view_kanban', 'Kanban')}</span>
              </button>
            </SlidingPillTrack>

            <div className={styles.moreMenuWrap} ref={moreMenuRef}>
              <button
                type="button"
                className={styles.moreMenuBtn}
                onClick={() => setMoreMenuOpen((v) => !v)}
                title={t('common.more', 'Thao tác khác')}
                aria-label={t('common.more', 'Thao tác khác')}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <circle cx="5" cy="12" r="2" />
                  <circle cx="12" cy="12" r="2" />
                  <circle cx="19" cy="12" r="2" />
                </svg>
              </button>

              {moreMenuOpen && (
                <div className={styles.moreMenuDropdown}>
                  <button
                    type="button"
                    className={styles.moreMenuItem}
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onToggleArchive(selectedProject, !selectedProject.is_archived);
                    }}
                  >
                    {selectedProject.is_archived ? (
                      <RestoreIcon size={14} />
                    ) : (
                      <ArchiveIcon size={14} />
                    )}
                    <span>
                      {selectedProject.is_archived
                        ? t('project.unarchive_btn', 'Khôi phục')
                        : t('project.archive_btn', 'Lưu trữ')}
                    </span>
                  </button>
                  <button
                    type="button"
                    className={styles.moreMenuItem}
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onEditProject(selectedProject);
                    }}
                  >
                    <EditIcon size={14} />
                    <span>{t('project.edit_project', 'Chỉnh sửa dự án')}</span>
                  </button>
                  <button
                    type="button"
                    className={`${styles.moreMenuItem} ${styles.moreMenuItemDanger}`}
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onDeleteProject(selectedProject);
                    }}
                  >
                    <TrashIcon size={14} />
                    <span>{t('project.delete_project', 'Xoá dự án')}</span>
                  </button>
                </div>
              )}
            </div>

            {!selectedProject.is_archived && (
              <button
                type="button"
                className={styles.aiDecomposeBtn}
                onClick={onOpenAiDecompose}
                title={isEn ? 'Decompose project with AI' : 'Phân tích dự án bằng AI'}
              >
                <span>✨</span>
                <span>{isEn ? 'AI Decompose' : 'Phân tích AI'}</span>
              </button>
            )}

            <button type="button" className="btn btn-primary btn-sm" onClick={() => onCreateTask()}>
              {t('project.create_task', '+ Tạo task')}
            </button>
          </div>
        </div>

        <div className={styles.thinProgressTrack}>
          <div
            className={styles.thinProgressFill}
            style={{
              width: `${progress}%`,
              background: selectedProject.color
                ? `linear-gradient(90deg, ${selectedProject.color}, #10b981)`
                : 'linear-gradient(90deg, #7c5ff5, #10b981)',
            }}
          />
        </div>
      </div>

      {viewMode === 'list' ? (
        <div className={styles.content}>
          {projectTasks.length === 0 ? (
            <div className={styles.emptyState}>
              <div className={styles.emptyIcon}>📋</div>
              <h3 className={styles.emptyTitle}>
                {t('project.empty_tasks_title', 'Dự án chưa có task nào')}
              </h3>
              <p className={styles.emptyDesc}>
                {t(
                  'project.empty_tasks_desc',
                  'Bắt đầu bằng cách thêm các công việc cần làm cho dự án này.'
                )}
              </p>
              <button className="btn btn-primary" onClick={() => onCreateTask()}>
                {t('project.create_first_task', '+ Tạo task đầu tiên')}
              </button>
            </div>
          ) : (
            <TaskList
              tasks={projectTasks}
              onEditTask={onEditTask}
              onResultCount={() => {}}
              compactDisplayControls={isMobile}
            />
          )}
        </div>
      ) : (
        <div className={styles.kanbanWrap}>
          <Suspense
            fallback={
              <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}>
                <div className="spinner" style={{ width: 28, height: 28 }} />
              </div>
            }
          >
            <KanbanBoard
              tasks={projectTasks}
              onEdit={onEditTask}
              onQuickAdd={(status) => onCreateTask(status)}
            />
          </Suspense>
        </div>
      )}
    </>
  );
});
