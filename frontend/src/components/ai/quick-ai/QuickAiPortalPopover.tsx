import { memo, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { EditIcon } from './QuickAiIcons';
import styles from './QuickAiTaskBar.module.css';

export const QuickAiPortalPopover = memo(function QuickAiPortalPopover({
  triggerRect,
  onClose,
  children,
  className,
}: {
  triggerRect: DOMRect;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}) {
  const popoverRef = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<React.CSSProperties>({
    position: 'fixed',
    top: -9999,
    left: -9999,
    visibility: 'hidden',
    zIndex: 999999,
  });

  useLayoutEffect(() => {
    if (!popoverRef.current) return;
    const el = popoverRef.current;
    const popoverHeight = el.offsetHeight || 280;
    const popoverWidth = el.offsetWidth || 240;

    const spaceBelow = window.innerHeight - triggerRect.bottom;
    const spaceAbove = triggerRect.top;

    let top: number;
    let maxHeight: number;

    if (spaceBelow >= popoverHeight + 14 || spaceBelow >= spaceAbove) {
      top = triggerRect.bottom + 6;
      maxHeight = Math.max(160, spaceBelow - 16);
    } else {
      top = Math.max(10, triggerRect.top - popoverHeight - 6);
      maxHeight = Math.max(160, spaceAbove - 16);
    }

    let left = triggerRect.left;
    if (left + popoverWidth > window.innerWidth - 14) {
      left = Math.max(12, window.innerWidth - popoverWidth - 14);
    }
    if (left < 12) {
      left = 12;
    }

    setStyle({
      position: 'fixed',
      top: `${top}px`,
      left: `${left}px`,
      maxHeight: `${maxHeight}px`,
      overflowY: 'auto',
      zIndex: 999999,
      visibility: 'visible',
    });
  }, [triggerRect]);

  useEffect(() => {
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (popoverRef.current && popoverRef.current.contains(target)) return;
      if (target.closest('[data-picker-dropdown="true"]')) return;
      if (target.closest(`.${styles.interactiveBadge}`)) return;
      onClose();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', onClose);

    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', onClose);
    };
  }, [onClose]);

  return createPortal(
    <div ref={popoverRef} style={style} className={className} onClick={(e) => e.stopPropagation()}>
      {children}
    </div>,
    document.body
  );
});

export function EditablePreviewTitle({
  title,
  isEditing,
  draft,
  setDraft,
  onStartEdit,
  onCommit,
  onStopEdit,
  editButtonTitle,
}: {
  title: string;
  isEditing: boolean;
  draft: string;
  setDraft: (v: string) => void;
  onStartEdit: () => void;
  onCommit: (trimmed: string) => void;
  onStopEdit: () => void;
  editButtonTitle: string;
}) {
  if (isEditing) {
    return (
      <input
        type="text"
        className={styles.titleInput}
        value={draft}
        autoFocus
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (draft.trim()) onCommit(draft.trim());
          onStopEdit();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            if (draft.trim()) onCommit(draft.trim());
            onStopEdit();
          } else if (e.key === 'Escape') {
            onStopEdit();
          }
        }}
      />
    );
  }

  return (
    <>
      <h4
        className={styles.previewTitle}
        title={title}
        onClick={() => {
          setDraft(title);
          onStartEdit();
        }}
        style={{ cursor: 'pointer' }}
      >
        {title}
      </h4>
      <button
        type="button"
        className={styles.editTitleBtn}
        onClick={() => {
          setDraft(title);
          onStartEdit();
        }}
        title={editButtonTitle}
      >
        <EditIcon size={12} />
      </button>
    </>
  );
}
