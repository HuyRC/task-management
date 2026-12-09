import type { RecurrenceType } from '../types';

const DAY_SHORT_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const DAY_SHORT_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function formatDisplayDate(dateStr: string, isEn: boolean): string {
  const parts = dateStr.slice(0, 10).split('-');
  if (parts.length !== 3) return dateStr;
  return isEn ? `${parts[1]}/${parts[2]}/${parts[0]}` : `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function fmtDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function getLocalTodayStr(): string {
  return fmtDate(new Date());
}

/**
 * Computes the first valid occurrence date >= start_date, or null if it falls after end_date.
 */
export function computeFirstOccurrencePreview(opts: {
  recurrence_type: RecurrenceType;
  days_of_week?: number[] | null;
  day_of_month?: number | null;
  month_of_year?: number | null;
  start_date?: string | null;
  end_date?: string | null;
}): string | null {
  const startStr = (opts.start_date || fmtDate(new Date())).slice(0, 10);
  const endStr = opts.end_date ? opts.end_date.slice(0, 10) : null;
  const [y0, m0, d0] = startStr.split('-').map(Number);
  const start = new Date(y0, m0 - 1, d0, 12, 0, 0, 0);

  let candidate = startStr;

  switch (opts.recurrence_type) {
    case 'daily':
      candidate = startStr;
      break;

    case 'weekdays': {
      const d = new Date(start);
      while (d.getDay() === 0 || d.getDay() === 6) {
        d.setDate(d.getDate() + 1);
      }
      candidate = fmtDate(d);
      break;
    }

    case 'weekly': {
      const days =
        opts.days_of_week && opts.days_of_week.length > 0
          ? [...new Set(opts.days_of_week)]
          : [start.getDay()];
      const d = new Date(start);
      for (let i = 0; i < 7; i++) {
        if (days.includes(d.getDay())) break;
        d.setDate(d.getDate() + 1);
      }
      candidate = fmtDate(d);
      break;
    }

    case 'monthly': {
      const targetDay = opts.day_of_month ?? start.getDate();
      let y = start.getFullYear();
      let m = start.getMonth();
      let maxD = new Date(y, m + 1, 0).getDate();
      let d = new Date(y, m, Math.min(targetDay, maxD), 12, 0, 0, 0);
      if (fmtDate(d) < startStr) {
        m += 1;
        if (m > 11) {
          m = 0;
          y += 1;
        }
        maxD = new Date(y, m + 1, 0).getDate();
        d = new Date(y, m, Math.min(targetDay, maxD), 12, 0, 0, 0);
      }
      candidate = fmtDate(d);
      break;
    }

    case 'yearly': {
      const targetMonth0 = (opts.month_of_year ?? start.getMonth() + 1) - 1;
      const targetDay = opts.day_of_month ?? start.getDate();
      let y = start.getFullYear();
      let maxD = new Date(y, targetMonth0 + 1, 0).getDate();
      let d = new Date(y, targetMonth0, Math.min(targetDay, maxD), 12, 0, 0, 0);
      if (fmtDate(d) < startStr) {
        y += 1;
        maxD = new Date(y, targetMonth0 + 1, 0).getDate();
        d = new Date(y, targetMonth0, Math.min(targetDay, maxD), 12, 0, 0, 0);
      }
      candidate = fmtDate(d);
      break;
    }
  }

  if (endStr && candidate > endStr) {
    return null;
  }
  return candidate;
}

/**
 * Checks whether a second occurrence exists before end_date (to warn if end_date cuts off after 1st run).
 */
export function hasSecondOccurrenceBeforeEnd(opts: {
  firstOccurrence: string;
  recurrence_type: RecurrenceType;
  interval_value?: number;
  days_of_week?: number[] | null;
  day_of_month?: number | null;
  month_of_year?: number | null;
  end_date?: string | null;
}): boolean {
  const endStr = opts.end_date ? opts.end_date.slice(0, 10) : null;
  if (!endStr) return true;

  const interval = Math.max(1, opts.interval_value ?? 1);
  const [y, m, d] = opts.firstOccurrence.slice(0, 10).split('-').map(Number);
  const from = new Date(y, m - 1, d, 12, 0, 0, 0);
  let nextStr = '';

  switch (opts.recurrence_type) {
    case 'daily': {
      const next = new Date(from);
      next.setDate(next.getDate() + interval);
      nextStr = fmtDate(next);
      break;
    }
    case 'weekdays': {
      const next = new Date(from);
      next.setDate(next.getDate() + 1);
      while (next.getDay() === 0 || next.getDay() === 6) {
        next.setDate(next.getDate() + 1);
      }
      nextStr = fmtDate(next);
      break;
    }
    case 'weekly': {
      const days =
        opts.days_of_week && opts.days_of_week.length > 0
          ? [...new Set(opts.days_of_week)].sort((a, b) => a - b)
          : [from.getDay()];
      const curDow = from.getDay();
      const later = days.find((dow) => dow > curDow);
      const next = new Date(from);
      if (later !== undefined) {
        next.setDate(next.getDate() + (later - curDow));
      } else {
        next.setDate(next.getDate() + (7 - curDow) + (interval - 1) * 7 + days[0]);
      }
      nextStr = fmtDate(next);
      break;
    }
    case 'monthly': {
      const targetDay = opts.day_of_month ?? from.getDate();
      const totalMonths = from.getFullYear() * 12 + from.getMonth() + interval;
      const ny = Math.floor(totalMonths / 12);
      const nm = totalMonths % 12;
      const maxD = new Date(ny, nm + 1, 0).getDate();
      nextStr = fmtDate(new Date(ny, nm, Math.min(targetDay, maxD), 12, 0, 0, 0));
      break;
    }
    case 'yearly': {
      const targetMonth0 = (opts.month_of_year ?? from.getMonth() + 1) - 1;
      const targetDay = opts.day_of_month ?? from.getDate();
      const ny = from.getFullYear() + interval;
      const maxD = new Date(ny, targetMonth0 + 1, 0).getDate();
      nextStr = fmtDate(new Date(ny, targetMonth0, Math.min(targetDay, maxD), 12, 0, 0, 0));
      break;
    }
  }

  return nextStr <= endStr;
}

export function formatRecurrenceSummary(
  opts: {
    recurrence_type: RecurrenceType;
    interval_value?: number;
    days_of_week?: number[] | null;
    day_of_month?: number | null;
    month_of_year?: number | null;
    start_time?: string | null;
    start_date?: string | null;
    end_date?: string | null;
    max_occurrences?: number | null;
  },
  isEn = false
): string {
  const interval = Math.max(1, opts.interval_value ?? 1);
  const timePart = opts.start_time
    ? isEn
      ? ` at ${opts.start_time.slice(0, 5)}`
      : ` lúc ${opts.start_time.slice(0, 5)}`
    : '';

  let base = '';
  switch (opts.recurrence_type) {
    case 'daily':
      base =
        interval === 1
          ? isEn
            ? 'Every day'
            : 'Mỗi ngày'
          : isEn
          ? `Every ${interval} days`
          : `Mỗi ${interval} ngày`;
      break;

    case 'weekdays':
      base = isEn ? 'Weekdays (Mon–Fri)' : 'Thứ 2 – Thứ 6 hàng tuần';
      break;

    case 'weekly': {
      const days = (opts.days_of_week ?? []).slice().sort((a, b) => {
        const wa = a === 0 ? 7 : a;
        const wb = b === 0 ? 7 : b;
        return wa - wb;
      });
      const labels = days.map((d) => (isEn ? DAY_SHORT_EN[d] : DAY_SHORT_VI[d])).join(', ');
      if (interval === 1) {
        base = labels
          ? isEn
            ? `Weekly on ${labels}`
            : `Hàng tuần vào ${labels}`
          : isEn
          ? 'Every week'
          : 'Hàng tuần';
      } else {
        base = labels
          ? isEn
            ? `Every ${interval} weeks on ${labels}`
            : `Mỗi ${interval} tuần vào ${labels}`
          : isEn
          ? `Every ${interval} weeks`
          : `Mỗi ${interval} tuần`;
      }
      break;
    }

    case 'monthly': {
      const day = opts.day_of_month ?? (opts.start_date ? Number(opts.start_date.slice(8, 10)) : 1);
      base =
        interval === 1
          ? isEn
            ? `Monthly on day ${day}`
            : `Ngày ${day} hàng tháng`
          : isEn
          ? `Every ${interval} months on day ${day}`
          : `Mỗi ${interval} tháng vào ngày ${day}`;
      break;
    }

    case 'yearly': {
      const day = opts.day_of_month ?? (opts.start_date ? Number(opts.start_date.slice(8, 10)) : 1);
      const month = opts.month_of_year ?? (opts.start_date ? Number(opts.start_date.slice(5, 7)) : 1);
      base =
        interval === 1
          ? isEn
            ? `Yearly on ${month}/${day}`
            : `Ngày ${day}/${month} hàng năm`
          : isEn
          ? `Every ${interval} years on ${month}/${day}`
          : `Mỗi ${interval} năm vào ${day}/${month}`;
      break;
    }
  }

  const endStr = opts.end_date ? opts.end_date.slice(0, 10) : null;
  const maxOcc = opts.max_occurrences && opts.max_occurrences > 0 ? opts.max_occurrences : null;

  let limitPart = '';
  if (maxOcc && endStr) {
    const endFmt = formatDisplayDate(endStr, isEn);
    limitPart = isEn
      ? ` · limit ${maxOcc === 1 ? '1 time' : `${maxOcc} times`} or until ${endFmt}`
      : ` · Giới hạn ${maxOcc === 1 ? '1 lần' : `${maxOcc} lần`} hoặc đến hết ${endFmt}`;
  } else if (maxOcc) {
    limitPart = isEn
      ? maxOcc === 1
        ? ' · Runs once'
        : ` · Limit ${maxOcc} times`
      : maxOcc === 1
      ? ' · Chỉ chạy 1 lần'
      : ` · Giới hạn ${maxOcc} lần`;
  } else if (endStr) {
    const endFmt = formatDisplayDate(endStr, isEn);
    limitPart = isEn ? ` · until ${endFmt}` : ` · đến hết ngày ${endFmt}`;
  }

  return `${base}${timePart}${limitPart}`;
}
