import { useState, useEffect, useRef, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { useDebounce } from '../../../hooks/useDebounce';
import styles from './SearchBar.module.css';

interface SearchBarProps {
  /** External initial/URL value */
  value: string;
  /** Callback triggered after debounce when user stops typing */
  onChange: (value: string) => void;
  /** Number of results to show in the chip (undefined = hide chip) */
  resultCount?: number;
  placeholder?: string;
  id?: string;
}

export default function SearchBar({
  value,
  onChange,
  resultCount,
  placeholder,
  id,
}: SearchBarProps) {
  const { t } = useTranslation();
  const searchPlaceholder = placeholder ?? t('common.search_placeholder');
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const inputRef = useRef<HTMLInputElement>(null);

  // Uncontrolled local state to prevent IME (Unikey Telex) composition breakages
  const [localValue, setLocalValue] = useState(value);
  const [prevValue, setPrevValue] = useState(value);
  const isComposingRef = useRef(false);

  // Keep localValue in sync if external value (e.g. URL clear or reset) changes
  if (value !== prevValue) {
    setPrevValue(value);
    setLocalValue(value);
  }

  // Debounce the local typing
  const debouncedLocalValue = useDebounce(localValue, 300);

  // Notify parent of debounced change only when not composing IME
  useEffect(() => {
    if (!isComposingRef.current && debouncedLocalValue !== value) {
      onChange(debouncedLocalValue);
    }
  }, [debouncedLocalValue, onChange, value]);

  const isPending = localValue !== debouncedLocalValue;
  const showChip =
    resultCount !== undefined && debouncedLocalValue.trim().length > 0 && !isPending;

  return (
    <div className={styles.searchRow}>
      <div className={styles.searchWrapper}>
        {/* Left icon */}
        <span className={styles.searchIcon} aria-hidden>
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
        </span>

        {/* Input - Native uncontrolled-like feel for Unikey IME compatibility */}
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          role="searchbox"
          aria-label={searchPlaceholder}
          className={styles.searchInput}
          placeholder={searchPlaceholder}
          value={localValue}
          onChange={(e) => setLocalValue(e.target.value)}
          onCompositionStart={() => {
            isComposingRef.current = true;
          }}
          onCompositionEnd={(e) => {
            isComposingRef.current = false;
            setLocalValue(e.currentTarget.value);
          }}
          autoComplete="off"
          spellCheck={false}
        />

        {/* Debounce "thinking" spinner */}
        <span
          className={`${styles.searchSpinner} ${isPending ? styles.visible : ''}`}
          aria-hidden
        />

        {/* Clear button */}
        <button
          type="button"
          aria-label="Xoá tìm kiếm"
          className={`${styles.clearBtn} ${localValue ? styles.visible : ''}`}
          onClick={() => {
            setLocalValue('');
            onChange('');
            inputRef.current?.focus();
          }}
          tabIndex={localValue ? 0 : -1}
        >
          ×
        </button>
      </div>

      {/* Result count chip */}
      {showChip && (
        <span className={styles.resultChip} aria-live="polite">
          {resultCount} kết quả
        </span>
      )}
    </div>
  );
}
