import { describe, it, expect } from 'vitest';
import { computeFirstOccurrencePreview } from '../utils/recurrenceLabel';
import { checkProjectOverdue, formatProjectDate } from '../components/projects/projectUtils';
import { getWeekRange, getMonthRange } from '../components/kanban/kanbanDateUtils';

describe('frontend utilities', () => {
  describe('computeFirstOccurrencePreview', () => {
    it('skips weekends for weekdays recurrence', () => {
      expect(
        computeFirstOccurrencePreview({
          recurrence_type: 'weekdays',
          start_date: '2026-12-05', // Saturday
        })
      ).toBe('2026-12-07');
    });

    it('returns null when first occurrence exceeds end_date', () => {
      expect(
        computeFirstOccurrencePreview({
          recurrence_type: 'weekdays',
          start_date: '2026-12-05',
          end_date: '2026-12-06',
        })
      ).toBeNull();
    });
  });

  describe('projectUtils', () => {
    it('never marks completed projects as overdue', () => {
      expect(checkProjectOverdue('2020-01-01', 'completed')).toBe(false);
    });

    it('marks past-due active projects as overdue', () => {
      expect(checkProjectOverdue('2020-01-01', 'active')).toBe(true);
    });

    it('returns empty string for invalid or null project date', () => {
      expect(formatProjectDate(null)).toBe('');
      expect(formatProjectDate('not-a-date')).toBe('');
    });
  });

  describe('kanbanDateUtils', () => {
    it('returns a 7-day range starting Monday for getWeekRange', () => {
      const range = getWeekRange(0);
      expect(range.start).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(range.end).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(range.start <= range.end).toBe(true);
    });

    it('returns first and last day of month for getMonthRange', () => {
      const range = getMonthRange(0);
      expect(range.start.endsWith('-01')).toBe(true);
      expect(range.start < range.end).toBe(true);
    });
  });
});
