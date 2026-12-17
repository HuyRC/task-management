import MaterialIcon from '../../common/MaterialIcon';
import { memo } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { ParsedQuickTask } from '../../../api/ai';
import { useMobileViewport } from '../../../hooks/useMobileViewport';
import TaskForm from '../../tasks/TaskForm';
import styles from './QuickAiModal.module.css';

interface QuickAiDetailModalProps {
  taskDraft: ParsedQuickTask;
  onClose: () => void;
  onSaveDraft: (updatedDraft: ParsedQuickTask) => void;
}

export const QuickAiDetailModal = memo(function QuickAiDetailModal({
  taskDraft,
  onClose,
  onSaveDraft,
}: QuickAiDetailModalProps) {
  const { t } = useTranslation();
  const isMobile = useMobileViewport();

  return createPortal(
    <div
      data-quickai-detail="true"
      className={styles.detailBackdrop}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.24)',
        backdropFilter: 'blur(2px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10050,
      }}
      onClick={(e) => {
        const target = e.target as HTMLElement | null;
        if (target?.closest('[data-picker-dropdown="true"]')) return;
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('common.edit_task')}
        className={styles.detailContent}
        style={{
          width: '100%',
          maxWidth: '760px',
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--color-surface)',
          border: '1.5px solid var(--color-border)',
          borderRadius: 'var(--radius-xl)',
          boxShadow: 'var(--shadow-lg)',
          overflow: 'hidden',
        }}
      >
        <div
          className={styles.detailHeader}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid var(--color-border)',
          }}
        >
          <h2 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--color-text)', margin: 0 }}>
            {t('common.edit_task')}
          </h2>
          <button
            type="button"
            className={styles.detailClose}
            onClick={onClose}
            style={{
              borderRadius: 8,
              border: '1px solid var(--color-border)',
              background: 'var(--color-surface-2)',
              color: 'var(--color-text-muted)',
              cursor: 'pointer',
            }}
            aria-label={t('common.close')}
          >
            <MaterialIcon icon="Close" size={16} />
          </button>
        </div>
        <div className={styles.detailBody}>
          <TaskForm
            mobile={isMobile}
            initialData={taskDraft}
            onSuccess={onClose}
            onCancel={onClose}
            onDraftSave={onSaveDraft}
          />
        </div>
      </div>
    </div>,
    document.body
  );
});
