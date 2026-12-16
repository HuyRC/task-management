import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import type { Project } from '../../types';
import type { PaginationDisplayMode } from '../../hooks/useListPagination';
import { useTwoStepConfirm } from '../../hooks/useTwoStepConfirm';
import {
  SearchInputBar,
  PaginationToolbar,
  PaginationFooter,
} from '../common/filters/ListSearchAndPagination';
import { SlidingPillTrack } from '../common/SlidingPillTrack';
import ThemeToggle from '../common/ThemeToggle';
import {
  EditIcon,
  TrashIcon,
  FolderIcon,
  ArchiveIcon,
  RestoreIcon,
} from '../common/Icons';
import {
  DEFAULT_PROJECT_COLOR,
  formatProjectDate,
  checkProjectOverdue,
} from './projectUtils';
import styles from '../../pages/ProjectsPage.module.css';

interface PaginationState {
  mode: PaginationDisplayMode;
  currentPage: number;
  totalPages: number;
  pageNumbers: (number | 'ellipsis')[];
  startIndex: number;
  endIndex: number;
  visibleCount: number;
  totalItems: number;
  pageSize: number;
  pageSizeOptions: number[];
  displayedItems: Project[];
  resetPagination: () => void;
  handlePageSizeChange: (size: number) => void;
  handleModeChange: (mode: PaginationDisplayMode) => void;
  goToPage: (page: number) => void;
  handleLoadMore: () => void;
}

interface ProjectDirectoryViewProps {
  totalProjectsCount: number;
  activeCount: number;
  archivedCount: number;
  archiveTab: 'active' | 'archived';
  searchQuery: string;
  projectsLoading: boolean;
  displayedProjectsCount: number;
  pagination: PaginationState;
  onSearchChange: (val: string) => void;
  onChangeArchiveTab: (tab: 'active' | 'archived') => void;
  onCreateProject: () => void;
  onSelectProject: (id: string) => void;
  onToggleArchive: (project: Project, archive: boolean) => void;
  onEditProject: (project: Project) => void;
  onDeleteProject: (project: Project) => Promise<void>;
  isDeletingProject: boolean;
}

export const ProjectDirectoryView = memo(function ProjectDirectoryView({
  totalProjectsCount,
  activeCount,
  archivedCount,
  archiveTab,
  searchQuery,
  projectsLoading,
  displayedProjectsCount,
  pagination,
  onSearchChange,
  onChangeArchiveTab,
  onCreateProject,
  onSelectProject,
  onToggleArchive,
  onEditProject,
  onDeleteProject,
  isDeletingProject,
}: ProjectDirectoryViewProps) {
  const { t } = useTranslation();
  const { confirmKey, requestConfirm } = useTwoStepConfirm();

  return (
    <>
      <header className={styles.pageHeader}>
        <div className={styles.pageHeaderLeft}>
          <div className={styles.headerIconBadge}>
            <FolderIcon size={20} />
          </div>
          <div>
            <div className={styles.pageTitleRow}>
              <h1 className={styles.pageTitle}>{t('project.sidebar_title', 'Dự án')}</h1>
              <span className={styles.headerCountPill}>{totalProjectsCount}</span>
            </div>
            <p className={styles.pageSubtitle}>
              {activeCount} {t('project.tab_active', 'đang hoạt động').toLowerCase()} ·{' '}
              {archivedCount} {t('project.tab_archived', 'đã lưu trữ').toLowerCase()}
            </p>
          </div>
        </div>

        <div className={styles.pageHeaderRight}>
          <ThemeToggle variant="icon" size="sm" className={styles.desktopTheme} />
          <button
            type="button"
            className="btn btn-primary"
            onClick={onCreateProject}
          >
            {t('project.create_new', '+ Tạo dự án mới')}
          </button>
        </div>
      </header>

      <div className={styles.directoryControlsBar}>
        <div className={styles.directoryControlsInner}>
          <SearchInputBar
            id="project-search"
            value={searchQuery}
            onChange={(val) => {
              onSearchChange(val);
              pagination.resetPagination();
            }}
            placeholder={t('project.search_placeholder', 'Tìm dự án theo tên hoặc mô tả...')}
          />

          <div className={styles.projectHubControls}>
            <SlidingPillTrack
              activeKey={archiveTab}
              className={styles.segmentedTabs}
              pillClassName={styles.segmentedTabPill}
            >
              <button
                type="button"
                data-active={archiveTab === 'active'}
                className={`${styles.segmentedTabBtn} ${
                  archiveTab === 'active' ? styles.segmentedTabActive : ''
                }`}
                onClick={() => {
                  onChangeArchiveTab('active');
                  pagination.resetPagination();
                }}
              >
                <span>{t('project.tab_active', 'Đang hoạt động')}</span>
                <span className={styles.segmentedTabCount}>{activeCount}</span>
              </button>
              <button
                type="button"
                data-active={archiveTab === 'archived'}
                className={`${styles.segmentedTabBtn} ${
                  archiveTab === 'archived' ? styles.segmentedTabActive : ''
                }`}
                onClick={() => {
                  onChangeArchiveTab('archived');
                  pagination.resetPagination();
                }}
              >
                <span>{t('project.tab_archived', 'Đã lưu trữ')}</span>
                <span className={styles.segmentedTabCount}>{archivedCount}</span>
              </button>
            </SlidingPillTrack>
            <button
              type="button"
              className={`btn btn-primary ${styles.mobileCreateProjectButton}`}
              onClick={onCreateProject}
              title={t('project.create_new', '+ Tạo dự án mới')}
            >
              <span>{t('project.create_new', '+ Tạo dự án mới')}</span>
            </button>
          </div>

          <PaginationToolbar
            mode={pagination.mode}
            startIndex={pagination.startIndex}
            endIndex={pagination.endIndex}
            visibleCount={pagination.visibleCount}
            totalItems={pagination.totalItems}
            itemLabel={t('project.sidebar_title', 'dự án').toLowerCase()}
            pageSize={pagination.pageSize}
            pageSizeOptions={pagination.pageSizeOptions}
            onPageSizeChange={pagination.handlePageSizeChange}
            onModeChange={pagination.handleModeChange}
            selectId="projects-page-size"
            mobileCompact
          />
        </div>
      </div>

      <div className={styles.directoryArea}>
        <div className={styles.directoryInner}>
          {projectsLoading ? (
            <div className={styles.projectsGrid}>
              <div className={styles.skeletonCard} />
              <div className={styles.skeletonCard} />
              <div className={styles.skeletonCard} />
            </div>
          ) : displayedProjectsCount === 0 ? (
            <div className={styles.emptyState}>
              <div className={styles.emptyIconCircle}>
                <FolderIcon size={28} />
              </div>
              <h2 className={styles.emptyTitle}>
                {searchQuery.trim()
                  ? t('project.no_search_results', 'Không tìm thấy dự án nào.')
                  : archiveTab === 'active'
                    ? t('project.empty_title', 'Chưa có dự án nào')
                    : t('project.no_archived_projects', 'Không có dự án nào đã lưu trữ.')}
              </h2>
              <p className={styles.emptyDesc}>
                {t(
                  'project.empty_desc',
                  'Tạo dự án đầu tiên để gom nhóm các công việc, theo dõi tiến độ hoàn thành trực quan.'
                )}
              </p>
              {archiveTab === 'active' && !searchQuery.trim() && (
                <button type="button" className="btn btn-primary" onClick={onCreateProject}>
                  {t('project.create_first', '+ Tạo dự án đầu tiên')}
                </button>
              )}
            </div>
          ) : (
            <>
              <div className={styles.projectsGrid}>
                {pagination.displayedItems.map((project) => {
                  const total = project.task_count ?? 0;
                  const done = project.completed_count ?? 0;
                  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
                  const isOverdue = checkProjectOverdue(project.due_date, project.status);
                  const confirmDelete = confirmKey === project.id;

                  return (
                    <div
                      key={project.id}
                      className={styles.projectCard}
                      onClick={() => onSelectProject(project.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault();
                          onSelectProject(project.id);
                        }
                      }}
                    >
                      <div className={styles.projectCardTop}>
                        <div className={styles.projectCardTitleGroup}>
                          <span
                            className={styles.projectCardColor}
                            style={{ background: project.color ?? DEFAULT_PROJECT_COLOR }}
                          />
                          <h3 className={styles.projectCardName}>{project.name}</h3>
                        </div>
                        <span
                          className={`${styles.cardStatusPill} ${
                            project.status === 'completed'
                              ? styles.cardStatusCompleted
                              : project.status === 'on_hold'
                                ? styles.cardStatusOnHold
                                : styles.cardStatusActive
                          }`}
                        >
                          {project.status === 'completed'
                            ? t('project.status_completed', 'Đã hoàn thành')
                            : project.status === 'on_hold'
                              ? t('project.status_on_hold', 'Tạm dừng')
                              : t('project.status_active', 'Đang thực hiện')}
                        </span>
                      </div>

                      <p className={styles.projectCardDesc}>
                        {project.description || t('project.no_desc', 'Chưa có mô tả cho dự án này')}
                      </p>

                      <div className={styles.projectCardProgress}>
                        <div className={styles.projectCardProgressMeta}>
                          <span>
                            {done}/{total} task
                          </span>
                          <strong>{pct}%</strong>
                        </div>
                        <div className={styles.progressBar}>
                          <div
                            className={styles.progressFill}
                            style={{
                              width: `${pct}%`,
                              background: project.color ?? DEFAULT_PROJECT_COLOR,
                            }}
                          />
                        </div>
                      </div>

                      <div className={styles.projectCardFooter}>
                        {project.due_date ? (
                          <span
                            className={`${styles.cardDueChip} ${
                              isOverdue ? styles.cardDueOverdue : ''
                            }`}
                          >
                            {formatProjectDate(project.due_date)}
                          </span>
                        ) : (
                          <span className={styles.cardNoDue}>
                            {t('project.no_deadline', 'Không giới hạn ngày')}
                          </span>
                        )}

                        <div
                          className={styles.projectCardActions}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            className={styles.cardActionIconBtn}
                            onClick={() => onToggleArchive(project, !project.is_archived)}
                            title={
                              project.is_archived
                                ? t('project.unarchive_btn', 'Khôi phục')
                                : t('project.archive_btn', 'Lưu trữ')
                            }
                          >
                            {project.is_archived ? (
                              <RestoreIcon size={14} />
                            ) : (
                              <ArchiveIcon size={14} />
                            )}
                          </button>
                          <button
                            type="button"
                            className={styles.cardActionIconBtn}
                            onClick={() => onEditProject(project)}
                            title={t('project.edit', 'Sửa')}
                          >
                            <EditIcon size={14} />
                          </button>
                          <button
                            type="button"
                            className={`${styles.cardActionIconBtn} ${styles.cardActionDanger} ${confirmDelete ? 'btn-delete-std-confirm' : ''}`}
                            disabled={isDeletingProject}
                            onClick={() => {
                              if (requestConfirm(project.id)) void onDeleteProject(project);
                            }}
                            title={confirmDelete ? t('task_list.confirm_delete_hint') : t('project.delete', 'Xoá')}
                          >
                            {confirmDelete
                              ? t('project.confirm_delete_btn')
                              : <TrashIcon size={14} />}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <PaginationFooter
                className={styles.directoryPagination}
                mode={pagination.mode}
                currentPage={pagination.currentPage}
                totalPages={pagination.totalPages}
                pageNumbers={pagination.pageNumbers}
                visibleCount={pagination.visibleCount}
                totalItems={pagination.totalItems}
                onGoToPage={pagination.goToPage}
                onLoadMore={pagination.handleLoadMore}
              />
            </>
          )}
        </div>
      </div>
    </>
  );
});
