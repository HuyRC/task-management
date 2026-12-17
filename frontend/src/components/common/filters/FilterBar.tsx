import MaterialIcon, { type MaterialIconName } from '../MaterialIcon';
import { PriorityIcon } from '../Icons';
import { ProgressCircleIcon } from '../StatusBadgeDropdown';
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

function FilterMenuItem({ selected, onClick, children }: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={`${styles.menuItem} ${selected ? styles.selected : ''}`}
      onClick={onClick}
    >
      {children}
      {selected && <MaterialIcon icon="Check" size={14} className={styles.checkIcon} />}
    </button>
  );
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
        <MaterialIcon icon="ExpandMore" size={14} className={styles.customSelectChevron} />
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
    todo: t('status.todo'),
    in_progress: t('status.in_progress'),
    completed: t('status.completed'),
    overdue: t('status.overdue'),
  };

  const PRIORITY_LABEL: Record<TaskPriority, string> = {
    high: t('priority.high'),
    medium: t('priority.medium'),
    low: t('priority.low'),
  };

  const DUE_OPTIONS: { value: DueFilter; label: string; icon: MaterialIconName }[] = [
    { value: 'overdue', label: t('due.overdue'), icon: 'ErrorOutlined' },
    { value: 'today', label: t('due.today'), icon: 'TodayOutlined' },
    { value: 'this_week', label: t('due.this_week'), icon: 'CalendarViewWeekOutlined' },
    { value: 'no_date', label: t('due.no_date'), icon: 'EventBusyOutlined' },
  ];

  const SORT_OPTIONS: { value: SortOption; label: string; icon: MaterialIconName }[] = [
    { value: 'dueDate_asc', label: t('sort.due_asc'), icon: 'CalendarMonthOutlined' },
    { value: 'createdAt_desc', label: t('sort.created_desc'), icon: 'AccessTime' },
    { value: 'priority_desc', label: t('sort.priority_desc'), icon: 'Bolt' },
    { value: 'createdAt_asc', label: t('sort.created_asc'), icon: 'AccessTime' },
    { value: 'dueDate_desc', label: t('sort.due_desc'), icon: 'CalendarMonthOutlined' },
    { value: 'priority_asc', label: t('sort.priority_asc'), icon: 'Bolt' },
  ];
  const selectedSortLabel = SORT_OPTIONS.find(({ value }) => value === selectedSort)?.label;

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
          <MaterialIcon icon="FilterAltOutlined" size={14} />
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
                        <ProgressCircleIcon status={status} size={14} /> {STATUS_LABEL[status]}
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
                      <PriorityIcon priority={p} /> {PRIORITY_LABEL[p]}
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
                      <MaterialIcon icon={opt.icon} size={14} /> {opt.label}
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
                  aria-label={`${t('sort.sort_label')}: ${selectedSortLabel ?? selectedSort}`}
                  onClick={() => {
                    if (compactSortRect) {
                      setCompactSortRect(null);
                    } else if (compactSortBtnRef.current) {
                      setCompactSortRect(compactSortBtnRef.current.getBoundingClientRect());
                    }
                  }}
                >
                  <span className={styles.customSelectValue}>
                    {selectedSortLabel ?? selectedSort}
                  </span>
                  <MaterialIcon icon="ExpandMore" size={14} className={`${styles.customSelectChevron} ${compactSortRect ? styles.customSelectChevronOpen : ''}`} />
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
                            <span><MaterialIcon icon={opt.icon} size={14} /> {opt.label}</span>
                            {isSelected && (
                              <MaterialIcon icon="Check" size={14} />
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

  return (
    <div className={styles.filterBar} ref={containerRef} role="group" aria-label={t('sort.sort_label')}>
      {/* Status Dropdown */}
      <div className={styles.dropdownWrapper}>
        <button
          type="button"
          className={`${styles.triggerBtn} ${selectedStatus.length > 0 ? styles.active : ''} ${openDropdown === 'status' ? styles.open : ''}`}
          onClick={() => toggleDropdown('status')}
        >
          <span><MaterialIcon icon="PushPinOutlined" size={14} /> {t('status.status_label')}</span>
          {selectedStatus.length > 0 && <span className={styles.badgeCount}>{selectedStatus.length}</span>}
          <MaterialIcon icon="ArrowDropDown" size={14} className={styles.chevron} />
        </button>

        {openDropdown === 'status' && (
          <div className={styles.menu}>
            {(['todo', 'in_progress', 'completed', 'overdue'] as TaskStatus[]).map((s) => (
              <FilterMenuItem key={s} selected={selectedStatus.includes(s)} onClick={() => onToggleStatus(s)}>
                <span><ProgressCircleIcon status={s} size={14} /> {STATUS_LABEL[s]}</span>
              </FilterMenuItem>
            ))}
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
          <span><MaterialIcon icon="Bolt" size={14} /> {t('priority.priority_label')}</span>
          {selectedPriority.length > 0 && <span className={styles.badgeCount}>{selectedPriority.length}</span>}
          <MaterialIcon icon="ArrowDropDown" size={14} className={styles.chevron} />
        </button>

        {openDropdown === 'priority' && (
          <div className={styles.menu}>
            {(['high', 'medium', 'low'] as TaskPriority[]).map((p) => (
              <FilterMenuItem key={p} selected={selectedPriority.includes(p)} onClick={() => onTogglePriority(p)}>
                <span><PriorityIcon priority={p} /> {PRIORITY_LABEL[p]}</span>
              </FilterMenuItem>
            ))}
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
            <MaterialIcon icon="CalendarMonthOutlined" size={14} /> {selectedDue
              ? DUE_OPTIONS.find((d) => d.value === selectedDue)?.label ?? t('due.due_label')
              : t('due.due_label')}
          </span>
          <MaterialIcon icon="ArrowDropDown" size={14} className={styles.chevron} />
        </button>

        {openDropdown === 'due' && (
          <div className={styles.menu}>
            {DUE_OPTIONS.map(({ value, label, icon }) => {
              const selected = selectedDue === value;
              return (
                <FilterMenuItem
                  key={value}
                  selected={selected}
                  onClick={() => {
                    onSetDue(selected ? null : value);
                    setOpenDropdown(null);
                  }}
                >
                  <span><MaterialIcon icon={icon} size={14} /> {label}</span>
                </FilterMenuItem>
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
          <span><MaterialIcon icon="SwapVert" size={14} /> {t('sort.sort_label')}: {selectedSortLabel ?? t('sort.sort_label')}</span>
          <MaterialIcon icon="ArrowDropDown" size={14} className={styles.chevron} />
        </button>

        {openDropdown === 'sort' && (
          <div className={styles.menu}>
            {SORT_OPTIONS.map(({ value, label, icon }) => (
              <FilterMenuItem
                key={value}
                selected={selectedSort === value}
                onClick={() => {
                  onSetSort(value);
                  setOpenDropdown(null);
                }}
              >
                <span><MaterialIcon icon={icon} size={14} /> {label}</span>
              </FilterMenuItem>
            ))}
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
            <span><MaterialIcon icon="LocalOfferOutlined" size={14} /> {t('tag.tag_label')}</span>
            {selectedTagIds.length > 0 && <span className={styles.badgeCount}>{selectedTagIds.length}</span>}
            <MaterialIcon icon="ArrowDropDown" size={14} className={styles.chevron} />
          </button>

          {openDropdown === 'tag' && (
            <div className={styles.menu}>
              {availableTags.map((tag) => (
                <FilterMenuItem
                  key={tag.id}
                  selected={selectedTagIds.includes(tag.id)}
                  onClick={() => onToggleTag(tag.id)}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {tag.color && <span className={styles.tagDot} style={{ background: tag.color }} />}
                    {tag.name}
                  </span>
                </FilterMenuItem>
              ))}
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
