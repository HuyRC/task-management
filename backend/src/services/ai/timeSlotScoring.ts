export type TimeBucketId = 'early_morning' | 'morning' | 'noon' | 'afternoon' | 'evening';

export interface TimeBucketDef {
  id: TimeBucketId;
  labelVi: string;
  labelEn: string;
  startMin: number;
  endMin: number;
  defaultStartMin: number;
  defaultEndMin: number;
}

export const TIME_BUCKETS: TimeBucketDef[] = [
  {
    id: 'early_morning',
    labelVi: 'Sáng sớm',
    labelEn: 'Early morning',
    startMin: 5 * 60,
    endMin: 8 * 60,
    defaultStartMin: 6 * 60,
    defaultEndMin: 7 * 60 + 30,
  },
  {
    id: 'morning',
    labelVi: 'Buổi sáng',
    labelEn: 'Morning',
    startMin: 8 * 60,
    endMin: 11 * 60 + 30,
    defaultStartMin: 9 * 60,
    defaultEndMin: 10 * 60 + 30,
  },
  {
    id: 'noon',
    labelVi: 'Buổi trưa',
    labelEn: 'Noon',
    startMin: 11 * 60 + 30,
    endMin: 14 * 60,
    defaultStartMin: 12 * 60,
    defaultEndMin: 13 * 60 + 30,
  },
  {
    id: 'afternoon',
    labelVi: 'Buổi chiều',
    labelEn: 'Afternoon',
    startMin: 14 * 60,
    endMin: 18 * 60,
    defaultStartMin: 15 * 60 + 30,
    defaultEndMin: 17 * 60,
  },
  {
    id: 'evening',
    labelVi: 'Buổi tối',
    labelEn: 'Evening',
    startMin: 18 * 60,
    endMin: 23 * 60,
    defaultStartMin: 19 * 60 + 30,
    defaultEndMin: 21 * 60,
  },
];

export type TaskCategoryId =
  | 'study'
  | 'deep_work'
  | 'sport'
  | 'errand'
  | 'social'
  | 'relax'
  | 'general';

export type ReasonChipIcon =
  | TaskCategoryId
  | 'history'
  | 'tag'
  | 'calendar'
  | 'sunrise'
  | 'sun'
  | 'sunset'
  | 'moon'
  | 'clock';

export interface ReasonChip {
  icon: ReasonChipIcon;
  label: string;
}

export const CATEGORY_CHIPS: Record<TaskCategoryId, { vi: string; en: string }> = {
  study: { vi: 'Học tập & ghi nhớ', en: 'Study & focus' },
  deep_work: { vi: 'Tập trung cao', en: 'Deep work' },
  sport: { vi: 'Vận động & thể thao', en: 'Sport & fitness' },
  errand: { vi: 'Việc cá nhân', en: 'Errand & chores' },
  social: { vi: 'Gặp gỡ & trao đổi', en: 'Meeting & social' },
  relax: { vi: 'Thư giãn', en: 'Relax & recharge' },
  general: { vi: 'Phù hợp lịch trống', en: 'Fits schedule' },
};

export interface SuggestTimeSlotInput {
  userId: string;
  exclude_task_id?: string | null;
  title?: string;
  description?: string;
  priority?: 'high' | 'medium' | 'low';
  project_id?: string | null;
  tag_ids?: string[];
  tag_names?: string[];
  target_date: string;
  current_date?: string;
  current_time_minutes?: number;
  timezone_offset_minutes?: number;
  duration_minutes?: number;
  language?: 'vi' | 'en';
}

export interface TimeSlotSuggestion {
  start_time: string;
  end_time: string;
  bucket: TimeBucketId;
  bucket_label: string;
  score: number;
  confidence: 'high' | 'medium' | 'low';
  source: 'history' | 'ai' | 'fallback';
  reason: string;
  reason_chips: ReasonChip[];
}

export interface SuggestTimeSlotResult {
  suggestions: TimeSlotSuggestion[];
  source: 'history' | 'ai' | 'fallback';
  sample_count: number;
}

export interface Interval {
  startMin: number;
  endMin: number;
}

export interface HistoricalTaskRow {
  id: string;
  title: string;
  project_id: string | null;
  status: 'todo' | 'in_progress' | 'completed' | 'overdue';
  start_date: string;
  start_time: string;
  end_time: string | null;
  completed_at: string | null;
  tag_ids: string[] | null;
}

export interface RecurringRuleRow {
  id: string;
  title: string;
  project_id: string | null;
  tag_ids: string[] | null;
  start_time: string | null;
  end_time: string | null;
  recurrence_type: string;
  days_of_week: number[] | null;
}

export function getBucketChip(
  bucketId: TimeBucketId,
  lang: 'vi' | 'en',
  isDuplicate = false
): ReasonChip {
  if (isDuplicate) {
    return {
      icon: 'clock',
      label: lang === 'en' ? 'Next open slot' : 'Khung trống kế tiếp',
    };
  }
  const bucketDef = TIME_BUCKETS.find((b) => b.id === bucketId) ?? TIME_BUCKETS[1];
  const iconMap: Record<TimeBucketId, ReasonChipIcon> = {
    early_morning: 'sunrise',
    morning: 'sun',
    noon: 'sun',
    afternoon: 'sunset',
    evening: 'moon',
  };
  return {
    icon: iconMap[bucketId],
    label: lang === 'en' ? bucketDef.labelEn : bucketDef.labelVi,
  };
}

export function parseTimeToMinutes(timeStr: string | null | undefined): number | null {
  if (!timeStr) return null;
  const parts = timeStr.split(':');
  if (parts.length < 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

export function formatMinutesToHHMM(totalMin: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMin)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getBucketForMinute(minute: number): TimeBucketDef | null {
  return TIME_BUCKETS.find((b) => minute >= b.startMin && minute < b.endMin) ?? null;
}

export function isWeekendDate(dateStr: string): boolean {
  const d = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(d.getTime())) return false;
  const dow = d.getDay();
  return dow === 0 || dow === 6;
}

export function getDayOfWeek(dateStr: string): number {
  const d = new Date(`${dateStr}T12:00:00`);
  return Number.isNaN(d.getTime()) ? 1 : d.getDay();
}

export function daysBetween(dateStrA: string, dateStrB: string): number {
  const a = new Date(`${dateStrA}T12:00:00`).getTime();
  const b = new Date(`${dateStrB}T12:00:00`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 30;
  return Math.max(0, Math.round((b - a) / 86400000));
}

export function toUserLocalDateAndMinutes(
  isoTimestamp: string,
  tzOffsetMinutes: number
): { dateStr: string; minutes: number } | null {
  const utcMs = Date.parse(isoTimestamp);
  if (Number.isNaN(utcMs)) return null;
  const local = new Date(utcMs - tzOffsetMinutes * 60000);
  const pad = (n: number) => String(n).padStart(2, '0');
  const dateStr = `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}`;
  const minutes = local.getUTCHours() * 60 + local.getUTCMinutes();
  return { dateStr, minutes };
}

export function extractKeywords(text: string): string[] {
  const stopWords = new Set([
    'của', 'và', 'với', 'cho', 'trong', 'các', 'những', 'một', 'này', 'kia', 'làm', 'việc',
    'tạo', 'task', 'công', 'ngày', 'hôm', 'nay', 'mai', 'the', 'and', 'for', 'with', 'to', 'in', 'on',
  ]);
  return text
    .toLowerCase()
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stopWords.has(w));
}

export function mergeBusyIntervals(intervals: Interval[]): Interval[] {
  if (intervals.length === 0) return [];
  const sorted = [...intervals].sort((a, b) => a.startMin - b.startMin);
  const merged: Interval[] = [{ ...sorted[0] }];
  for (let i = 1; i < sorted.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = sorted[i];
    if (curr.startMin <= prev.endMin) {
      prev.endMin = Math.max(prev.endMin, curr.endMin);
    } else {
      merged.push({ ...curr });
    }
  }
  return merged;
}

export function computeFreeSlots(
  busyIntervals: Interval[],
  dayStart = 5 * 60,
  dayEnd = 23 * 60
): Interval[] {
  const merged = mergeBusyIntervals(busyIntervals);
  const free: Interval[] = [];
  let cursor = dayStart;

  for (const busy of merged) {
    if (busy.endMin <= dayStart) continue;
    if (busy.startMin >= dayEnd) break;
    if (busy.startMin > cursor) {
      free.push({ startMin: cursor, endMin: Math.min(busy.startMin, dayEnd) });
    }
    cursor = Math.max(cursor, busy.endMin);
  }

  if (cursor < dayEnd) {
    free.push({ startMin: cursor, endMin: dayEnd });
  }
  return free.filter((s) => s.endMin - s.startMin >= 30);
}

export function findFreeSlotInBucket(
  bucket: TimeBucketDef,
  freeSlots: Interval[],
  durationMin: number,
  preferredStartMin?: number | null
): Interval | null {
  const dur = Math.max(30, Math.min(180, durationMin));
  const bucketFree: Interval[] = [];

  for (const slot of freeSlots) {
    const s = Math.max(slot.startMin, bucket.startMin);
    const e = Math.min(slot.endMin, bucket.endMin);
    if (e - s >= dur) {
      bucketFree.push({ startMin: s, endMin: e });
    }
  }

  if (bucketFree.length === 0) return null;

  const roundedTarget = Math.round((preferredStartMin ?? bucket.defaultStartMin) / 15) * 15;
  for (const slot of bucketFree) {
    if (roundedTarget >= slot.startMin && roundedTarget + dur <= slot.endMin) {
      return { startMin: roundedTarget, endMin: roundedTarget + dur };
    }
  }

  let bestSlot: Interval | null = null;
  let bestDist = Infinity;
  for (const slot of bucketFree) {
    const candidateStart =
      roundedTarget < slot.startMin
        ? slot.startMin
        : Math.max(slot.startMin, slot.endMin - dur);
    const dist = Math.abs(candidateStart - roundedTarget);
    if (dist < bestDist) {
      bestDist = dist;
      bestSlot = { startMin: candidateStart, endMin: candidateStart + dur };
    }
  }
  return bestSlot;
}

/**
 * Scores 60-day history and recurring rules to produce up to 3 habit-based suggestions.
 */
export function suggestFromHistory(params: {
  historyRows: HistoricalTaskRow[];
  recurringRows: RecurringRuleRow[];
  freeSlots: Interval[];
  tagIds: string[];
  tagNames: string[];
  projectId: string | null;
  inputKeywords: string[];
  targetIsWeekend: boolean;
  targetDow: number;
  effectiveToday: string;
  timezoneOffsetMinutes: number;
  durationMinutes: number;
  lang: 'vi' | 'en';
}): { suggestions: TimeSlotSuggestion[]; sampleCount: number } {
  const {
    historyRows,
    recurringRows,
    freeSlots,
    tagIds,
    tagNames,
    projectId,
    inputKeywords,
    targetIsWeekend,
    targetDow,
    effectiveToday,
    timezoneOffsetMinutes,
    durationMinutes,
    lang,
  } = params;

  const tagSet = new Set(tagIds);
  const bucketStats = new Map(
    TIME_BUCKETS.map((b) => [
      b.id,
      {
        score: 0,
        count: 0,
        completedCount: 0,
        weightedStartMinSum: 0,
        weightSum: 0,
        weightedDurationSum: 0,
        durationWeightSum: 0,
        matchedBy: 'keyword' as 'tag' | 'project' | 'keyword',
      },
    ])
  );

  let sampleCount = 0;

  for (const row of historyRows) {
    const startMin = parseTimeToMinutes(row.start_time);
    if (startMin === null) continue;
    const bucket = getBucketForMinute(startMin);
    if (!bucket) continue;

    const rowTags = row.tag_ids ?? [];
    const hasTagMatch = tagSet.size > 0 && rowTags.some((id) => tagSet.has(id));
    const hasProjectMatch = Boolean(projectId && row.project_id === projectId);
    const hasKeywordMatch =
      !hasTagMatch &&
      !hasProjectMatch &&
      inputKeywords.length > 0 &&
      inputKeywords.some((kw) => row.title.toLowerCase().normalize('NFC').includes(kw));

    if (!hasTagMatch && !hasProjectMatch && !hasKeywordMatch) continue;

    sampleCount++;
    const contextScore = hasTagMatch ? 3.0 : hasProjectMatch ? 2.0 : 1.5;

    let outcomeScore = 0.5;
    if (row.status === 'completed') {
      outcomeScore = 2.0;
      if (row.completed_at) {
        const localComp = toUserLocalDateAndMinutes(row.completed_at, timezoneOffsetMinutes);
        if (localComp) {
          const endMin = parseTimeToMinutes(row.end_time) ?? startMin + 60;
          const durationMin = Math.max(0, endMin - startMin);
          const toleranceMin = durationMin < 60 ? 15 : durationMin < 120 ? 30 : 45;
          if (
            localComp.dateStr === row.start_date &&
            localComp.minutes >= startMin &&
            localComp.minutes <= endMin + toleranceMin
          ) {
            outcomeScore += 1.0;
          }
        }
      }
    } else if (row.status === 'overdue') {
      outcomeScore = -2.5;
    }

    const dayTypeMultiplier = isWeekendDate(row.start_date) === targetIsWeekend ? 1.5 : 0.6;
    const ageDays = daysBetween(row.start_date, effectiveToday);
    const recencyMultiplier = ageDays <= 14 ? 1.3 : ageDays <= 30 ? 1.0 : 0.6;
    const taskScore = (contextScore + outcomeScore) * dayTypeMultiplier * recencyMultiplier;

    const stat = bucketStats.get(bucket.id)!;
    stat.score += taskScore;
    stat.count += 1;
    if (row.status === 'completed') stat.completedCount += 1;
    if (hasTagMatch) stat.matchedBy = 'tag';
    else if (hasProjectMatch && stat.matchedBy !== 'tag') stat.matchedBy = 'project';

    if (row.status !== 'overdue') {
      const w = Math.max(0.5, taskScore);
      stat.weightedStartMinSum += startMin * w;
      stat.weightSum += w;
      const endMin = parseTimeToMinutes(row.end_time);
      if (endMin !== null && endMin > startMin) {
        stat.weightedDurationSum += (endMin - startMin) * w;
        stat.durationWeightSum += w;
      }
    }
  }

  for (const rule of recurringRows) {
    const startMin = parseTimeToMinutes(rule.start_time);
    if (startMin === null) continue;
    const bucket = getBucketForMinute(startMin);
    if (!bucket) continue;

    const tagMatch = tagSet.size > 0 && (rule.tag_ids ?? []).some((id) => tagSet.has(id));
    const projMatch = Boolean(projectId && rule.project_id === projectId);
    if (!tagMatch && !projMatch) continue;

    const dowMatch =
      rule.recurrence_type === 'daily' ||
      (rule.recurrence_type === 'weekdays' && !targetIsWeekend) ||
      (Array.isArray(rule.days_of_week) && rule.days_of_week.includes(targetDow));

    if (dowMatch) {
      const stat = bucketStats.get(bucket.id)!;
      stat.score += 4.0;
      stat.count += 1;
      stat.completedCount += 1;
      sampleCount++;
    }
  }

  if (sampleCount < 3) {
    return { suggestions: [], sampleCount };
  }

  const rankedBuckets = TIME_BUCKETS.map((b) => ({
    bucket: b,
    stat: bucketStats.get(b.id)!,
  }))
    .filter((item) => item.stat.score > 0 && item.stat.count > 0)
    .sort((a, b) => b.stat.score - a.stat.score);

  const suggestions: TimeSlotSuggestion[] = [];
  const usedBuckets = new Set<TimeBucketId>();

  for (const { bucket, stat } of rankedBuckets) {
    if (suggestions.length >= 3) break;
    const avgStart = stat.weightSum > 0 ? Math.round(stat.weightedStartMinSum / stat.weightSum) : null;
    const avgDur =
      stat.durationWeightSum > 0
        ? Math.round(stat.weightedDurationSum / stat.durationWeightSum)
        : durationMinutes;

    const chosen = findFreeSlotInBucket(bucket, freeSlots, avgDur, avgStart);
    if (!chosen) continue;

    const confidence: 'high' | 'medium' | 'low' =
      stat.score >= 12 && stat.completedCount >= 2 ? 'high' : stat.score >= 5 ? 'medium' : 'low';

    const rate = stat.count > 0 ? Math.round((stat.completedCount / stat.count) * 100) : 0;
    const historyLabel =
      rate >= 50
        ? lang === 'en'
          ? `${rate}% done (${stat.count})`
          : `Hoàn thành ${rate}% (${stat.count} lần)`
        : lang === 'en'
        ? `Habit (${stat.count}×)`
        : `Thói quen (${stat.count} lần)`;

    const reasonChips: ReasonChip[] = [];
    if (stat.matchedBy === 'tag' && tagNames.length > 0) {
      reasonChips.push({ icon: 'tag', label: `#${tagNames[0]}` });
    }
    reasonChips.push({ icon: 'history', label: historyLabel });
    reasonChips.push(getBucketChip(bucket.id, lang, usedBuckets.has(bucket.id)));
    usedBuckets.add(bucket.id);

    suggestions.push({
      start_time: formatMinutesToHHMM(chosen.startMin),
      end_time: formatMinutesToHHMM(chosen.endMin),
      bucket: bucket.id,
      bucket_label: lang === 'en' ? bucket.labelEn : bucket.labelVi,
      score: Number(stat.score.toFixed(2)),
      confidence,
      source: 'history',
      reason: reasonChips.map((c) => c.label).join(' • '),
      reason_chips: reasonChips,
    });
  }

  return { suggestions, sampleCount };
}

/**
 * Deterministic fallback selecting up to 3 non-overlapping open slots by priority.
 */
export function suggestFromFallback(
  freeSlots: Interval[],
  priority: 'high' | 'medium' | 'low',
  durationMinutes: number,
  lang: 'vi' | 'en'
): TimeSlotSuggestion[] {
  const order: TimeBucketId[] =
    priority === 'high'
      ? ['morning', 'afternoon', 'noon', 'evening', 'early_morning']
      : ['noon', 'afternoon', 'evening', 'morning', 'early_morning'];

  const suggestions: TimeSlotSuggestion[] = [];
  const usedBuckets = new Set<TimeBucketId>();
  let remainingFree = [...freeSlots];

  const addSlot = (bucket: TimeBucketDef, slot: Interval) => {
    const reasonChips: ReasonChip[] = [
      { icon: 'calendar', label: lang === 'en' ? 'Open slot' : 'Đang trống lịch' },
      getBucketChip(bucket.id, lang, usedBuckets.has(bucket.id)),
    ];
    usedBuckets.add(bucket.id);

    suggestions.push({
      start_time: formatMinutesToHHMM(slot.startMin),
      end_time: formatMinutesToHHMM(slot.endMin),
      bucket: bucket.id,
      bucket_label: lang === 'en' ? bucket.labelEn : bucket.labelVi,
      score: 0,
      confidence: 'low',
      source: 'fallback',
      reason: reasonChips.map((c) => c.label).join(' • '),
      reason_chips: reasonChips,
    });

    const nextFree: Interval[] = [];
    for (const f of remainingFree) {
      if (slot.endMin <= f.startMin || slot.startMin >= f.endMin) {
        nextFree.push(f);
      } else {
        if (slot.startMin - f.startMin >= 30) {
          nextFree.push({ startMin: f.startMin, endMin: slot.startMin });
        }
        if (f.endMin - slot.endMin >= 30) {
          nextFree.push({ startMin: slot.endMin, endMin: f.endMin });
        }
      }
    }
    remainingFree = nextFree;
  };

  for (let pass = 0; pass < 2 && suggestions.length < 3; pass++) {
    for (const bId of order) {
      if (suggestions.length >= 3) break;
      const bucket = TIME_BUCKETS.find((b) => b.id === bId)!;
      const slot = findFreeSlotInBucket(bucket, remainingFree, durationMinutes);
      if (slot) addSlot(bucket, slot);
    }
  }

  return suggestions;
}
