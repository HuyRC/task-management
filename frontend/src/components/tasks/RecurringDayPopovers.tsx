import { memo } from 'react';
import { createPortal } from 'react-dom';
import styles from './RecurringSelector.module.css';

interface MonthlyDayPopoverProps {
  rect: DOMRect;
  dayOfMonth: number;
  isEn: boolean;
  onSelectDay: (day: number) => void;
}

export const MonthlyDayPopover = memo(function MonthlyDayPopover({
  rect,
  dayOfMonth,
  isEn,
  onSelectDay,
}: MonthlyDayPopoverProps) {
  return createPortal(
    <div
      data-month-popover="true"
      data-picker-dropdown="true"
      className={styles.monthPopover}
      style={{
        position: 'fixed',
        top:
          window.innerHeight - rect.bottom >= 260
            ? rect.bottom + 6
            : Math.max(12, rect.top - 260),
        left: Math.min(rect.left, Math.max(12, window.innerWidth - 320)),
        width: Math.max(290, Math.min(rect.width, 330)),
        zIndex: 1000005,
      }}
    >
      <div className={styles.monthPopoverHeader}>
        <span>{isEn ? 'Select day of month' : 'Chọn ngày trong tháng'}</span>
        <button
          type="button"
          className={`${styles.quickHintBtn} ${dayOfMonth === 31 ? styles.quickHintBtnActive : ''}`}
          onClick={() => onSelectDay(31)}
        >
          {isEn ? 'End of month (31)' : 'Cuối tháng (31)'}
        </button>
      </div>
      <div className={styles.monthDayGrid}>
        {Array.from({ length: 31 }, (_, i) => i + 1).map((dayNum) => {
          const isActive = dayOfMonth === dayNum;
          return (
            <button
              key={dayNum}
              type="button"
              className={`${styles.monthDayBtn} ${isActive ? styles.monthDayBtnActive : ''}`}
              onClick={() => onSelectDay(dayNum)}
            >
              {dayNum}
            </button>
          );
        })}
      </div>
      {dayOfMonth >= 29 && (
        <p className={styles.monthPopoverNote}>
          {isEn
            ? 'Shorter months automatically use their last day.'
            : 'Tháng thiếu ngày sẽ tự động chạy vào ngày cuối tháng.'}
        </p>
      )}
    </div>,
    document.body
  );
});

interface YearlyPopoverProps {
  kind: 'month' | 'day';
  rect: DOMRect;
  selectedMonth: number;
  selectedDay: number;
  maxDaysInSelectedMonth: number;
  isEn: boolean;
  onSelectMonth: (month: number) => void;
  onSelectDay: (day: number) => void;
}

export const YearlyPickerPopover = memo(function YearlyPickerPopover({
  kind,
  rect,
  selectedMonth,
  selectedDay,
  maxDaysInSelectedMonth,
  isEn,
  onSelectMonth,
  onSelectDay,
}: YearlyPopoverProps) {
  return createPortal(
    <div
      data-yearly-popover="true"
      data-picker-dropdown="true"
      className={styles.monthPopover}
      style={{
        position: 'fixed',
        top:
          window.innerHeight - rect.bottom >= 260
            ? rect.bottom + 6
            : Math.max(12, rect.top - 260),
        left: Math.min(rect.left, Math.max(12, window.innerWidth - 320)),
        width:
          kind === 'month'
            ? Math.max(250, Math.min(rect.width, 300))
            : Math.max(290, Math.min(rect.width, 330)),
        zIndex: 1000005,
      }}
    >
      {kind === 'month' ? (
        <>
          <div className={styles.monthPopoverHeader}>
            <span>{isEn ? 'Select month' : 'Chọn tháng trong năm'}</span>
          </div>
          <div className={styles.yearMonthGrid}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
              const isActive = selectedMonth === m;
              return (
                <button
                  key={m}
                  type="button"
                  className={`${styles.monthDayBtn} ${isActive ? styles.monthDayBtnActive : ''}`}
                  onClick={() => onSelectMonth(m)}
                >
                  {isEn ? `M${m}` : `Tháng ${m}`}
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <>
          <div className={styles.monthPopoverHeader}>
            <span>
              {isEn
                ? `Select day (Month ${selectedMonth})`
                : `Chọn ngày (Tháng ${selectedMonth})`}
            </span>
          </div>
          <div className={styles.monthDayGrid}>
            {Array.from({ length: maxDaysInSelectedMonth }, (_, i) => i + 1).map((dayNum) => {
              const isActive = selectedDay === dayNum;
              return (
                <button
                  key={dayNum}
                  type="button"
                  className={`${styles.monthDayBtn} ${isActive ? styles.monthDayBtnActive : ''}`}
                  onClick={() => onSelectDay(dayNum)}
                >
                  {dayNum}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>,
    document.body
  );
});
