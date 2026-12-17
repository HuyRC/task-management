import MaterialIcon from '../../common/MaterialIcon';
import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useMobileViewport } from '../../../hooks/useMobileViewport';
import QuickAiTaskBar from './QuickAiTaskBar';
import type { Project, Tag } from '../../../types';
import type { ParsedQuickTask } from '../../../api/ai';
import styles from './QuickAiModal.module.css';

interface QuickAiModalProps {
  isOpen: boolean;
  onClose: () => void;
  projects?: Project[];
  tags?: Tag[];
  onEditDetail?: (taskData: ParsedQuickTask) => void;
}

export default function QuickAiModal({
  isOpen,
  onClose,
  projects = [],
  tags = [],
  onEditDetail,
}: QuickAiModalProps) {
  const { t } = useTranslation();
  const modalRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const isMobile = useMobileViewport();

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Let the inner overlay handle Escape before closing Quick AI.
        const hasOpenChild = document.querySelector('[data-picker-dropdown="true"], [data-quickai-detail="true"]');
        if (!hasOpenChild) {
          onClose();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div
      className={styles.modalBackdrop}
      onClick={(e) => {
        if (modalRef.current && !modalRef.current.contains(e.target as Node)) {
          // Portaled overlays sit outside the dialog in the DOM but still belong to it.
          const target = e.target as HTMLElement | null;
          if (target && (target.closest('[data-picker-dropdown="true"]') || target.closest('[data-quickai-detail="true"]') || target.closest('[class*="popover"]'))) {
            return;
          }
          onClose();
        }
      }}
    >
      <div ref={modalRef} className={styles.modalContent} role="dialog" aria-modal="true" aria-labelledby={titleId} data-quickai-modal="true">
        {/* Header */}
        <div className={styles.modalHeader}>
          <div className={styles.modalTitleGroup}>
            <div className={styles.sparkleBadge}>
              <MaterialIcon icon="AutoAwesome" size={18} />
            </div>
            <div>
              <h3 id={titleId} className={styles.modalTitle}>
                {t(isMobile ? 'quick_ai.mobile_title' : 'quick_ai.modal_title')}
              </h3>
              <p className={styles.modalSubtitle}>
                {t('quick_ai.modal_subtitle', { defaultValue: 'Nói (Mic), nhập tự nhiên hoặc dán ảnh (Ctrl+V) để bóc tách việc tự động' })}
              </p>
            </div>
          </div>

          <div className={styles.modalHeaderRight}>
            <span className={styles.escBadge}>ESC</span>
            <button
              type="button"
              className={styles.closeBtn}
              onClick={onClose}
              title={t('common.close', { defaultValue: 'Đóng' })}
              aria-label={t('common.close', { defaultValue: 'Đóng' })}
            >
              <MaterialIcon icon="Close" size={16} />
            </button>
          </div>
        </div>

        {/* Modal Body with QuickAiTaskBar */}
        <div className={styles.modalBody}>
          <QuickAiTaskBar
            projects={projects}
            tags={tags}
            onEditDetail={onEditDetail}
            isModal={true}
            isMobile={isMobile}
            onSuccess={onClose}
            onClose={onClose}
          />
        </div>
      </div>
    </div>,
    document.body
  );
}
