import MaterialIcon from '../common/MaterialIcon';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { suggestTimeSlotsAI, type TimeSlotSuggestion } from '../../api/ai';
import { toast } from '../../store/toastStore';
import { getLocalTodayStr } from '../../utils/recurrenceLabel';
import { ReasonChipSvg, SparklesIcon } from '../common/Icons';
import styles from './TimeSlotSuggestPopover.module.css';

interface TimeSlotSuggestPopoverProps {
  excludeTaskId?: string | null;
  title?: string;
  description?: string;
  priority: 'high' | 'medium' | 'low';
  projectId?: string | null;
  tagIds: string[];
  tagNames: string[];
  targetDate: string;
  currentStartTime?: string;
  currentEndTime?: string;
  onSelectSlot: (startTime: string, endTime: string) => void;
}

export default function TimeSlotSuggestPopover({
  excludeTaskId = null,
  title = '',
  description = '',
  priority,
  projectId = null,
  tagIds,
  tagNames,
  targetDate,
  currentStartTime,
  currentEndTime,
  onSelectSlot,
}: TimeSlotSuggestPopoverProps) {
  const { t, i18n } = useTranslation();
  const isEn = Boolean(i18n.language?.startsWith('en'));

  const [isOpen, setIsOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<TimeSlotSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const cacheRef = useRef<Map<string, TimeSlotSuggestion[]>>(new Map());
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      abortRef.current?.abort();
      return;
    }
    const handleClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleTrigger = async () => {
    if (isOpen && !isLoading) {
      setIsOpen(false);
      return;
    }

    const langKey = isEn ? 'en' : 'vi';
    const sortedTagIds = [...tagIds].sort();
    const cacheKey = JSON.stringify([
      excludeTaskId,
      title.trim(),
      description.trim(),
      priority,
      projectId || null,
      sortedTagIds,
      targetDate,
      langKey,
    ]);

    setIsOpen(true);
    setError(null);

    const cached = cacheRef.current.get(cacheKey);
    if (cached) {
      setSuggestions(cached);
      setIsLoading(false);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    try {
      const now = new Date();
      const res = await suggestTimeSlotsAI(
        {
          exclude_task_id: excludeTaskId,
          title: title.trim(),
          description: description.trim(),
          priority,
          project_id: projectId || null,
          tag_ids: tagIds,
          tag_names: tagNames,
          target_date: targetDate,
          current_date: getLocalTodayStr(),
          current_time_minutes: now.getHours() * 60 + now.getMinutes(),
          timezone_offset_minutes: now.getTimezoneOffset(),
          language: langKey,
        },
        controller.signal
      );
      cacheRef.current.set(cacheKey, res.suggestions);
      setSuggestions(res.suggestions);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : t('time_suggest.error_generic'));
    } finally {
      if (abortRef.current === controller) {
        setIsLoading(false);
      }
    }
  };

  const handleSelect = (slot: TimeSlotSuggestion) => {
    onSelectSlot(slot.start_time, slot.end_time);
    setIsOpen(false);
    toast.success(
      t('time_suggest.selected_toast', { start: slot.start_time, end: slot.end_time })
    );
  };

  return (
    <div className={styles.anchorWrapper} ref={wrapperRef}>
      <button
        type="button"
        className={styles.triggerBtn}
        onClick={handleTrigger}
        disabled={isLoading}
        title={t('time_suggest.button_title')}
      >
        <SparklesIcon size={12} />
        <span>{t('time_suggest.button')}</span>
      </button>

      {isOpen && (
        <div className={styles.popover} role="dialog" aria-label={t('time_suggest.popover_title')}>
          <div className={styles.popoverHeader}>
            <span className={styles.popoverTitle}>
              <SparklesIcon size={13} style={{ color: 'var(--color-accent)' }} />
              <span>{t('time_suggest.popover_title')}</span>
            </span>
            <button
              type="button"
              className={styles.closeBtn}
              onClick={() => setIsOpen(false)}
              aria-label={t('time_suggest.close')}
            >
              <MaterialIcon icon="Close" size={16} />
            </button>
          </div>

          {isLoading ? (
            <div className={styles.loadingState}>
              <div className="spinner" style={{ width: 14, height: 14 }} />
              <span>{t('time_suggest.analyzing')}</span>
            </div>
          ) : error ? (
            <div className={styles.emptyState}>
              <p className="form-error" style={{ margin: 0 }}>
                {error}
              </p>
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleTrigger}>
                {t('time_suggest.retry')}
              </button>
            </div>
          ) : suggestions.length === 0 ? (
            <div className={styles.emptyState}>
              <p className={styles.emptyText}>{t('time_suggest.empty')}</p>
            </div>
          ) : (
            <div className={styles.slotList}>
              {suggestions.map((slot) => {
                const isActive =
                  currentStartTime === slot.start_time && currentEndTime === slot.end_time;
                const sourceLabel =
                  slot.source === 'history'
                    ? t('time_suggest.source_history')
                    : slot.source === 'ai'
                    ? t('time_suggest.source_ai')
                    : t('time_suggest.source_fallback');

                return (
                  <button
                    key={`${slot.start_time}-${slot.end_time}`}
                    type="button"
                    className={`${styles.slotCard} ${isActive ? styles.slotCardActive : ''}`}
                    onClick={() => handleSelect(slot)}
                  >
                    <div className={styles.slotCardTop}>
                      <span className={styles.slotTime}>
                        {slot.start_time} – {slot.end_time}
                      </span>
                      <span
                        className={`${styles.sourceBadge} ${
                          slot.source === 'history'
                            ? styles.badgeHistory
                            : slot.source === 'ai'
                            ? styles.badgeAi
                            : styles.badgeFallback
                        }`}
                      >
                        {sourceLabel}
                      </span>
                    </div>

                    {slot.reason_chips && slot.reason_chips.length > 0 ? (
                      <div className={styles.reasonChipRow}>
                        {slot.reason_chips.map((chip, idx) => (
                          <span key={`${chip.icon}-${idx}`} className={styles.reasonChipPill}>
                            <ReasonChipSvg
                              icon={chip.icon}
                              size={11}
                              className={styles.reasonChipIcon}
                            />
                            <span>{chip.label}</span>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className={styles.fallbackReason}>{slot.reason}</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
