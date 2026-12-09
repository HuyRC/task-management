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

/**
 * Modern Progress Circle Icon (Linear / Jira style)
 * - todo: Dotted ring (○)
 * - in_progress: Half-filled pie/donut (◐)
 * - completed: Full green circle with checkmark (✔)
 * - overdue: Red circle with exclamation alert (!)
 */
export function ProgressCircleIcon({
  status,
  size = 18,
  className = '',
}: {
  status: TaskStatus;
  size?: number;
  className?: string;
}) {
  if (status === 'completed') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 20 20"
        fill="none"
        className={className}
        style={{ flexShrink: 0 }}
      >
        <circle cx="10" cy="10" r="9" fill="var(--color-completed, #10b981)" />
        <path
          d="M6 10.2L8.6 12.8L14 7.4"
          stroke="#ffffff"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (status === 'in_progress') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 20 20"
        fill="none"
        className={className}
        style={{ flexShrink: 0 }}
      >
        <circle cx="10" cy="10" r="8" stroke="var(--color-in-progress, #d97706)" strokeWidth="2" />
        <path d="M 10 2 A 8 8 0 0 1 10 18 Z" fill="var(--color-in-progress, #d97706)" />
      </svg>
    );
  }

  if (status === 'overdue') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 20 20"
        fill="none"
        className={className}
        style={{ flexShrink: 0 }}
      >
        <circle
          cx="10"
          cy="10"
          r="8"
          stroke="var(--color-overdue, #dc2626)"
          strokeWidth="2"
          fill="rgba(239, 68, 68, 0.15)"
        />
        <path d="M10 6V10.5" stroke="var(--color-overdue, #dc2626)" strokeWidth="2" strokeLinecap="round" />
        <circle cx="10" cy="13.5" r="1.1" fill="var(--color-overdue, #dc2626)" />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      className={className}
      style={{ flexShrink: 0 }}
    >
      <circle
        cx="10"
        cy="10"
        r="8"
        stroke="var(--color-todo, #94a3b8)"
        strokeWidth="2"
        strokeDasharray="3.3 2.2"
      />
    </svg>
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
          <span>{t(`status.with_emoji.${status}`, { defaultValue: STATUS_CONFIG[status]?.defaultLabel ?? status })}</span>
          <span className={`${styles.caret} ${isOpen ? styles.caretOpen : ''}`}>▾</span>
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
                    <svg
                      className={styles.checkIcon}
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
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
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="#dc2626"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        style={{ flexShrink: 0 }}
                      >
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                      <span className={styles.optionLabel} style={{ color: '#dc2626', fontWeight: 600 }}>
                        {t('common.confirm_delete', { defaultValue: 'Xác nhận xoá?' })}
                      </span>
                    </>
                  ) : (
                    <>
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        style={{ flexShrink: 0 }}
                      >
                        <polyline points="3 6 5 6 21 6" />
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                      </svg>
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
