import { useId, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useMobileViewport } from '../../hooks/useMobileViewport';
import styles from './MobilePageNavigation.module.css';

export default function MobilePageNavigation({ children, sidebarClassName, mobileHeader }: {
  children: ReactNode;
  sidebarClassName: string;
  mobileHeader?: ReactNode;
}) {
  const { t } = useTranslation();
  const isMobile = useMobileViewport();
  const id = useId();
  const drawerRef = useRef<HTMLDialogElement>(null);
  const sidebar = <aside className={sidebarClassName}>{children}</aside>;

  if (!isMobile) return sidebar;

  return (
    <>
      <div className={styles.bar}>
        <button
          type="button"
          className={styles.button}
          aria-label={t('task_list.open_navigation')}
          aria-haspopup="dialog"
          aria-controls={id}
          onClick={() => drawerRef.current?.showModal()}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
        {mobileHeader ?? <span>Task Manager</span>}
      </div>
      <dialog
        ref={drawerRef}
        id={id}
        className={styles.drawer}
        aria-label={t('task_list.navigation')}
        onClick={(event) => {
          const { target, currentTarget } = event;
          if (target === currentTarget || (target instanceof Element && target.closest('nav :is(button, a), [role="tab"]'))) {
            currentTarget.close();
          }
        }}
      >
        <div className={styles.drawerContent}>
          <button
            type="button"
            className={`${styles.button} ${styles.close}`}
            aria-label={t('task_list.close_navigation')}
            onClick={() => drawerRef.current?.close()}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
          {sidebar}
        </div>
      </dialog>
    </>
  );
}
