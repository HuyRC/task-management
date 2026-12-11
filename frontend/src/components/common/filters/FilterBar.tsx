import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { TaskStatus, TaskPriority, Tag } from '../../../types';
import type { DueFilter, SortOption } from '../../../hooks/useTaskFilters';
import styles from './FilterBar.module.css';

interface FilterBarProps {
  selectedStatus: TaskStatus[];
  onToggleStatus: (s: TaskStatus) => void;

  selectedPriority: TaskPriority[];
  onTogglePriority: (p: TaskPriority) => void;

  selectedDue: DueFilter | null;
  onSetDue: (d: DueFilter | null) => void;

  selectedSort: SortOption;
  onSetSort: (sort: SortOption) => void;

  availableTags: Tag[];
  selectedTagIds: string[];
  onToggleTag: (tagId: string) => void;

  activeFilterCount: number;
  onClearAll: () => void;
  compactPopover?: boolean;
  mobile?: boolean;
}

function CompactFilterGroup({
  label,
  count,
  mobile,
  initiallyOpen = false,
  children,
}: {
  label: string;
  count: number;
  mobile: boolean;
  initiallyOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(initiallyOpen);

  if (!mobile) {
    return (
      <div className={styles.compactSection}>
        <span className={styles.compactLabel}>{label}</span>
        {children}
      </div>
    );
  }

  return (
    <details className={styles.mobileGroup} open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className={styles.customSelectBtn}>
        <span className={styles.mobileGroupLabel}>
          {label}
          {count > 0 && <span className={styles.badgeCount}>{count}</span>}
        </span>
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={styles.customSelectChevron}>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </summary>
      <div className={styles.mobileGroupContent}>{children}</div>
    </details>
  );
}

export default function FilterBar({
  selectedStatus,
  onToggleStatus,
  selectedPriority,
  onTogglePriority,
  selectedDue,
  onSetDue,
  selectedSort,
  onSetSort,
  availableTags,
  selectedTagIds,
  onToggleTag,
  activeFilterCount,
  onClearAll,
  compactPopover = false,
  mobile = false,
}: FilterBarProps) {
  const { t, i18n } = useTranslation();
  const isVi = !i18n.language?.startsWith('en');
  const [openDropdown, setOpenDropdown] = useState<'status' | 'priority' | 'due' | 'sort' | 'tag' | null>(null);
  const [compactOpen, setCompactOpen] = useState(false);
  const [compactSortRect, setCompactSortRect] = useState<DOMRect | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const compactSortBtnRef = useRef<HTMLButtonElement>(null);
  const compactSortMenuRef = useRef<HTMLDivElement>(null);

  const STATUS_LABEL: Record<TaskStatus, string> = {
    todo: t('status.with_emoji.todo'),
    in_progress: t('status.with_emoji.in_progress'),
    completed: t('status.with_emoji.completed'),
    overdue: t('status.with_emoji.overdue'),
  };

  const PRIORITY_LABEL: Record<TaskPriority, string> = {
    high: t('priority.with_emoji.high'),
    medium: t('priority.with_emoji.medium'),
    low: t('priority.with_emoji.low'),
  };

  const DUE_OPTIONS: { value: DueFilter; label: string }[] = [
    { value: 'overdue', label: t('due.overdue') },
    { value: 'today', label: t('due.today') },
    { value: 'this_week', label: t('due.this_week') },
    { value: 'no_date', label: t('due.no_date') },
  ];

  const SORT_OPTIONS: { value: SortOption; label: string }[] = [
    { value: 'dueDate_asc', label: t('sort.due_asc') },
    { value: 'createdAt_desc', label: t('sort.created_desc') },
    { value: 'priority_desc', label: t('sort.priority_desc') },
    { value: 'createdAt_asc', label: t('sort.created_asc') },
    { value: 'dueDate_desc', label: t('sort.due_desc') },
    { value: 'priority_asc', label: t('sort.priority_asc') },
  ];

  // Close dropdown on click outside
  useEffect(() => {
    function handleClickOutside(event: PointerEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-sort-portal="true"]')) return;
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpenDropdown(null);
        setCompactOpen(false);
        setCompactSortRect(null);
      } else if (!compactSortBtnRef.current?.contains(event.target as Node)) {
        setCompactSortRect(null);
      }
    }
    const handleResize = () => setCompactSortRect(null);
    document.addEventListener('pointerdown', handleClickOutside);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('pointerdown', handleClickOutside);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  useEffect(() => {
    if (!mobile || !compactSortRect) return;

    const closeOnScroll = (event: Event) => {
      if (event.target instanceof Element && event.target.closest('[data-sort-portal="true"]')) return;
      setCompactSortRect(null);
    };
    window.addEventListener('scroll', closeOnScroll, true);
    return () => window.removeEventListener('scroll', closeOnScroll, true);
  }, [mobile, compactSortRect]);

  useEffect(() => {
    if (compactSortRect) {
      const selectedOption = compactSortMenuRef.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
      selectedOption?.focus({ preventScroll: true });
    }
  }, [compactSortRect]);

  const toggleDropdown = (name: 'status' | 'priority' | 'due' | 'sort' | 'tag') => {
    setOpenDropdown((prev) => (prev === name ? null : name));
  };

  if (compactPopover || mobile) {
    const compactCount =
      selectedPriority.length + (selectedDue ? 1 : 0) + selectedTagIds.length;
    const visibleCount = mobile
      ? activeFilterCount - (compactPopover ? selectedStatus.length : 0)
      : compactCount;
    const sortMenuMaxHeight = 230;
    const sortSpaceBelow = compactSortRect ? window.innerHeight - compactSortRect.bottom - 18 : 0;
    const sortSpaceAbove = compactSortRect ? compactSortRect.top - 18 : 0;
    const sortOpensAbove = sortSpaceBelow < sortMenuMaxHeight && sortSpaceAbove > sortSpaceBelow;

    return (
      <div className={mobile ? styles.mobileWrapper : styles.compactWrapper} ref={containerRef}>
        <button
          type="button"
          className={`${styles.triggerBtn} ${visibleCount > 0 ? styles.active : ''}`}
          onClick={() => {
            setCompactOpen((v) => !v);
            setCompactSortRect(null);
          }}
          title={isVi ? 'Bộ lọc & sắp xếp' : 'Filters & sort'}
          aria-expanded={compactOpen}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
          </svg>
          <span>{isVi ? 'Bộ lọc' : 'Filters'}</span>
          {visibleCount > 0 && <span className={styles.badgeCount}>{visibleCount}</span>}
        </button>

        {compactOpen && (
          <div className={mobile ? styles.mobilePanel : styles.compactPopover}>
            {mobile && !compactPopover && (
              <CompactFilterGroup label={t('status.status_label')} count={selectedStatus.length} mobile initiallyOpen>
                <div className={styles.compactChips}>
                  {(['todo', 'in_progress', 'completed', 'overdue'] as TaskStatus[]).map((status) => {
                    const active = selectedStatus.includes(status);
                    return (
                      <button
                        key={status}
                        type="button"
                        className={`${styles.compactChip} ${active ? styles.compactChipActive : ''}`}
                        aria-pressed={active}
                        onClick={() => onToggleStatus(status)}
                      >
                        {STATUS_LABEL[status]}
                      </button>
                    );
                  })}
                </div>
              </CompactFilterGroup>
            )}
            <CompactFilterGroup label={t('filter.priority', 'Độ ưu tiên')} count={selectedPriority.length} mobile={mobile}>
              <div className={styles.compactChips}>
                {(['high', 'medium', 'low'] as TaskPriority[]).map((p) => {
                  const active = selectedPriority.includes(p);
                  return (
                    <button
                      key={p}
                      type="button"
                      className={`${styles.compactChip} ${active ? styles.compactChipActive : ''}`}
                      aria-pressed={active}
                      onClick={() => onTogglePriority(p)}
                    >
                      {PRIORITY_LABEL[p]}
                    </button>
                  );
                })}
              </div>
            </CompactFilterGroup>

            <CompactFilterGroup label={t('filter.due_date', 'Hạn chót')} count={selectedDue ? 1 : 0} mobile={mobile}>
              <div className={styles.compactChips}>
                {DUE_OPTIONS.map((opt) => {
                  const active = selectedDue === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      className={`${styles.compactChip} ${active ? styles.compactChipActive : ''}`}
                      aria-pressed={active}
                      onClick={() => onSetDue(active ? null : opt.value)}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </CompactFilterGroup>

            {availableTags.length > 0 && (
              <CompactFilterGroup label={t('filter.tag', 'Nhãn')} count={selectedTagIds.length} mobile={mobile}>
                <div className={styles.compactChips}>
                  {availableTags.map((tag) => {
                    const active = selectedTagIds.includes(tag.id);
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        className={`${styles.compactChip} ${active ? styles.compactChipActive : ''}`}
                        aria-pressed={active}
                        onClick={() => onToggleTag(tag.id)}
                      >
                        {tag.name}
                      </button>
                    );
                  })}
                </div>
              </CompactFilterGroup>
            )}

            <div className={styles.compactSection}>
              <span className={styles.compactLabel}>{t('filter.sort', 'Sắp xếp')}</span>
              <div className={styles.customSelectWrap}>
                <button
                  ref={compactSortBtnRef}
                  type="button"
                  className={`${styles.customSelectBtn} ${compactSortRect ? styles.customSelectBtnOpen : ''}`}
                  aria-expanded={Boolean(compactSortRect)}
                  aria-label={`${t('sort.sort_label')}: ${SORT_OPTIONS.find((option) => option.value === selectedSort)?.label ?? selectedSort}`}
                  onClick={() => {
                    if (compactSortRect) {
                      setCompactSortRect(null);
                    } else if (compactSortBtnRef.current) {
                      setCompactSortRect(compactSortBtnRef.current.getBoundingClientRect());
                    }
                  }}
                >
                  <span className={styles.customSelectValue}>
                    {SORT_OPTIONS.find((o) => o.value === selectedSort)?.label ?? selectedSort}
                  </span>
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className={`${styles.customSelectChevron} ${compactSortRect ? styles.customSelectChevronOpen : ''}`}
                  >
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </button>

                {compactSortRect &&
                  createPortal(
                    <div
                      ref={compactSortMenuRef}
                      data-sort-portal="true"
                      className={styles.customSelectMenu}
                      style={{
                        position: 'fixed',
                        top: sortOpensAbove ? undefined : compactSortRect.bottom + 6,
                        bottom: sortOpensAbove ? window.innerHeight - compactSortRect.top + 6 : undefined,
                        maxHeight: Math.min(sortMenuMaxHeight, sortOpensAbove ? sortSpaceAbove : sortSpaceBelow),
                        left: Math.min(compactSortRect.left, Math.max(12, window.innerWidth - compactSortRect.width - 12)),
                        width: compactSortRect.width,
                        zIndex: 1000010,
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') {
                          setCompactSortRect(null);
                          compactSortBtnRef.current?.focus();
                        }
                      }}
                    >
                      {SORT_OPTIONS.map((opt) => {
                        const isSelected = selectedSort === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            className={`${styles.customSelectOption} ${isSelected ? styles.customSelectOptionActive : ''}`}
                            aria-pressed={isSelected}
                            onClick={() => {
                              onSetSort(opt.value);
                              setCompactSortRect(null);
                              compactSortBtnRef.current?.focus();
                            }}
                          >
                            <span>{opt.label}</span>
                            {isSelected && (
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="20 6 9 17 4 12" />
                              </svg>
                            )}
                          </button>
                        );
                      })}
                    </div>,
                    document.body
                  )}
              </div>
            </div>

            {visibleCount > 0 && (
              <button
                type="button"
                className={styles.compactClearBtn}
                onClick={() => {
                  onClearAll();
                  setCompactOpen(false);
                  setCompactSortRect(null);
                }}
              >
                {t('filter.clear_all', 'Xoá bộ lọc')}
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  const currentSortLabel = SORT_OPTIONS.find((s) => s.value === selectedSort)?.label ?? t('sort.sort_label');

  return (
    <div className={styles.filterBar} ref={containerRef} role="group" aria-label={t('sort.sort_label')}>
      {/* Status Dropdown */}
      <div className={styles.dropdownWrapper}>
        <button
          type="button"
          className={`${styles.triggerBtn} ${selectedStatus.length > 0 ? styles.active : ''} ${openDropdown === 'status' ? styles.open : ''}`}
          onClick={() => toggleDropdown('status')}
        >
          <span>📌 {t('status.status_label')}</span>
          {selectedStatus.length > 0 && <span className={styles.badgeCount}>{selectedStatus.length}</span>}
          <span className={styles.chevron}>▼</span>
        </button>

        {openDropdown === 'status' && (
          <div className={styles.menu}>
            {(['todo', 'in_progress', 'completed', 'overdue'] as TaskStatus[]).map((s) => {
              const selected = selectedStatus.includes(s);
              return (
                <button
                  key={s}
                  type="button"
                  className={`${styles.menuItem} ${selected ? styles.selected : ''}`}
                  onClick={() => onToggleStatus(s)}
                >
                  <span>{STATUS_LABEL[s]}</span>
                  {selected && <span className={styles.checkIcon}>✓</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Priority Dropdown */}
      <div className={styles.dropdownWrapper}>
        <button
          type="button"
          className={`${styles.triggerBtn} ${selectedPriority.length > 0 ? styles.active : ''} ${openDropdown === 'priority' ? styles.open : ''}`}
          onClick={() => toggleDropdown('priority')}
        >
          <span>⚡ {t('priority.priority_label')}</span>
          {selectedPriority.length > 0 && <span className={styles.badgeCount}>{selectedPriority.length}</span>}
          <span className={styles.chevron}>▼</span>
        </button>

        {openDropdown === 'priority' && (
          <div className={styles.menu}>
            {(['high', 'medium', 'low'] as TaskPriority[]).map((p) => {
              const selected = selectedPriority.includes(p);
              return (
                <button
                  key={p}
                  type="button"
                  className={`${styles.menuItem} ${selected ? styles.selected : ''}`}
                  onClick={() => onTogglePriority(p)}
                >
                  <span>{PRIORITY_LABEL[p]}</span>
                  {selected && <span className={styles.checkIcon}>✓</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Due Date Dropdown */}
      <div className={styles.dropdownWrapper}>
        <button
          type="button"
          className={`${styles.triggerBtn} ${selectedDue ? styles.active : ''} ${openDropdown === 'due' ? styles.open : ''}`}
          onClick={() => toggleDropdown('due')}
        >
          <span>
            {selectedDue
              ? DUE_OPTIONS.find((d) => d.value === selectedDue)?.label ?? `📅 ${t('due.due_label')}`
              : `📅 ${t('due.due_label')}`}
          </span>
          <span className={styles.chevron}>▼</span>
        </button>

        {openDropdown === 'due' && (
          <div className={styles.menu}>
            {DUE_OPTIONS.map(({ value, label }) => {
              const selected = selectedDue === value;
              return (
                <button
                  key={value}
                  type="button"
                  className={`${styles.menuItem} ${selected ? styles.selected : ''}`}
                  onClick={() => {
                    onSetDue(selected ? null : value);
                    setOpenDropdown(null);
                  }}
                >
                  <span>{label}</span>
                  {selected && <span className={styles.checkIcon}>✓</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Sort Dropdown */}
      <div className={styles.dropdownWrapper}>
        <button
          type="button"
          className={`${styles.triggerBtn} ${selectedSort !== 'createdAt_desc' ? styles.active : ''} ${openDropdown === 'sort' ? styles.open : ''}`}
          onClick={() => toggleDropdown('sort')}
          title={t('sort.sort_label')}
        >
          <span>⇅ {t('sort.sort_label')}: {currentSortLabel}</span>
          <span className={styles.chevron}>▼</span>
        </button>

        {openDropdown === 'sort' && (
          <div className={styles.menu}>
            {SORT_OPTIONS.map(({ value, label }) => {
              const selected = selectedSort === value;
              return (
                <button
                  key={value}
                  type="button"
                  className={`${styles.menuItem} ${selected ? styles.selected : ''}`}
                  onClick={() => {
                    onSetSort(value);
                    setOpenDropdown(null);
                  }}
                >
                  <span>{label}</span>
                  {selected && <span className={styles.checkIcon}>✓</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Tags Dropdown (If tags exist) */}
      {availableTags.length > 0 && (
        <div className={styles.dropdownWrapper}>
          <button
            type="button"
            className={`${styles.triggerBtn} ${selectedTagIds.length > 0 ? styles.active : ''} ${openDropdown === 'tag' ? styles.open : ''}`}
            onClick={() => toggleDropdown('tag')}
          >
            <span>🏷️ {t('tag.tag_label')}</span>
            {selectedTagIds.length > 0 && <span className={styles.badgeCount}>{selectedTagIds.length}</span>}
            <span className={styles.chevron}>▼</span>
          </button>

          {openDropdown === 'tag' && (
            <div className={styles.menu}>
              {availableTags.map((tag) => {
                const selected = selectedTagIds.includes(tag.id);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    className={`${styles.menuItem} ${selected ? styles.selected : ''}`}
                    onClick={() => onToggleTag(tag.id)}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      {tag.color && (
                        <span className={styles.tagDot} style={{ background: tag.color }} />
                      )}
                      {tag.name}
                    </span>
                    {selected && <span className={styles.checkIcon}>✓</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Clear All Filters */}
      {activeFilterCount > 0 && (
        <button type="button" className={styles.clearBtn} onClick={onClearAll}>
          {t('tag.clear_filters', { count: activeFilterCount })}
        </button>
      )}
    </div>
  );
}
