import MaterialIcon from '../common/MaterialIcon';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Project } from '../../types';
import { DEFAULT_PROJECT_COLOR } from './projectUtils';
import styles from '../../pages/ProjectsPage.module.css';

interface ProjectSwitcherProps {
  selectedProject: Project;
  switcherProjects: Project[];
  switcherQuery: string;
  onSwitcherQueryChange: (value: string) => void;
  onSelectProject: (id: string) => void;
  onCreateProject: () => void;
  mobile?: boolean;
}

export function ProjectSwitcher({
  selectedProject,
  switcherProjects,
  switcherQuery,
  onSwitcherQueryChange,
  onSelectProject,
  onCreateProject,
  mobile = false,
}: ProjectSwitcherProps) {
  const { t } = useTranslation();
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!switcherOpen) return;

    const closeOnOutside = (event: PointerEvent) => {
      if (!switcherRef.current?.contains(event.target as Node)) setSwitcherOpen(false);
    };

    document.addEventListener('pointerdown', closeOnOutside);
    return () => document.removeEventListener('pointerdown', closeOnOutside);
  }, [switcherOpen]);

  const trigger = (
    <button
      type="button"
      className={styles.switcherTrigger}
      onClick={() => setSwitcherOpen((v) => !v)}
      aria-expanded={switcherOpen}
      title={t('project.switch_project', 'Chuyển nhanh dự án')}
    >
      <span
        className={styles.projectColorDot}
        style={{ background: selectedProject.color ?? DEFAULT_PROJECT_COLOR }}
      />
      <span className={styles.topBarName}>{selectedProject.name}</span>
      <MaterialIcon icon="ExpandMore" size={14} style={{ opacity: 0.6 }} />
    </button>
  );

  return (
    <div className={mobile ? styles.mobileProjectSwitcher : styles.switcherWrap} ref={switcherRef}>
      {mobile ? <h1 className={styles.switcherHeading}>{trigger}</h1> : trigger}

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
  );
}
