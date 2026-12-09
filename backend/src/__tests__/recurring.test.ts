import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFirstOccurrence,
  computeNextOccurrence,
} from '../services/recurring/recurring.service.js';

describe('recurring.service date calculations', () => {
  describe('computeFirstOccurrence', () => {
    it('skips weekend for weekdays recurrence', () => {
      // 2026-12-05 is Saturday -> first weekday is Monday 2026-12-07
      const first = computeFirstOccurrence({
        start_date: '2026-12-05',
        recurrence_type: 'weekdays',
      });
      assert.equal(first, '2026-12-07');
    });

    it('finds first matching day of week for weekly recurrence', () => {
      // 2026-12-07 is Monday (1); target Wednesday (3) and Friday (5)
      const first = computeFirstOccurrence({
        start_date: '2026-12-07',
        recurrence_type: 'weekly',
        days_of_week: [3, 5],
      });
      assert.equal(first, '2026-12-09');
    });

    it('returns null when first occurrence exceeds end_date', () => {
      const first = computeFirstOccurrence({
        start_date: '2026-12-05',
        end_date: '2026-12-06',
        recurrence_type: 'weekdays',
      });
      assert.equal(first, null);
    });
  });

  describe('computeNextOccurrence', () => {
    it('advances daily by interval_value', () => {
      const next = computeNextOccurrence('2026-12-07', {
        recurrence_type: 'daily',
        interval_value: 3,
      });
      assert.equal(next, '2026-12-10');
    });

    it('clamps monthly day_of_month to shorter months (e.g. 31st -> Feb 28)', () => {
      const next = computeNextOccurrence('2026-01-31', {
        recurrence_type: 'monthly',
        interval_value: 1,
        day_of_month: 31,
      });
      assert.equal(next, '2026-02-28');
    });

    it('advances weekly across multiple selected days and interval weeks', () => {
      // 2026-12-07 is Monday (1). Days: [1, 4] (Mon, Thu)
      const nextSameWeek = computeNextOccurrence('2026-12-07', {
        recurrence_type: 'weekly',
        interval_value: 2,
        days_of_week: [1, 4],
      });
      assert.equal(nextSameWeek, '2026-12-10');

      // From Thursday 2026-12-10 with interval 2 -> jump 2 weeks to Monday 2026-12-21
      const nextIntervalWeek = computeNextOccurrence('2026-12-10', {
        recurrence_type: 'weekly',
        interval_value: 2,
        days_of_week: [1, 4],
      });
      assert.equal(nextIntervalWeek, '2026-12-21');
    });

    it('returns null when next occurrence passes end_date', () => {
      const next = computeNextOccurrence('2026-12-07', {
        recurrence_type: 'daily',
        interval_value: 2,
        end_date: '2026-12-08',
      });
      assert.equal(next, null);
    });
  });
});
