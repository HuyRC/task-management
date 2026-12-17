import MaterialIcon from '../common/MaterialIcon';
import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { RecurrenceType } from '../../types';
import {
  formatRecurrenceSummary,
  computeFirstOccurrencePreview,
  hasSecondOccurrenceBeforeEnd,
  getLocalTodayStr,
} from '../../utils/recurrenceLabel';
import { RepeatIcon, CalendarIcon } from '../common/Icons';
import DatePicker from '../common/pickers/DatePicker';
import { NumberStepper } from './NumberStepper';
import { MonthlyDayPopover, YearlyPickerPopover } from './RecurringDayPopovers';
import styles from './RecurringSelector.module.css';

export type RecurrenceOption = 'none' | RecurrenceType;

export interface RecurrenceFormState {
  type: RecurrenceOption;
  intervalValue: number;
  daysOfWeek: number[]; // 0=CN..6=T7
  dayOfMonth: number;
  monthOfYear?: number; // 1..12 (used for yearly)
  endDate: string;
  maxOccurrences: string;
}

interface Props {
  value: RecurrenceFormState;
  onChange: (next: RecurrenceFormState) => void;
  startDate: string;
  startTime?: string;
}

const WEEKDAYS_ORDER = [
  { dow: 1, vi: 'T2', en: 'M' },
  { dow: 2, vi: 'T3', en: 'T' },
  { dow: 3, vi: 'T4', en: 'W' },
  { dow: 4, vi: 'T5', en: 'T' },
  { dow: 5, vi: 'T6', en: 'F' },
  { dow: 6, vi: 'T7', en: 'S' },
  { dow: 0, vi: 'CN', en: 'S' },
];

export default function RecurringSelector({ value, onChange, startDate, startTime }: Props) {
  const { i18n } = useTranslation();
  const isEn = i18n.language.startsWith('en');

  const [configOpen, setConfigOpen] = useState(false);
  const [draft, setDraft] = useState<RecurrenceFormState>(value);
  const [monthPickerRect, setMonthPickerRect] = useState<DOMRect | null>(null);
  const monthTriggerRef = useRef<HTMLButtonElement>(null);
  const [yearlyPopover, setYearlyPopover] = useState<{ kind: 'month' | 'day'; rect: DOMRect } | null>(null);
  const yearMonthTriggerRef = useRef<HTMLButtonElement>(null);
  const yearDayTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!monthPickerRect && !yearlyPopover) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-month-popover="true"]') || target.closest('[data-yearly-popover="true"]')) return;
      if (
        monthTriggerRef.current?.contains(target) ||
        yearMonthTriggerRef.current?.contains(target) ||
        yearDayTriggerRef.current?.contains(target)
      ) {
        return;
      }
      setMonthPickerRect(null);
      setYearlyPopover(null);
    };
    const handleResize = () => {
      setMonthPickerRect(null);
      setYearlyPopover(null);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('resize', handleResize);
    };
  }, [monthPickerRect, yearlyPopover]);

  useEffect(() => {
    if (!configOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (monthPickerRect || yearlyPopover) {
          e.stopPropagation();
          setMonthPickerRect(null);
          setYearlyPopover(null);
          return;
        }
        const hasOpenPicker = document.querySelector('[data-picker-dropdown="true"]');
        if (!hasOpenPicker) {
          e.stopPropagation();
          setMonthPickerRect(null);
          setYearlyPopover(null);
          setConfigOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [configOpen, monthPickerRect, yearlyPopover]);

  const presets: { id: RecurrenceOption; label: string }[] = [
    { id: 'none', label: isEn ? 'Does not repeat' : 'Không lặp' },
    { id: 'daily', label: isEn ? 'Daily' : 'Hàng ngày' },
    { id: 'weekdays', label: isEn ? 'Mon–Fri' : 'T2–T6' },
    { id: 'weekly', label: isEn ? 'Weekly' : 'Hàng tuần' },
    { id: 'monthly', label: isEn ? 'Monthly' : 'Hàng tháng' },
    { id: 'yearly', label: isEn ? 'Yearly' : 'Hàng năm' },
  ];

  const prepareDraftForType = (base: RecurrenceFormState, type: RecurrenceOption): RecurrenceFormState => {
    const effectiveDate = startDate || getLocalTodayStr();
    if (type === 'weekly' && base.daysOfWeek.length === 0) {
      const [y, m, d] = effectiveDate.split('-').map(Number);
      const dow = new Date(y, m - 1, d, 12, 0, 0, 0).getDay();
      return { ...base, type, daysOfWeek: [dow] };
    }
    if (type === 'monthly' && (base.type !== 'monthly' || !base.dayOfMonth)) {
      const day = Number(effectiveDate.slice(8, 10)) || new Date().getDate();
      return { ...base, type, dayOfMonth: day };
    }
    if (type === 'yearly' && (base.type !== 'yearly' || !base.dayOfMonth || !base.monthOfYear)) {
      const month = Number(effectiveDate.slice(5, 7)) || (new Date().getMonth() + 1);
      const day = Number(effectiveDate.slice(8, 10)) || new Date().getDate();
      return {
        ...base,
        type,
        monthOfYear: base.type === 'yearly' && base.monthOfYear ? base.monthOfYear : month,
        dayOfMonth: base.type === 'yearly' && base.dayOfMonth ? base.dayOfMonth : day,
      };
    }
    return { ...base, type };
  };

  const handlePresetClick = (type: RecurrenceOption) => {
    if (type === 'none') {
      onChange({ ...value, type: 'none' });
      return;
    }
    const nextDraft = prepareDraftForType(value, type);
    setDraft(nextDraft);
    setConfigOpen(true);
  };

  const openEditorModal = () => {
    setDraft(value);
    setConfigOpen(true);
  };

  const toggleDraftDow = (dow: number) => {
    const exists = draft.daysOfWeek.includes(dow);
    if (exists && draft.daysOfWeek.length === 1) return;
    const next = exists
      ? draft.daysOfWeek.filter((d) => d !== dow)
      : [...draft.daysOfWeek, dow];
    setDraft({ ...draft, daysOfWeek: next });
  };

  const handleApply = () => {
    onChange(draft);
    setMonthPickerRect(null);
    setYearlyPopover(null);
    setConfigOpen(false);
  };

  const handleTurnOff = () => {
    onChange({ ...value, type: 'none' });
    setMonthPickerRect(null);
    setYearlyPopover(null);
    setConfigOpen(false);
  };

  const unitLabel =
    draft.type === 'daily'
      ? (isEn ? 'day(s)' : 'ngày')
      : draft.type === 'weekly'
        ? (isEn ? 'week(s)' : 'tuần')
        : draft.type === 'monthly'
          ? (isEn ? 'month(s)' : 'tháng')
          : (isEn ? 'year(s)' : 'năm');

  const refDateParts = (startDate || getLocalTodayStr()).split('-').map(Number);
  const refYear = refDateParts[0] || new Date().getFullYear();
  const refMonth = refDateParts[1] || (new Date().getMonth() + 1);
  const daysInRefMonth = new Date(refYear, refMonth, 0).getDate();

  const isEndBeforeStart = Boolean(draft.type !== 'none' && draft.endDate && startDate && draft.endDate < startDate);
  const effectiveDraftDay =
    draft.type === 'monthly' || draft.type === 'yearly'
      ? draft.dayOfMonth
      : undefined;
  const effectiveDraftMonth =
    draft.type === 'yearly'
      ? (draft.monthOfYear ?? refMonth)
      : undefined;
  const previewFirstOcc =
    draft.type !== 'none'
      ? computeFirstOccurrencePreview({
          recurrence_type: draft.type,
          days_of_week: draft.daysOfWeek,
          day_of_month: effectiveDraftDay,
          month_of_year: effectiveDraftMonth,
          start_date: startDate,
          end_date: draft.endDate || null,
        })
      : null;
  const hasZeroRuns = Boolean(draft.type !== 'none' && draft.endDate && previewFirstOcc === null);
  const isInvalidSchedule = isEndBeforeStart || hasZeroRuns;

  return (
    <>
      <div className={styles.wrapper}>
        <div className={styles.headerRow}>
          <span className={styles.label}>
            <span className={styles.repeatIconWrap}>
              <RepeatIcon size={14} />
            </span>
            <span>{isEn ? 'Repeat schedule' : 'Lặp lại định kỳ'}</span>
          </span>

          {value.type !== 'none' && (
            <button
              type="button"
              className={styles.clearBtn}
              onClick={handleTurnOff}
              title={isEn ? 'Disable recurring schedule' : 'Tắt lịch lặp lại'}
            >
              <MaterialIcon icon="Close" size={14} />
              <span>{isEn ? 'Clear' : 'Bỏ lặp'}</span>
            </button>
          )}
        </div>

        {/* Compact preset pills — clicking any active preset opens the full config modal */}
        <div className={styles.presetGrid}>
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`${styles.presetPill} ${value.type === p.id ? styles.presetPillActive : ''}`}
              onClick={() => handlePresetClick(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Compact 1-line summary when active (never expands form vertically) */}
        {value.type !== 'none' && (
          <button
            type="button"
            className={styles.summaryBar}
            onClick={openEditorModal}
            title={isEn ? 'Click to customize schedule' : 'Nhấn để chỉnh chi tiết lịch lặp'}
          >
            <span className={styles.summaryBarLeft}>
              <RepeatIcon size={13} className={styles.summaryBarIcon} />
              <span className={styles.summaryBarText}>
                {formatRecurrenceSummary(
                  {
                    recurrence_type: value.type,
                    interval_value: value.intervalValue,
                    days_of_week: value.daysOfWeek,
                    day_of_month:
                      value.type === 'monthly' || value.type === 'yearly'
                        ? value.dayOfMonth
                        : undefined,
                    month_of_year: value.type === 'yearly' ? value.monthOfYear : undefined,
                    start_time: startTime || null,
                    start_date: startDate,
                    end_date: value.endDate || null,
                    max_occurrences: value.maxOccurrences ? Number(value.maxOccurrences) : null,
                  },
                  isEn
                )}
              </span>
            </span>
            <span className={styles.summaryEditTag}>
              {isEn ? 'Edit' : 'Chỉnh sửa'}
            </span>
          </button>
        )}
      </div>

      {/* Full Recurrence Configuration Modal */}
      {configOpen &&
        createPortal(
          <div
            data-picker-dropdown="true"
            className={styles.modalBackdrop}
            onClick={(e) => {
              const target = e.target as HTMLElement | null;
              if (target?.closest('[data-picker-dropdown="true"]')) return;
              if (e.target === e.currentTarget) setConfigOpen(false);
            }}
          >
            <div className={styles.modalCard} role="dialog" aria-modal="true">
              <div className={styles.modalHeader}>
                <div className={styles.modalTitleGroup}>
                  <span className={styles.modalIconBadge}>
                    <RepeatIcon size={18} />
                  </span>
                  <div>
                    <h3 className={styles.modalTitle}>
                      {isEn ? 'Configure Recurring Schedule' : 'Thiết lập lịch lặp lại'}
                    </h3>
                    <p className={styles.modalSubtitle}>
                      {isEn
                        ? 'Choose frequency, days, and optional end limits'
                        : 'Chọn chu kỳ, ngày lặp và giới hạn kết thúc (nếu có)'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className={styles.modalCloseBtn}
                  onClick={() => setConfigOpen(false)}
                  aria-label="Close"
                >
                  <MaterialIcon icon="Close" size={16} />
                </button>
              </div>

              <div className={styles.modalBody}>
                {/* 1. Frequency type */}
                <div className={styles.modalSection}>
                  <label className={styles.sectionLabel}>
                    {isEn ? 'Frequency' : 'Tần suất lặp'}
                  </label>
                  <div className={styles.presetGrid}>
                    {presets
                      .filter((p) => p.id !== 'none')
                      .map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          className={`${styles.presetPill} ${draft.type === p.id ? styles.presetPillActive : ''}`}
                          onClick={() => setDraft(prepareDraftForType(draft, p.id))}
                        >
                          {p.label}
                        </button>
                      ))}
                  </div>
                </div>

                {/* 2. Interval */}
                {draft.type !== 'weekdays' && draft.type !== 'none' && (
                  <div className={styles.modalSection}>
                    <label className={styles.sectionLabel}>
                      {isEn ? 'Repeat interval' : 'Khoảng cách lặp'}
                    </label>
                    <div className={styles.inlineControl}>
                      <span className={styles.subLabel}>{isEn ? 'Every' : 'Mỗi'}</span>
                      <NumberStepper
                        value={draft.intervalValue}
                        min={1}
                        max={365}
                        compact
                        onChange={(val) =>
                          setDraft({
                            ...draft,
                            intervalValue: typeof val === 'number' ? val : 1,
                          })
                        }
                      />
                      <span className={styles.subLabel}>{unitLabel}</span>
                    </div>
                  </div>
                )}

                {/* 3. Weekly days */}
                {draft.type === 'weekly' && (
                  <div className={styles.modalSection}>
                    <label className={styles.sectionLabel}>
                      {isEn ? 'Repeat on days' : 'Chọn các thứ trong tuần'}
                    </label>
                    <div className={styles.daysRow}>
                      {WEEKDAYS_ORDER.map((d) => {
                        const active = draft.daysOfWeek.includes(d.dow);
                        return (
                          <button
                            key={d.dow}
                            type="button"
                            className={`${styles.dayBtn} ${active ? styles.dayBtnActive : ''}`}
                            onClick={() => toggleDraftDow(d.dow)}
                          >
                            {isEn ? d.en : d.vi}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 4. Monthly day compact 1-line trigger + floating popover */}
                {draft.type === 'monthly' && (
                  <div className={styles.modalSection}>
                    <label className={styles.sectionLabel}>
                      {isEn ? 'Day of month' : 'Ngày lặp trong tháng'}
                    </label>
                    <button
                      ref={monthTriggerRef}
                      type="button"
                      className={styles.monthTriggerBtn}
                      onClick={() => {
                        if (monthPickerRect) {
                          setMonthPickerRect(null);
                        } else if (monthTriggerRef.current) {
                          setMonthPickerRect(monthTriggerRef.current.getBoundingClientRect());
                        }
                      }}
                    >
                      <span className={styles.monthTriggerLeft}>
                        <CalendarIcon size={15} className={styles.summaryBarIcon} />
                        <span className={styles.monthTriggerDay}>
                          {isEn ? `Day ${draft.dayOfMonth}` : `Ngày ${draft.dayOfMonth}`}
                        </span>
                        {draft.dayOfMonth > daysInRefMonth && (
                          <span className={styles.monthTriggerSub}>
                            {isEn
                              ? `(runs ${daysInRefMonth}/${refMonth} this month)`
                              : `(tháng ${refMonth} chạy ngày ${daysInRefMonth})`}
                          </span>
                        )}
                      </span>
                      <MaterialIcon icon="ArrowDropDown" size={16} className={styles.monthTriggerChevron} />
                    </button>

                    {monthPickerRect && (
                      <MonthlyDayPopover
                        rect={monthPickerRect}
                        dayOfMonth={draft.dayOfMonth}
                        isEn={isEn}
                        onSelectDay={(dayNum) => {
                          setDraft({ ...draft, dayOfMonth: dayNum });
                          setMonthPickerRect(null);
                        }}
                      />
                    )}
                  </div>
                )}

                {/* 4b. Yearly month & day (2 floating popovers matching monthly UI) */}
                {draft.type === 'yearly' && (() => {
                  const selectedMonth = draft.monthOfYear ?? refMonth;
                  const maxDaysInSelectedMonth = new Date(refYear, selectedMonth, 0).getDate();
                  const selectedDay = Math.min(draft.dayOfMonth || 1, maxDaysInSelectedMonth);

                  return (
                    <div className={styles.modalSection}>
                      <label className={styles.sectionLabel}>
                        {isEn ? 'Month & day of year' : 'Ngày & tháng lặp hàng năm'}
                      </label>
                      <div className={styles.limitsGrid}>
                        <div className={styles.limitField}>
                          <label className={styles.subLabel}>
                            {isEn ? 'Month' : 'Tháng'}
                          </label>
                          <button
                            ref={yearMonthTriggerRef}
                            type="button"
                            className={styles.monthTriggerBtn}
                            onClick={() => {
                              if (yearlyPopover?.kind === 'month') {
                                setYearlyPopover(null);
                              } else if (yearMonthTriggerRef.current) {
                                setYearlyPopover({
                                  kind: 'month',
                                  rect: yearMonthTriggerRef.current.getBoundingClientRect(),
                                });
                              }
                            }}
                          >
                            <span className={styles.monthTriggerLeft}>
                              <CalendarIcon size={15} className={styles.summaryBarIcon} />
                              <span className={styles.monthTriggerDay}>
                                {isEn ? `Month ${selectedMonth}` : `Tháng ${selectedMonth}`}
                              </span>
                            </span>
                            <MaterialIcon icon="ArrowDropDown" size={16} className={styles.monthTriggerChevron} />
                          </button>
                        </div>

                        <div className={styles.limitField}>
                          <label className={styles.subLabel}>
                            {isEn ? 'Day' : 'Ngày'}
                          </label>
                          <button
                            ref={yearDayTriggerRef}
                            type="button"
                            className={styles.monthTriggerBtn}
                            onClick={() => {
                              if (yearlyPopover?.kind === 'day') {
                                setYearlyPopover(null);
                              } else if (yearDayTriggerRef.current) {
                                setYearlyPopover({
                                  kind: 'day',
                                  rect: yearDayTriggerRef.current.getBoundingClientRect(),
                                });
                              }
                            }}
                          >
                            <span className={styles.monthTriggerLeft}>
                              <CalendarIcon size={15} className={styles.summaryBarIcon} />
                              <span className={styles.monthTriggerDay}>
                                {isEn ? `Day ${selectedDay}` : `Ngày ${selectedDay}`}
                              </span>
                            </span>
                            <MaterialIcon icon="ArrowDropDown" size={16} className={styles.monthTriggerChevron} />
                          </button>
                        </div>
                      </div>

                      {yearlyPopover && (
                        <YearlyPickerPopover
                          kind={yearlyPopover.kind}
                          rect={yearlyPopover.rect}
                          selectedMonth={selectedMonth}
                          selectedDay={selectedDay}
                          maxDaysInSelectedMonth={maxDaysInSelectedMonth}
                          isEn={isEn}
                          onSelectMonth={(m) => {
                            const maxD = new Date(refYear, m, 0).getDate();
                            setDraft({
                              ...draft,
                              monthOfYear: m,
                              dayOfMonth: Math.min(draft.dayOfMonth || 1, maxD),
                            });
                            setYearlyPopover(null);
                          }}
                          onSelectDay={(dayNum) => {
                            setDraft({ ...draft, dayOfMonth: dayNum });
                            setYearlyPopover(null);
                          }}
                        />
                      )}
                    </div>
                  );
                })()}

                {/* 5. End limits */}
                <div className={styles.modalSection}>
                  <label className={styles.sectionLabel}>
                    {isEn ? 'End conditions (optional)' : 'Điều kiện dừng (không bắt buộc)'}
                  </label>
                  <div className={styles.limitsGrid}>
                    <div className={styles.limitField}>
                      <label className={styles.subLabel}>
                        {isEn ? 'End date' : 'Ngày kết thúc'}
                      </label>
                      <DatePicker
                        value={draft.endDate}
                        onChange={(val) => setDraft({ ...draft, endDate: val })}
                        placeholder="YYYY-MM-DD"
                        minDate={startDate}
                      />
                    </div>
                    <div className={styles.limitField}>
                      <label className={styles.subLabel}>
                        {isEn ? 'Max occurrences' : 'Số lần lặp tối đa'}
                      </label>
                      <NumberStepper
                        value={draft.maxOccurrences === '' ? '' : Number(draft.maxOccurrences)}
                        min={1}
                        max={1000}
                        allowEmpty
                        placeholder={isEn ? 'Unlimited' : 'Không giới hạn'}
                        onChange={(val) =>
                          setDraft({
                            ...draft,
                            maxOccurrences: val === '' ? '' : String(val),
                          })
                        }
                      />
                      <div className={styles.quickHints}>
                        {[5, 10, 30].map((n) => (
                          <button
                            key={n}
                            type="button"
                            className={`${styles.quickHintBtn} ${draft.maxOccurrences === String(n) ? styles.quickHintBtnActive : ''}`}
                            onClick={() => setDraft({ ...draft, maxOccurrences: String(n) })}
                          >
                            {isEn ? `${n}x` : `${n} lần`}
                          </button>
                        ))}
                        {draft.maxOccurrences !== '' && (
                          <button
                            type="button"
                            className={styles.quickHintBtn}
                            onClick={() => setDraft({ ...draft, maxOccurrences: '' })}
                            title={isEn ? 'Reset to unlimited' : 'Đặt lại không giới hạn'}
                          >
                            ∞
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live summary + conflict/error warning */}
                {draft.type !== 'none' && (() => {
                  const hasOnlyOneRunDueToEnd =
                    !isInvalidSchedule &&
                    Boolean(draft.endDate && previewFirstOcc) &&
                    draft.maxOccurrences !== '1' &&
                    !hasSecondOccurrenceBeforeEnd({
                      firstOccurrence: previewFirstOcc!,
                      recurrence_type: draft.type,
                      interval_value: draft.intervalValue,
                      days_of_week: draft.daysOfWeek,
                      day_of_month: effectiveDraftDay,
                      month_of_year: effectiveDraftMonth,
                      end_date: draft.endDate || null,
                    });

                  const fmtEnd = draft.endDate ? draft.endDate.split('-').reverse().join('/') : '';
                  const fmtStart = startDate ? startDate.split('-').reverse().join('/') : '';
                  const fmtFirst = previewFirstOcc ? previewFirstOcc.split('-').reverse().join('/') : '';

                  return (
                    <div
                      className={`${styles.summaryPill} ${
                        isInvalidSchedule
                          ? styles.summaryPillError
                          : hasOnlyOneRunDueToEnd
                          ? styles.summaryPillWarning
                          : ''
                      }`}
                    >
                      <RepeatIcon
                        size={15}
                        className={
                          isInvalidSchedule
                            ? styles.errorIcon
                            : hasOnlyOneRunDueToEnd
                            ? styles.warningIcon
                            : styles.summaryBarIcon
                        }
                      />
                      <span>
                        {isEndBeforeStart
                          ? isEn
                            ? `End date (${fmtEnd}) cannot be before start date (${fmtStart}).`
                            : `Ngày kết thúc (${fmtEnd}) không được ở trước ngày bắt đầu (${fmtStart}).`
                          : hasZeroRuns
                          ? isEn
                            ? `No matching date before end date (${fmtEnd}) — this schedule will not generate any task.`
                            : `Không có ngày phù hợp nào trước ngày kết thúc (${fmtEnd}) — lịch này sẽ không sinh được công việc nào.`
                          : hasOnlyOneRunDueToEnd
                            ? isEn
                              ? `Note: End date (${fmtEnd}) is before the 2nd occurrence, so this will only run once on ${fmtFirst} and stop.`
                              : `Lưu ý: Ngày kết thúc (${fmtEnd}) nằm trước kỳ lặp thứ 2, nên lịch này chỉ sinh được đúng 1 lần vào ${fmtFirst} rồi dừng.`
                            : formatRecurrenceSummary(
                                {
                                  recurrence_type: draft.type,
                                  interval_value: draft.intervalValue,
                                  days_of_week: draft.daysOfWeek,
                                  day_of_month: effectiveDraftDay,
                                  month_of_year: effectiveDraftMonth,
                                  start_time: startTime || null,
                                start_date: startDate,
                                end_date: draft.endDate || null,
                                max_occurrences: draft.maxOccurrences
                                  ? Number(draft.maxOccurrences)
                                  : null,
                              },
                              isEn
                            )}
                      </span>
                    </div>
                  );
                })()}
              </div>

              <div className={styles.modalFooter}>
                <button
                  type="button"
                  className={styles.cancelModalBtn}
                  onClick={() => {
                    setMonthPickerRect(null);
                    setConfigOpen(false);
                  }}
                >
                  {isEn ? 'Cancel' : 'Hủy'}
                </button>
                <button
                  type="button"
                  className={styles.applyModalBtn}
                  onClick={handleApply}
                  disabled={isInvalidSchedule}
                >
                  <MaterialIcon icon="Check" size={16} /> {isEn ? 'Apply schedule' : 'Áp dụng lịch'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
