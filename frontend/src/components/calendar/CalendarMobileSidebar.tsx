import MaterialIcon from '../common/MaterialIcon';
import type { ReactNode, RefCallback } from 'react';
import { useTranslation } from 'react-i18next';
import styles from './CalendarView.module.css';

interface CalendarMobileSidebarProps {
  id: string;
  dialogRef: RefCallback<HTMLDialogElement>;
  isClosing: boolean;
  isDayMode: boolean;
  showingDayDetails: boolean;
  showModeSwitch: boolean;
  onClose: () => void;
  onFinishClosing: () => void;
  onSwitchMode: () => void;
  children: ReactNode;
}

export function CalendarMobileSidebar({
  id,
  dialogRef,
  isClosing,
  isDayMode,
  showingDayDetails,
  showModeSwitch,
  onClose,
  onFinishClosing,
  onSwitchMode,
  children,
}: CalendarMobileSidebarProps) {
  const { t } = useTranslation();

  return (
    <dialog
      ref={dialogRef}
      id={id}
      className={`${styles.mobileSidebar} ${isClosing ? styles.mobileSidebarClosing : ''}`}
      aria-labelledby={`${id}-title`}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className={styles.mobileSidebarPanel}
        onAnimationEnd={(event) => {
          if (event.target === event.currentTarget && isClosing) onFinishClosing();
        }}
      >
        <header className={styles.mobileSidebarHeader}>
          <h2 id={`${id}-title`}>
            {t(showingDayDetails ? 'calendar.day_details' : 'calendar.filters')}
          </h2>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onClose}
            aria-label={t('form.close_dialog')}
          >
            <MaterialIcon icon="Close" size={18} />
          </button>
        </header>
        {showModeSwitch && (
          <button
            type="button"
            className={`btn btn-secondary ${styles.switchSidebarMode}`}
            onClick={onSwitchMode}
          >
            {t(isDayMode ? 'calendar.filters' : 'calendar.day_details')}
          </button>
        )}
        {children}
      </div>
    </dialog>
  );
}
