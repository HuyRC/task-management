import MaterialIcon from '../common/MaterialIcon';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { ProjectWorkload } from '../../api/analytics';
import styles from '../../pages/DashboardPage.module.css';

interface ProjectWorkloadSectionProps {
  isError: boolean;
  projects: ProjectWorkload[];
}

export function ProjectWorkloadSection({ isError, projects }: ProjectWorkloadSectionProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const namedProjects = projects.filter((project) => project.id);

  return (
    <div className={styles.projectsSection}>
      <div className={styles.projectsSectionHeader}>
        <div>
          <h2 className={styles.projectsSectionTitle}>
            {t('project.dashboard_section_title', 'Dự án & Tiến độ')}
          </h2>
          <p className={styles.projectsSectionSubtitle}>
            {t('project.dashboard_section_sub', 'Theo dõi trạng thái và tiến độ hoàn thành các dự án')}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => navigate('/projects')}
        >
          {t('project.manage_all', 'Quản lý tất cả dự án')} <MaterialIcon icon="ArrowForward" size={14} />
        </button>
      </div>

      <div className={styles.projectKpiRow}>
        <div className={styles.projectKpiPill}>
          <span className={styles.projectKpiNum}>{namedProjects.length}</span>
          <span className={styles.projectKpiLabel}>{t('project.total_projects', 'Tổng dự án')}</span>
        </div>
        <div className={styles.projectKpiPill}>
          <span className={`${styles.projectKpiNum} ${styles.kpiActive}`}>
            {namedProjects.filter((p) => !p.is_archived && p.status !== 'completed').length}
          </span>
          <span className={styles.projectKpiLabel}>{t('project.active_projects', 'Đang làm')}</span>
        </div>
        <div className={styles.projectKpiPill}>
          <span className={`${styles.projectKpiNum} ${styles.kpiCompleted}`}>
            {namedProjects.filter((p) => p.status === 'completed').length}
          </span>
          <span className={styles.projectKpiLabel}>{t('project.completed_projects', 'Hoàn thành')}</span>
        </div>
      </div>

      {isError ? null : projects.length === 0 ? (
        <div className={styles.projectEmptyCard}>
          <p>{t('project.no_projects', 'Chưa có dự án nào.')}</p>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => navigate('/projects')}
          >
            {t('project.create_first', '+ Tạo dự án đầu tiên')}
          </button>
        </div>
      ) : (
        <div className={styles.workloadTable}>
          <div className={styles.workloadHead}>
            <span>{t('common.projects')}</span>
            <span>{t('dashboard.col_todo')}</span>
            <span>{t('dashboard.col_doing')}</span>
            <span>{t('dashboard.col_done')}</span>
            <span>{t('dashboard.col_overdue')}</span>
            <span>%</span>
          </div>
          <div className={styles.workloadBody}>
            {projects.map((proj) => {
              const pct = proj.total > 0 ? Math.round((proj.completed / proj.total) * 100) : 0;
              return (
                <button
                  key={proj.id ?? 'unassigned'}
                  type="button"
                  className={styles.workloadRow}
                  onClick={() => { if (proj.id) navigate(`/projects/${proj.id}`); }}
                  disabled={!proj.id}
                >
                  <span className={styles.workloadName}>
                    <span className={styles.projectCardDot} style={{ background: proj.color ?? '#94a3b8' }} />
                    <span>{proj.name ?? t('dashboard.no_project')}</span>
                    {proj.is_archived && <span className={styles.archivedTag}>{t('dashboard.archived')}</span>}
                  </span>
                  <span>{proj.todo}</span>
                  <span>{proj.in_progress}</span>
                  <span>{proj.completed}</span>
                  <span className={proj.overdue > 0 ? styles.overdueNum : undefined}>{proj.overdue}</span>
                  <span>{pct}%</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
