import React, { useState, useRef, useEffect, useCallback, useMemo, useId } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { formatDateStr, parseManualDate } from './dateInput';
import styles from './DatePicker.module.css';

interface DatePickerProps {
  id?: string;
  value?: string; // YYYY-MM-DD
  onChange: (value: string) => void;
  placeholder?: string;
  error?: boolean;
  disabled?: boolean;
  minDate?: string;
  maxDate?: string;
}

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function toLocalDateStr(str?: string): string {
  if (!str) return '';
  if (!str.includes('T')) return str;
  const parsed = new Date(str);
  if (isNaN(parsed.getTime())) return str.split('T')[0];
  return formatDateStr(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

function parseDateStr(str?: string): { year: number; month: number; day: number } | null {
  if (!str) return null;
  const cleanStr = toLocalDateStr(str);
  const match = cleanStr.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10) - 1;
  const day = parseInt(match[3], 10);
  if (isNaN(year) || isNaN(month) || isNaN(day)) return null;
  return { year, month, day };
}

export default function DatePicker({
  id,
  value = '',
  onChange,
  placeholder = 'YYYY-MM-DD',
  error = false,
  disabled = false,
  minDate,
  maxDate,
}: DatePickerProps) {
  const { i18n } = useTranslation();
  const validationId = useId();
  const cleanValue = useMemo(() => toLocalDateStr(value), [value]);
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [inputValue, setInputValue] = useState(cleanValue);
  const [validationMessage, setValidationMessage] = useState('');

  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Parsed date or current date for view
  const parsedVal = useMemo(() => parseDateStr(cleanValue), [cleanValue]);
  const now = new Date();

  const [viewYear, setViewYear] = useState<number>(() => parsedVal?.year ?? now.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(() => parsedVal?.month ?? now.getMonth());
  const [prevCleanValue, setPrevCleanValue] = useState(cleanValue);

  // Sync view when external value changes
  if (cleanValue !== prevCleanValue) {
    setPrevCleanValue(cleanValue);
    setInputValue(cleanValue);
    setValidationMessage('');
    if (parsedVal) {
      setViewYear(parsedVal.year);
      setViewMonth(parsedVal.month);
    }
  }

  useEffect(() => {
    inputRef.current?.setCustomValidity(validationMessage);
  }, [validationMessage]);

  const updatePlacement = useCallback(() => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const DROPDOWN_WIDTH = 280;
    const DROPDOWN_HEIGHT = 320;

    if (rect.bottom < 0 || rect.top > window.innerHeight) {
      setIsOpen(false);
      return;
    }

    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    let top = rect.bottom + 4;

    if (spaceBelow < DROPDOWN_HEIGHT && spaceAbove > spaceBelow) {
      top = Math.max(10, rect.top - DROPDOWN_HEIGHT - 4);
    }

    let left = rect.left;
    if (left + DROPDOWN_WIDTH > window.innerWidth - 10) {
      left = Math.max(10, window.innerWidth - DROPDOWN_WIDTH - 10);
    }
    if (left < 10) {
      left = 10;
    }

    setCoords({ top, left });
  }, []);

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (disabled) return;
    if (!isOpen) {
      updatePlacement();
      setIsOpen(true);
    } else {
      setIsOpen(false);
    }
  };

  // Click outside to close
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        dropdownRef.current &&
        !dropdownRef.current.contains(target)
      ) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  // Reposition on scroll / resize
  useEffect(() => {
    if (!isOpen) return;
    const handleScrollOrResize = () => updatePlacement();
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [isOpen, updatePlacement]);

  // Calendar calculations
  const daysGrid = useMemo(() => {
    const days: { dateStr: string; dayNum: number; isCurrentMonth: boolean }[] = [];

    // First day of current view month (0 = Sun, 1 = Mon...)
    // In Vietnam: Monday is day 0, Sunday is day 6
    const firstDayIndex = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7;
    const daysInCurrentMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    // Previous month padding
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      const day = daysInPrevMonth - i;
      const prevMonth = viewMonth === 0 ? 11 : viewMonth - 1;
      const prevYear = viewMonth === 0 ? viewYear - 1 : viewYear;
      days.push({
        dateStr: formatDateStr(prevYear, prevMonth, day),
        dayNum: day,
        isCurrentMonth: false,
      });
    }

    // Current month days
    for (let day = 1; day <= daysInCurrentMonth; day++) {
      days.push({
        dateStr: formatDateStr(viewYear, viewMonth, day),
        dayNum: day,
        isCurrentMonth: true,
      });
    }

    // Next month padding to fill rows (always 35 or 42 cells)
    const totalSlots = days.length <= 35 ? 35 : 42;
    const remaining = totalSlots - days.length;
    for (let day = 1; day <= remaining; day++) {
      const nextMonth = viewMonth === 11 ? 0 : viewMonth + 1;
      const nextYear = viewMonth === 11 ? viewYear + 1 : viewYear;
      days.push({
        dateStr: formatDateStr(nextYear, nextMonth, day),
        dayNum: day,
        isCurrentMonth: false,
      });
    }

    return days;
  }, [viewYear, viewMonth]);

  const handlePrevMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const commitDate = (dateStr: string) => {
    inputRef.current?.setCustomValidity('');
    setValidationMessage('');
    onChange(dateStr);
    setInputValue(dateStr);
  };

  const handleSelectDate = (dateStr: string) => {
    commitDate(dateStr);
    setIsOpen(false);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (disabled) return;
    commitDate('');
  };

  const handleQuickToday = () => {
    handleSelectDate(formatDateStr(now.getFullYear(), now.getMonth(), now.getDate()));
  };

  const handleQuickTomorrow = () => {
    const tmr = new Date();
    tmr.setDate(tmr.getDate() + 1);
    handleSelectDate(formatDateStr(tmr.getFullYear(), tmr.getMonth(), tmr.getDate()));
  };

  const todayStr = formatDateStr(now.getFullYear(), now.getMonth(), now.getDate());

  const normalizeManualInput = (raw: string) => {
    const date = parseManualDate(raw);
    if (date !== null) {
      commitDate(date);
      return;
    }

    const message = i18n.language?.startsWith('en')
      ? 'Enter a valid calendar date.'
      : 'Vui lòng nhập ngày hợp lệ.';
    // Apply validity before a click on the submit button can submit the form.
    inputRef.current?.setCustomValidity(message);
    setValidationMessage(message);
  };

  return (
    <div className={styles.container} ref={containerRef}>
      {/* Input Box */}
      <div className={styles.inputWrapper}>
        <button
          type="button"
          className={`${styles.calendarBtn} ${isOpen ? styles.calendarBtnActive : ''}`}
          onClick={handleToggle}
          title="Chọn ngày từ lịch"
          disabled={disabled}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
            <line x1="16" x2="16" y1="2" y2="6" />
            <line x1="8" x2="8" y1="2" y2="6" />
            <line x1="3" x2="21" y1="10" y2="10" />
          </svg>
        </button>

        <input
          ref={inputRef}
          id={id}
          type="text"
          className={`${styles.input} ${isOpen ? styles.inputActive : ''} ${error || validationMessage ? styles.inputError : ''}`}
          aria-invalid={Boolean(error || validationMessage)}
          aria-describedby={validationMessage ? validationId : undefined}
          placeholder={placeholder}
          value={inputValue}
          disabled={disabled}
          onChange={(e) => setInputValue(e.target.value)}
          onBlur={() => normalizeManualInput(inputValue)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              normalizeManualInput(inputValue);
              setIsOpen(false);
            } else if (e.key === 'Escape') {
              setIsOpen(false);
            }
          }}
        />

        {inputValue && !disabled && (
          <button
            type="button"
            className={styles.clearBtn}
            onClick={handleClear}
            title="Xóa ngày"
          >
            ✕
          </button>
        )}
      </div>

      {validationMessage && (
        <p id={validationId} className={styles.validationMessage} role="alert">
          {validationMessage}
        </p>
      )}

      {/* Floating Calendar Dropdown */}
      {isOpen &&
        createPortal(
          <div
            ref={dropdownRef}
            className={styles.dropdown}
            data-picker-dropdown="true"
            style={{
              top: `${coords.top}px`,
              left: `${coords.left}px`,
            }}
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
          >
            {/* Header: Month & Year + Arrows */}
            <div className={styles.header}>
              <button type="button" className={styles.navBtn} onClick={handlePrevMonth} title="Tháng trước">
                ‹
              </button>
              <span className={styles.headerTitle}>
                Tháng {viewMonth + 1}, {viewYear}
              </span>
              <button type="button" className={styles.navBtn} onClick={handleNextMonth} title="Tháng sau">
                ›
              </button>
            </div>

            {/* Weekdays */}
            <div className={styles.weekdaysRow}>
              {WEEKDAYS.map((w) => (
                <span key={w} className={styles.weekday}>
                  {w}
                </span>
              ))}
            </div>

            {/* Calendar Days Grid */}
            <div className={styles.daysGrid}>
              {daysGrid.map((cell) => {
                const isSelected = value === cell.dateStr;
                const isToday = cell.dateStr === todayStr;
                const isDisabled =
                  (minDate && cell.dateStr < minDate) || (maxDate && cell.dateStr > maxDate);

                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    disabled={Boolean(isDisabled)}
                    className={`${styles.dayCell} ${!cell.isCurrentMonth ? styles.dayOtherMonth : ''} ${
                      isToday ? styles.dayToday : ''
                    } ${isSelected ? styles.daySelected : ''} ${isDisabled ? styles.dayDisabled : ''}`}
                    onClick={() => handleSelectDate(cell.dateStr)}
                  >
                    {cell.dayNum}
                  </button>
                );
              })}
            </div>

            {/* Footer Actions */}
            <div className={styles.footer}>
              <div style={{ display: 'flex', gap: '4px' }}>
                <button type="button" className={styles.footerBtn} onClick={handleQuickToday}>
                  Hôm nay
                </button>
                <button type="button" className={styles.footerBtn} onClick={handleQuickTomorrow}>
                  Ngày mai
                </button>
              </div>
              <button
                type="button"
                className={`${styles.footerBtn} ${styles.footerBtnClear}`}
                onClick={() => {
                  handleSelectDate('');
                }}
              >
                Xóa
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
