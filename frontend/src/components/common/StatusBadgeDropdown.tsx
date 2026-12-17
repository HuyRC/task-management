import MaterialIcon from './MaterialIcon';
import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { TaskStatus } from '../../types';
import styles from './StatusBadgeDropdown.module.css';

export interface StatusBadgeDropdownProps {
  status: TaskStatus;
  onChangeStatus: (newStatus: TaskStatus) => void;
  size?: 'sm' | 'md';
  variant?: 'badge' | 'progress' | 'checkbox';
  disabled?: boolean;
  className?: string;
  title?: string;
  onDelete?: () => void;
}

const STATUS_CONFIG: Record<TaskStatus, { color: string; defaultLabel: string }> = {
  todo: { color: 'var(--color-todo, #64748b)', defaultLabel: 'Cần làm' },
  in_progress: { color: 'var(--color-in-progress, #d97706)', defaultLabel: 'Đang thực hiện' },
  completed: { color: 'var(--color-completed, #059669)', defaultLabel: 'Đã hoàn thành' },
  overdue: { color: 'var(--color-overdue, #dc2626)', defaultLabel: 'Quá hạn' },
};

const STATUS_KEYS: TaskStatus[] = ['todo', 'in_progress', 'completed', 'overdue'];

const STATUS_ICONS = {
  todo: 'RadioButtonUnchecked',
  in_progress: 'Timelapse',
  completed: 'CheckCircle',
  overdue: 'ErrorOutlined',
} as const;

export function ProgressCircleIcon({
  status,
  size = 18,
  className = '',
}: {
  status: TaskStatus;
  size?: number;
  className?: string;
}) {
  const displayStatus = Object.hasOwn(STATUS_ICONS, status) ? status : 'todo';

  return (
    <MaterialIcon
      icon={STATUS_ICONS[displayStatus]}
      size={size}
      className={className}
      style={{ color: STATUS_CONFIG[displayStatus].color, flexShrink: 0 }}
    />
  );
}

export default function StatusBadgeDropdown({
  status,
  onChangeStatus,
  size = 'md',
  variant = 'badge',
  disabled = false,
  className = '',
  title,
  onDelete,
}: StatusBadgeDropdownProps) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const confirmTimeoutRef = useRef<number | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (disabled) return;

    if (!isOpen && buttonRef.current) {
      setConfirmDelete(false);
      const rect = buttonRef.current.getBoundingClientRect();
      const menuWidth = 170;
      let left = rect.left;
      if (left + menuWidth > window.innerWidth - 10) {
        left = window.innerWidth - menuWidth - 10;
      }
      if (left < 10) left = 10;

      // Check vertical space: place above if near bottom
      const menuHeight = 150;
      let top = rect.bottom + 4;
      if (top + menuHeight > window.innerHeight - 10 && rect.top > menuHeight + 10) {
        top = rect.top - menuHeight - 4;
      }

      setCoords({ top, left });
      setConfirmDelete(false);
    }
    setIsOpen((prev) => !prev);
  };

  useEffect(() => {
    if (!isOpen) {
      if (confirmTimeoutRef.current) {
        clearTimeout(confirmTimeoutRef.current);
        confirmTimeoutRef.current = null;
      }
      return;
    }

    const handleClickOutside = (e: MouseEvent) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target as Node) &&
        buttonRef.current &&
        !buttonRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleScroll = () => setIsOpen(false);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleScroll);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleScroll);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleSelect = (e: React.MouseEvent, newStatus: TaskStatus) => {
    e.stopPropagation();
    e.preventDefault();
    if (newStatus !== status) {
      onChangeStatus(newStatus);
    }
    setIsOpen(false);
  };

  const badgeClass = size === 'sm' ? styles.sizeSm : styles.sizeMd;

  const tooltipTitle = title ?? t('status.change_status_hint', { defaultValue: 'Bấm để đổi trạng thái nhanh' });

  return (
    <>
      {variant === 'checkbox' || variant === 'progress' ? (
        <button
          ref={buttonRef}
          type="button"
          className={`
            ${styles.progressButton}
            ${size === 'sm' ? styles.progressButtonSm : styles.progressButtonMd}
            ${className}
          `}
          onClick={handleToggle}
          title={tooltipTitle}
          disabled={disabled}
          aria-label={t(`status.${status}`, { defaultValue: status })}
        >
          <ProgressCircleIcon status={status} size={size === 'sm' ? 14 : 20} />
        </button>
      ) : (
        <button
          ref={buttonRef}
          type="button"
          className={`badge badge-${status} ${styles.badgeButton} ${badgeClass} ${className}`}
          onClick={handleToggle}
          title={tooltipTitle}
          disabled={disabled}
        >
          <ProgressCircleIcon status={status} size={14} />
          <span>{t(`status.${status}`, { defaultValue: STATUS_CONFIG[status]?.defaultLabel ?? status })}</span>
          <MaterialIcon icon="ArrowDropDown" size={14} className={`${styles.caret} ${isOpen ? styles.caretOpen : ''}`} />
        </button>
      )}

      {isOpen &&
        createPortal(
          <div
            ref={menuRef}
            className={styles.statusMenu}
            style={{ top: coords.top, left: coords.left }}
            onClick={(e) => e.stopPropagation()}
          >
            {STATUS_KEYS.map((s) => {
              const cfg = STATUS_CONFIG[s];
              const isActive = s === status;
              return (
                <button
                  key={s}
                  type="button"
                  className={`${styles.statusOption} ${isActive ? styles.statusOptionActive : ''}`}
                  onClick={(e) => handleSelect(e, s)}
                >
                  <ProgressCircleIcon status={s} size={16} />
                  <span className={styles.optionLabel}>
                    {t(`status.${s}`, { defaultValue: cfg.defaultLabel })}
                  </span>
                  {isActive && (
                    <MaterialIcon icon="Check" size={14} className={styles.checkIcon} />
                  )}
                </button>
              );
            })}

            {onDelete && (
              <>
                <div className={styles.menuDivider} />
                <button
                  type="button"
                  className={`${styles.statusOption} ${confirmDelete ? styles.deleteOptionConfirm : styles.deleteOption}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    if (!confirmDelete) {
                      setConfirmDelete(true);
                      if (confirmTimeoutRef.current) clearTimeout(confirmTimeoutRef.current);
                      confirmTimeoutRef.current = window.setTimeout(() => {
                        setConfirmDelete(false);
                      }, 3500);
                      return;
                    }
                    if (confirmTimeoutRef.current) clearTimeout(confirmTimeoutRef.current);
                    setIsOpen(false);
                    setConfirmDelete(false);
                    onDelete();
                  }}
                  title={confirmDelete ? 'Bấm lần nữa để xác nhận xóa' : 'Xóa công việc'}
                >
                  {confirmDelete ? (
                    <>
                      <MaterialIcon icon="Check" size={15} style={{ flexShrink: 0 }} />
                      <span className={styles.optionLabel} style={{ color: '#dc2626', fontWeight: 600 }}>
                        {t('common.confirm_delete', { defaultValue: 'Xác nhận xoá?' })}
                      </span>
                    </>
                  ) : (
                    <>
                      <MaterialIcon icon="DeleteOutlined" size={15} style={{ flexShrink: 0 }} />
                      <span className={styles.optionLabel} style={{ color: '#dc2626', fontWeight: 600 }}>
                        {t('common.delete', { defaultValue: 'Xóa công việc' })}
                      </span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
