import { useState, useMemo, useCallback } from 'react';

export type PaginationDisplayMode = 'pages' | 'infinite';

export function buildPageNumbers(
  current: number,
  total: number
): Array<number | 'ellipsis'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  if (current > 3) pages.push('ellipsis');

  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  for (let i = start; i <= end; i++) {
    pages.push(i);
  }

  if (current < total - 2) pages.push('ellipsis');
  pages.push(total);
  return pages;
}

export interface UseListPaginationOptions {
  storageKey: string;
  defaultPageSize?: number;
  pageSizeOptions?: number[];
}

export function useListPagination<T>(
  items: T[],
  {
    storageKey,
    defaultPageSize = 10,
    pageSizeOptions = [6, 10, 20, 50],
  }: UseListPaginationOptions
) {
  const [mode, setMode] = useState<PaginationDisplayMode>(() => {
    try {
      return localStorage.getItem(`${storageKey}_mode`) === 'infinite' ? 'infinite' : 'pages';
    } catch {
      return 'pages';
    }
  });

  const [pageSize, setPageSize] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(`${storageKey}_size`));
      return pageSizeOptions.includes(saved) ? saved : defaultPageSize;
    } catch {
      return defaultPageSize;
    }
  });

  const [currentPage, setCurrentPage] = useState(1);
  const [visibleCount, setVisibleCount] = useState(pageSize);

  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const handleModeChange = useCallback(
    (nextMode: PaginationDisplayMode) => {
      setMode(nextMode);
      setCurrentPage(1);
      setVisibleCount(pageSize);
      try {
        localStorage.setItem(`${storageKey}_mode`, nextMode);
      } catch {
        // Ignore storage quota errors
      }
    },
    [pageSize, storageKey]
  );

  const handlePageSizeChange = useCallback(
    (nextSize: number) => {
      setPageSize(nextSize);
      setCurrentPage(1);
      setVisibleCount(nextSize);
      try {
        localStorage.setItem(`${storageKey}_size`, String(nextSize));
      } catch {
        // Ignore storage quota errors
      }
    },
    [storageKey]
  );

  const resetPagination = useCallback(() => {
    setCurrentPage(1);
    setVisibleCount(pageSize);
  }, [pageSize]);

  const goToPage = useCallback(
    (page: number) => {
      const clamped = Math.max(1, Math.min(page, totalPages));
      setCurrentPage(clamped);
    },
    [totalPages]
  );

  const handleLoadMore = useCallback(() => {
    setVisibleCount((prev) => Math.min(prev + pageSize, totalItems));
  }, [pageSize, totalItems]);

  const displayedItems = useMemo(() => {
    if (mode === 'pages') {
      const start = (safePage - 1) * pageSize;
      return items.slice(start, start + pageSize);
    }
    return items.slice(0, visibleCount);
  }, [items, mode, safePage, pageSize, visibleCount]);

  const startIndex = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIndex = Math.min(safePage * pageSize, totalItems);
  const pageNumbers = useMemo(
    () => buildPageNumbers(safePage, totalPages),
    [safePage, totalPages]
  );

  return {
    mode,
    pageSize,
    pageSizeOptions,
    currentPage: safePage,
    totalPages,
    totalItems,
    visibleCount: Math.min(visibleCount, totalItems),
    startIndex,
    endIndex,
    displayedItems,
    pageNumbers,
    handleModeChange,
    handlePageSizeChange,
    resetPagination,
    goToPage,
    handleLoadMore,
  };
}
