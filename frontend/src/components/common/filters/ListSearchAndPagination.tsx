import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { PaginationDisplayMode } from '../../../hooks/useListPagination';
import { SlidingPillTrack } from '../SlidingPillTrack';
import styles from './ListSearchAndPagination.module.css';

interface SearchInputBarProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  id?: string;
  className?: string;
}

export function SearchInputBar({
  value,
  onChange,
  placeholder,
  id,
  className = '',
}: SearchInputBarProps) {
  return (
    <div className={`${styles.searchBar} ${className}`}>
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={styles.searchIcon}
      >
        <circle cx="11" cy="11" r="8" />
        <line x1="21" y1="21" x2="16.65" y2="16.65" />
      </svg>
      <input
        id={id}
        type="text"
        className={styles.searchInput}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="off"
      />
      {value && (
        <button
          type="button"
          className={styles.searchClear}
          onClick={() => onChange('')}
          aria-label="Clear search"
        >
          ✕
        </button>
      )}
    </div>
  );
}

interface PaginationToolbarProps {
  mode: PaginationDisplayMode;
  startIndex: number;
  endIndex: number;
  visibleCount: number;
  totalItems: number;
  itemLabel: string;
  pageSize: number;
  pageSizeOptions: number[];
  onPageSizeChange: (size: number) => void;
  onModeChange: (mode: PaginationDisplayMode) => void;
  selectId?: string;
  modeOnly?: boolean;
  mobileCompact?: boolean;
}

export function PaginationToolbar({
  mode,
  startIndex,
  endIndex,
  visibleCount,
  totalItems,
  itemLabel,
  pageSize,
  pageSizeOptions,
  onPageSizeChange,
  onModeChange,
  selectId = 'list-page-size-select',
  modeOnly = false,
  mobileCompact = false,
}: PaginationToolbarProps) {
  const { t, i18n } = useTranslation();
  const isVi = !i18n.language?.startsWith('en');

  if (totalItems === 0) return null;

  return (
    <div
      className={`${styles.controlsBar} ${modeOnly ? styles.modeOnly : ''} ${mobileCompact ? styles.mobileCompact : ''}`}
    >
      {!modeOnly && (
        <div className={styles.summaryText}>
          {mode === 'pages' ? (
            <span>
              {isVi
                ? `Hiển thị ${startIndex} - ${endIndex} trên ${totalItems} ${itemLabel}`
                : `Showing ${startIndex} - ${endIndex} of ${totalItems} ${itemLabel}`}
            </span>
          ) : (
            <span>
              {isVi
                ? `Hiển thị ${visibleCount} trên ${totalItems} ${itemLabel}`
                : `Showing ${visibleCount} of ${totalItems} ${itemLabel}`}
            </span>
          )}
        </div>
      )}

      <div className={styles.toolbarRight}>
        {!modeOnly && (
          <div className={styles.pageSizeWrapper}>
            <label htmlFor={selectId}>{t('pagination.per_page', 'Mỗi trang')}:</label>
            <select
              id={selectId}
              className={styles.pageSizeSelect}
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        )}

        <SlidingPillTrack
          activeKey={mode}
          className={styles.modeSwitcher}
          pillClassName={styles.modeSlidingPill}
          role="group"
          aria-label="Display mode"
        >
          <button
            type="button"
            data-active={mode === 'pages'}
            className={`${styles.modeBtn} ${mode === 'pages' ? styles.modeBtnActive : ''}`}
            onClick={() => onModeChange('pages')}
            title={t('pagination.mode_pages', 'Phân trang')}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <rect width="18" height="18" x="3" y="3" rx="2" />
              <path d="M3 9h18M9 21V9" />
            </svg>
            <span>{t('pagination.mode_pages', 'Phân trang')}</span>
          </button>

          <button
            type="button"
            data-active={mode === 'infinite'}
            className={`${styles.modeBtn} ${mode === 'infinite' ? styles.modeBtnActive : ''}`}
            onClick={() => onModeChange('infinite')}
            title={t('pagination.mode_infinite', 'Cuộn vô tận')}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 5v14M19 12l-7 7-7-7" />
            </svg>
            <span>{t('pagination.mode_infinite', 'Cuộn vô tận')}</span>
          </button>
        </SlidingPillTrack>
      </div>
    </div>
  );
}

interface PaginationFooterProps {
  className?: string;
  mode: PaginationDisplayMode;
  currentPage: number;
  totalPages: number;
  pageNumbers: Array<number | 'ellipsis'>;
  visibleCount: number;
  totalItems: number;
  onGoToPage: (page: number) => void;
  onLoadMore: () => void;
}

export function PaginationFooter({
  className = '',
  mode,
  currentPage,
  totalPages,
  pageNumbers,
  visibleCount,
  totalItems,
  onGoToPage,
  onLoadMore,
}: PaginationFooterProps) {
  const { t, i18n } = useTranslation();
  const isVi = !i18n.language?.startsWith('en');
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (mode !== 'infinite' || visibleCount >= totalItems) return;
    const node = sentinelRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          onLoadMore();
        }
      },
      { rootMargin: '120px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [mode, visibleCount, totalItems, onLoadMore]);

  if (totalItems === 0) return null;

  if (mode === 'pages') {
    if (totalPages <= 1) return null;
    return (
      <nav className={`${styles.paginationBar} ${className}`} aria-label="Pagination Navigation" data-mobile-pagination>
        <button
          type="button"
          className={styles.pageBtn}
          onClick={() => onGoToPage(1)}
          disabled={currentPage === 1}
          title={t('pagination.first_page', 'Trang đầu')}
          aria-label="First page"
        >
          «
        </button>
        <button
          type="button"
          className={styles.pageBtn}
          onClick={() => onGoToPage(currentPage - 1)}
          disabled={currentPage === 1}
          title={t('pagination.prev_page', 'Trang trước')}
          aria-label="Previous page"
        >
          ‹
        </button>

        {pageNumbers.map((num, idx) =>
          num === 'ellipsis' ? (
            <span key={`ellipsis-${idx}`} className={styles.pageEllipsis}>
              …
            </span>
          ) : (
            <button
              key={num}
              type="button"
              className={`${styles.pageBtn} ${currentPage === num ? styles.pageBtnActive : ''}`}
              onClick={() => onGoToPage(num)}
              aria-current={currentPage === num ? 'page' : undefined}
            >
              {num}
            </button>
          )
        )}

        <button
          type="button"
          className={styles.pageBtn}
          onClick={() => onGoToPage(currentPage + 1)}
          disabled={currentPage === totalPages}
          title={t('pagination.next_page', 'Trang sau')}
          aria-label="Next page"
        >
          ›
        </button>
        <button
          type="button"
          className={styles.pageBtn}
          onClick={() => onGoToPage(totalPages)}
          disabled={currentPage === totalPages}
          title={t('pagination.last_page', 'Trang cuối')}
          aria-label="Last page"
        >
          »
        </button>
      </nav>
    );
  }

  return (
    <div className={styles.infiniteFooter}>
      {visibleCount < totalItems ? (
        <>
          <div ref={sentinelRef} className={styles.infiniteSentinel} />
          <button
            type="button"
            className={styles.loadMoreBtn}
            onClick={onLoadMore}
          >
            {isVi
              ? `Tải thêm (${totalItems - visibleCount} còn lại)`
              : `Load more (${totalItems - visibleCount} remaining)`}
          </button>
        </>
      ) : (
        totalItems > 5 && (
          <span className={styles.infiniteEnd}>
            {isVi ? 'Đã hiển thị tất cả' : 'All items shown'}
          </span>
        )
      )}
    </div>
  );
}
