import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  TIME_BUCKETS,
  computeFreeSlots,
  extractKeywords,
  findFreeSlotInBucket,
  mergeBusyIntervals,
} from '../services/ai/timeSlotScoring.js';

describe('timeSlotScoring', () => {
  it('merges overlapping and adjacent busy intervals', () => {
    const merged = mergeBusyIntervals([
      { startMin: 540, endMin: 600 },
      { startMin: 580, endMin: 660 },
      { startMin: 720, endMin: 780 },
    ]);
    assert.deepEqual(merged, [
      { startMin: 540, endMin: 660 },
      { startMin: 720, endMin: 780 },
    ]);
  });

  it('computes free slots >= 30 minutes within day bounds', () => {
    const free = computeFreeSlots(
      [
        { startMin: 540, endMin: 600 }, // 09:00 - 10:00
        { startMin: 615, endMin: 700 }, // 10:15 - 11:40 (15m gap ignored)
      ],
      480, // 08:00
      780  // 13:00
    );
    assert.deepEqual(free, [
      { startMin: 480, endMin: 540 },
      { startMin: 700, endMin: 780 },
    ]);
  });

  it('finds preferred slot inside a bucket when available', () => {
    const morning = TIME_BUCKETS.find((b) => b.id === 'morning')!;
    const slot = findFreeSlotInBucket(
      morning,
      [{ startMin: 480, endMin: 690 }],
      60,
      540
    );
    assert.deepEqual(slot, { startMin: 540, endMin: 600 });
  });

  it('extracts normalized keywords without stop words', () => {
    const kws = extractKeywords('Làm việc với báo cáo Q4 và kiểm tra API!');
    assert.ok(kws.includes('báo'));
    assert.ok(kws.includes('cáo'));
    assert.ok(kws.includes('api'));
    assert.ok(!kws.includes('và'));
    assert.ok(!kws.includes('với'));
  });
});
