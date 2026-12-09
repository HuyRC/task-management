import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import styles from './TimePicker.module.css';

interface TimePickerProps {
  id?: string;
  value?: string;
  onChange: (value: string) => void;
  placeholder?: string;
  error?: boolean;
  disabled?: boolean;
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

export default function TimePicker({
  id,
  value = '',
  onChange,
  placeholder = '--:--',
  error = false,
  disabled = false,
}: TimePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const [inputValue, setInputValue] = useState(value);

  const containerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const hoursColRef = useRef<HTMLDivElement>(null);
  const minutesColRef = useRef<HTMLDivElement>(null);

  // Parse current selected hour and minute
  const currentHour = value ? value.slice(0, 2) : '08';
  const currentMinute = value && value.includes(':') ? value.slice(3, 5) : '00';

  const [prevValue, setPrevValue] = useState(value);

  // Sync internal input value when external value changes
  if (value !== prevValue) {
    setPrevValue(value);
    setInputValue(value ? value.slice(0, 5) : '');
  }

  const updatePlacement = useCallback(() => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const DROPDOWN_WIDTH = 190;
    const DROPDOWN_HEIGHT = 240;

    // Auto-close if container scrolls out of viewport
    if (rect.bottom < 0 || rect.top > window.innerHeight) {
      setIsOpen(false);
      return;
    }

    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    let top = rect.bottom + 4;

    // Flip dropdown upward if below space is insufficient
    if (spaceBelow < DROPDOWN_HEIGHT && spaceAbove > spaceBelow) {
      top = Math.max(10, rect.top - DROPDOWN_HEIGHT - 4);
    }

    // Align dropdown with container right edge to prevent modal overflow
    let left = rect.right - DROPDOWN_WIDTH;

    // Keep dropdown within horizontal viewport boundaries
    if (left < 10) {
      left = Math.max(10, rect.left);
    }
    if (left + DROPDOWN_WIDTH > window.innerWidth - 10) {
      left = window.innerWidth - DROPDOWN_WIDTH - 10;
    }

    setCoords({ top, left });
  }, []);

  const normalizeAndCommit = useCallback((raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      onChange('');
      setInputValue('');
      return;
    }

    const clean = trimmed.replace(/\s+/g, '');
    let hh = '';
    let mm = '00';

    if (clean.includes(':')) {
      const parts = clean.split(':');
      hh = parts[0].padStart(2, '0');
      mm = (parts[1] || '00').padEnd(2, '0').slice(0, 2);
    } else if (clean.length === 3) {
      hh = clean.slice(0, 1).padStart(2, '0');
      mm = clean.slice(1, 3);
    } else if (clean.length === 4) {
      hh = clean.slice(0, 2);
      mm = clean.slice(2, 4);
    } else if (clean.length <= 2) {
      hh = clean.padStart(2, '0');
      mm = '00';
    }

    const hNum = parseInt(hh, 10);
    const mNum = parseInt(mm, 10);

    if (!isNaN(hNum) && !isNaN(mNum) && hNum >= 0 && hNum < 24 && mNum >= 0 && mNum < 60) {
      const formatted = `${String(hNum).padStart(2, '0')}:${String(mNum).padStart(2, '0')}`;
      onChange(formatted);
      setInputValue(formatted);
    } else {
      setInputValue(value ? value.slice(0, 5) : '');
    }
  }, [onChange, value]);

  const handleToggleDropdown = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (disabled) return;

    if (!isOpen) {
      if (inputValue && inputValue !== value) {
        normalizeAndCommit(inputValue);
      }
      updatePlacement();
      setIsOpen(true);
    } else {
      setIsOpen(false);
    }
  };

  // Click outside listener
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
        normalizeAndCommit(inputValue);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen, inputValue, normalizeAndCommit]);

  // Reposition dropdown on page scroll or window resize
  useEffect(() => {
    if (!isOpen) return;

    const handleScrollOrResize = () => {
      updatePlacement();
    };

    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);

    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [isOpen, updatePlacement]);

  // Auto-scroll selected hour & minute into center view when opened
  useEffect(() => {
    if (!isOpen) return;

    updatePlacement();
    let frameId2: number;
    const frameId1 = requestAnimationFrame(() => {
      frameId2 = requestAnimationFrame(() => {
        if (hoursColRef.current) {
          const activeH = hoursColRef.current.querySelector(`.${styles.columnItemActive}`);
          if (activeH) activeH.scrollIntoView({ block: 'center', behavior: 'auto' });
        }
        if (minutesColRef.current) {
          const activeM = minutesColRef.current.querySelector(`.${styles.columnItemActive}`);
          if (activeM) activeM.scrollIntoView({ block: 'center', behavior: 'auto' });
        }
      });
    });

    return () => {
      cancelAnimationFrame(frameId1);
      if (frameId2) cancelAnimationFrame(frameId2);
    };
  }, [isOpen, updatePlacement]);

  const handleSelectHour = (h: string) => {
    const newTime = `${h}:${currentMinute}`;
    onChange(newTime);
    setInputValue(newTime);
  };

  const handleSelectMinute = (m: string) => {
    const newTime = `${currentHour}:${m}`;
    onChange(newTime);
    setInputValue(newTime);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (disabled) return;
    onChange('');
    setInputValue('');
  };

  const handleSetCurrentTime = () => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const newTime = `${hh}:${mm}`;
    onChange(newTime);
    setInputValue(newTime);
    setIsOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;

    if (e.key === 'Enter') {
      e.preventDefault();
      normalizeAndCommit(inputValue);
      setIsOpen(false);
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    } else if (e.key === 'ArrowDown') {
      if (!isOpen) {
        if (inputValue && inputValue !== value) {
          normalizeAndCommit(inputValue);
        }
        updatePlacement();
        setIsOpen(true);
      }
    }
  };

  return (
    <div className={styles.container} ref={containerRef}>
      {/* Text Input: Display / Manual Entry */}
      <div className={styles.inputWrapper}>
        <button
          type="button"
          className={`${styles.clockBtn} ${isOpen ? styles.clockBtnActive : ''}`}
          onClick={handleToggleDropdown}
          title="Chọn giờ từ danh sách"
          disabled={disabled}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
          </svg>
        </button>

        <input
          id={id}
          type="text"
          className={`${styles.input} ${isOpen ? styles.inputActive : ''} ${error ? styles.inputError : ''}`}
          placeholder={placeholder}
          value={inputValue}
          disabled={disabled}
          onChange={(e) => {
            setInputValue(e.target.value);
          }}
          onBlur={() => {
            // Commit value when user leaves the input (blur) — critical when typing
            // directly into the input before clicking "Update" without pressing Enter
            if (inputValue !== (value ? value.slice(0, 5) : '')) {
              normalizeAndCommit(inputValue);
            }
          }}
          onKeyDown={handleKeyDown}
        />

        {inputValue && !disabled && (
          <button
            type="button"
            className={styles.clearBtn}
            onClick={handleClear}
            title="Xóa giờ"
          >
            ✕
          </button>
        )}
      </div>

      {/* 2-Column Scroll Dropdown: Rendered via Portal to prevent modal clipping */}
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
            <div className={styles.columnsHeader}>
              <span className={styles.colHeaderTitle}>Giờ</span>
              <span className={styles.colHeaderTitle}>Phút</span>
            </div>

            <div className={styles.columnsBody}>
              {/* Hour Scroll Column (00 - 23) */}
              <div className={styles.column} ref={hoursColRef}>
                {HOURS.map((h) => {
                  const isActive = value ? h === currentHour : false;
                  return (
                    <button
                      key={h}
                      type="button"
                      className={`${styles.columnItem} ${isActive ? styles.columnItemActive : ''}`}
                      onClick={() => handleSelectHour(h)}
                    >
                      {h}
                    </button>
                  );
                })}
              </div>

              {/* Minute Scroll Column (00 - 59) */}
              <div className={styles.column} ref={minutesColRef}>
                {MINUTES.map((m) => {
                  const isActive = value ? m === currentMinute : false;
                  return (
                    <button
                      key={m}
                      type="button"
                      className={`${styles.columnItem} ${isActive ? styles.columnItemActive : ''}`}
                      onClick={() => handleSelectMinute(m)}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Footer actions */}
            <div className={styles.dropdownFooter}>
              <button
                type="button"
                className={styles.footerBtn}
                onClick={handleSetCurrentTime}
              >
                Hiện tại
              </button>
              <button
                type="button"
                className={`${styles.footerBtn} ${styles.footerBtnDone}`}
                onClick={() => {
                  normalizeAndCommit(inputValue || `${currentHour}:${currentMinute}`);
                  setIsOpen(false);
                }}
              >
                Xong
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
