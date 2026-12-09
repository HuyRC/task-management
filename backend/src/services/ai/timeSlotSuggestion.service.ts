import crypto from 'crypto';
import { query } from '../../config/neon.js';
import { callGemini, callGroq } from './aiProvider.service.js';
import {
  TIME_BUCKETS,
  CATEGORY_CHIPS,
  getBucketChip,
  parseTimeToMinutes,
  formatMinutesToHHMM,
  getBucketForMinute,
  isWeekendDate,
  getDayOfWeek,
  toUserLocalDateAndMinutes,
  extractKeywords,
  computeFreeSlots,
  suggestFromHistory,
  suggestFromFallback,
  type TimeBucketId,
  type TaskCategoryId,
  type ReasonChip,
  type SuggestTimeSlotInput,
  type TimeSlotSuggestion,
  type SuggestTimeSlotResult,
  type Interval,
  type HistoricalTaskRow,
  type RecurringRuleRow,
} from './timeSlotScoring.js';

export type {
  TimeBucketId,
  TimeBucketDef,
  TaskCategoryId,
  ReasonChipIcon,
  ReasonChip,
  SuggestTimeSlotInput,
  TimeSlotSuggestion,
  SuggestTimeSlotResult,
} from './timeSlotScoring.js';
export { TIME_BUCKETS } from './timeSlotScoring.js';

interface AiSlotCacheEntry {
  suggestions: TimeSlotSuggestion[];
  timestamp: number;
}

const aiSlotCache = new Map<string, AiSlotCacheEntry>();
const AI_SLOT_CACHE_TTL_MS = 10 * 60 * 1000;
const AI_SLOT_CACHE_MAX_SIZE = 200;

/**
 * Uses AI semantic classification (with 10-min TTL cache) constrained to `freeSlots`.
 */
async function suggestFromAi(params: {
  userId: string;
  title: string;
  description: string;
  tagNames: string[];
  priority: 'high' | 'medium' | 'low';
  durationMinutes: number;
  targetDate: string;
  targetIsWeekend: boolean;
  freeSlots: Interval[];
  lang: 'vi' | 'en';
}): Promise<TimeSlotSuggestion[]> {
  const {
    userId,
    title,
    description,
    tagNames,
    priority,
    durationMinutes,
    targetDate,
    targetIsWeekend,
    freeSlots,
    lang,
  } = params;

  const freeSlotsFormatted = freeSlots.map((s) => ({
    start: formatMinutesToHHMM(s.startMin),
    end: formatMinutesToHHMM(s.endMin),
  }));

  if (
    (!title.trim() && tagNames.length === 0) ||
    freeSlotsFormatted.length === 0 ||
    (!process.env.GROQ_API_KEY && !process.env.GEMINI_API_KEY)
  ) {
    return [];
  }

  const aiCacheKey = crypto
    .createHash('md5')
    .update(
      JSON.stringify([
        userId,
        title.trim().toLowerCase(),
        description.trim().toLowerCase(),
        [...tagNames].sort(),
        priority,
        durationMinutes,
        targetIsWeekend,
        freeSlotsFormatted,
        lang,
      ])
    )
    .digest('hex');

  const cachedAi = aiSlotCache.get(aiCacheKey);
  if (cachedAi && Date.now() - cachedAi.timestamp < AI_SLOT_CACHE_TTL_MS) {
    return cachedAi.suggestions;
  }

  try {
    const prompt = `Classify the task and pick up to 3 distinct BEST time slots strictly inside the provided free slots.

TASK:
- Title: "${title.trim() || tagNames.join(', ')}"
${description.trim() ? `- Description: "${description.trim()}"` : ''}
${tagNames.length > 0 ? `- Selected tags: ${JSON.stringify(tagNames)}` : ''}
- Priority: ${priority}
- Duration: ${durationMinutes} minutes
- Date: ${targetDate} (${targetIsWeekend ? 'Weekend' : 'Weekday'})

FREE SLOTS (MUST pick strictly inside these ranges):
${JSON.stringify(freeSlotsFormatted)}

CATEGORIES (choose closest match, or "general" if neutral):
"study" | "deep_work" | "sport" | "errand" | "social" | "relax" | "general"

RULES:
1. Pick slots fitting circadian rhythm (study/deep_work -> quiet morning/noon/evening; sport -> late afternoon or early morning; errand -> daytime; social -> afternoon/evening). Spread the 3 slots across different times if free slots allow (e.g. afternoon + late afternoon + evening).
2. Each slot should be ~${durationMinutes} minutes within a free slot.
3. bucket must be one of: "early_morning" | "morning" | "noon" | "afternoon" | "evening".
4. Return JSON ONLY (no extra text): {"category":"study","suggestions":[{"start_time":"HH:MM","end_time":"HH:MM","bucket":"afternoon"}]}`;

    let raw = '';
    if (process.env.GROQ_API_KEY) {
      try {
        raw = await callGroq(prompt, { maxTokens: 256 });
      } catch {
        // fallback to Gemini
      }
    }
    if (!raw && process.env.GEMINI_API_KEY) {
      raw = await callGemini(prompt);
    }
    if (!raw) return [];

    const cleaned = raw.replace(/```json|```/gi, '').trim();
    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : cleaned) as {
      category?: TaskCategoryId;
      suggestions?: Array<{ start_time?: string; end_time?: string; bucket?: TimeBucketId }>;
    };

    const category: TaskCategoryId =
      parsed.category && parsed.category in CATEGORY_CHIPS ? parsed.category : 'general';
    const categoryChip: ReasonChip = { icon: category, label: CATEGORY_CHIPS[category][lang] };

    const validSuggestions: TimeSlotSuggestion[] = [];
    const usedBuckets = new Set<TimeBucketId>();

    for (const s of parsed.suggestions ?? []) {
      const sMin = parseTimeToMinutes(s.start_time);
      const eMin = parseTimeToMinutes(s.end_time);
      if (sMin === null || eMin === null || eMin <= sMin) continue;
      if (!freeSlots.some((f) => sMin >= f.startMin && eMin <= f.endMin)) continue;

      const bucketDef = getBucketForMinute(sMin) ?? TIME_BUCKETS[1];
      const bucketChip = getBucketChip(bucketDef.id, lang, usedBuckets.has(bucketDef.id));
      usedBuckets.add(bucketDef.id);
      const reasonChips: ReasonChip[] = [categoryChip, bucketChip];

      validSuggestions.push({
        start_time: formatMinutesToHHMM(sMin),
        end_time: formatMinutesToHHMM(eMin),
        bucket: bucketDef.id,
        bucket_label: lang === 'en' ? bucketDef.labelEn : bucketDef.labelVi,
        score: 0,
        confidence: 'medium',
        source: 'ai',
        reason: reasonChips.map((c) => c.label).join(' • '),
        reason_chips: reasonChips,
      });
    }

    const finalSuggestions = validSuggestions.slice(0, 3);
    if (finalSuggestions.length > 0) {
      if (aiSlotCache.size >= AI_SLOT_CACHE_MAX_SIZE) {
        const oldestKey = aiSlotCache.keys().next().value;
        if (oldestKey) aiSlotCache.delete(oldestKey);
      }
      aiSlotCache.set(aiCacheKey, { suggestions: finalSuggestions, timestamp: Date.now() });
    }
    return finalSuggestions;
  } catch (err) {
    console.warn('[TimeSlotSuggestion] AI fallback failed:', err instanceof Error ? err.message : err);
    return [];
  }
}

/**
 * Suggests optimal time slots using 60-day historical scoring + calendar availability,
 * falling back to AI semantic classification or deterministic open slots when needed.
 */
export async function suggestTimeSlots(input: SuggestTimeSlotInput): Promise<SuggestTimeSlotResult> {
  const {
    userId,
    exclude_task_id = null,
    title = '',
    description = '',
    priority = 'medium',
    project_id = null,
    tag_ids = [],
    tag_names = [],
    target_date,
    current_date,
    current_time_minutes,
    timezone_offset_minutes = -420,
    duration_minutes = 60,
    language = 'vi',
  } = input;

  const lang: 'vi' | 'en' = language === 'en' ? 'en' : 'vi';
  const effectiveToday =
    current_date && /^\d{4}-\d{2}-\d{2}$/.test(current_date)
      ? current_date
      : toUserLocalDateAndMinutes(new Date().toISOString(), timezone_offset_minutes)!.dateStr;

  const targetIsWeekend = isWeekendDate(target_date);
  const targetDow = getDayOfWeek(target_date);
  const inputKeywords = extractKeywords(`${title} ${description}`);
  const keywordPatterns = inputKeywords.map((kw) => `%${kw}%`);
  const hasAnyContextFilter =
    tag_ids.length > 0 || Boolean(project_id) || keywordPatterns.length > 0;

  const [busyRes, historyRes, recurringRes] = await Promise.all([
    query(
      `SELECT start_time, end_time
       FROM tasks
       WHERE user_id = $1
         AND start_date = $2::date
         AND start_time IS NOT NULL
         AND ($3::uuid IS NULL OR id <> $3::uuid)`,
      [userId, target_date, exclude_task_id]
    ),
    hasAnyContextFilter
      ? tag_ids.length > 0
        ? query(
            `SELECT
               t.id, t.title, t.project_id, t.status,
               t.start_date::text AS start_date,
               t.start_time::text AS start_time,
               t.end_time::text AS end_time,
               t.completed_at::text AS completed_at,
               COALESCE(ARRAY_AGG(tt.tag_id) FILTER (WHERE tt.tag_id IS NOT NULL), '{}') AS tag_ids
             FROM tasks t
             LEFT JOIN task_tags tt ON tt.task_id = t.id
             WHERE t.user_id = $1
               AND t.start_time IS NOT NULL
               AND t.start_date >= ($2::date - INTERVAL '60 days')
               AND t.start_date <= $2::date
               AND (
                 ($4::uuid IS NOT NULL AND t.project_id = $4::uuid)
                 OR EXISTS (SELECT 1 FROM task_tags tt2 WHERE tt2.task_id = t.id AND tt2.tag_id = ANY($3::uuid[]))
                 OR (COALESCE(array_length($5::text[], 1), 0) > 0 AND t.title ILIKE ANY($5::text[]))
               )
             GROUP BY t.id
             ORDER BY t.start_date DESC
             LIMIT 300`,
            [userId, effectiveToday, tag_ids, project_id, keywordPatterns]
          )
        : query(
            `SELECT
               t.id, t.title, t.project_id, t.status,
               t.start_date::text AS start_date,
               t.start_time::text AS start_time,
               t.end_time::text AS end_time,
               t.completed_at::text AS completed_at,
               '{}'::uuid[] AS tag_ids
             FROM tasks t
             WHERE t.user_id = $1
               AND t.start_time IS NOT NULL
               AND t.start_date >= ($2::date - INTERVAL '60 days')
               AND t.start_date <= $2::date
               AND (
                 ($3::uuid IS NOT NULL AND t.project_id = $3::uuid)
                 OR (COALESCE(array_length($4::text[], 1), 0) > 0 AND t.title ILIKE ANY($4::text[]))
               )
             ORDER BY t.start_date DESC
             LIMIT 300`,
            [userId, effectiveToday, project_id, keywordPatterns]
          )
      : Promise.resolve({ rows: [] }),
    hasAnyContextFilter
      ? query(
          `SELECT id, title, project_id, tag_ids, start_time::text AS start_time, end_time::text AS end_time,
                  recurrence_type, days_of_week
           FROM recurring_tasks
           WHERE user_id = $1 AND is_active = true AND start_time IS NOT NULL`,
          [userId]
        )
      : Promise.resolve({ rows: [] }),
  ]);

  const busyIntervals: Interval[] = [];
  for (const row of busyRes.rows) {
    const s = parseTimeToMinutes(row.start_time);
    if (s === null) continue;
    const e = parseTimeToMinutes(row.end_time) ?? s + 60;
    busyIntervals.push({ startMin: s, endMin: Math.max(s + 15, e) });
  }

  let dayStart = 5 * 60;
  if (target_date === effectiveToday && typeof current_time_minutes === 'number') {
    dayStart = Math.max(5 * 60, Math.ceil(current_time_minutes / 15) * 15);
  }
  const freeSlots = computeFreeSlots(busyIntervals, dayStart, 23 * 60);

  const historyResult = suggestFromHistory({
    historyRows: historyRes.rows as HistoricalTaskRow[],
    recurringRows: recurringRes.rows as RecurringRuleRow[],
    freeSlots,
    tagIds: tag_ids,
    tagNames: tag_names,
    projectId: project_id,
    inputKeywords,
    targetIsWeekend,
    targetDow,
    effectiveToday,
    timezoneOffsetMinutes: timezone_offset_minutes,
    durationMinutes: duration_minutes,
    lang,
  });

  if (historyResult.suggestions.length > 0) {
    return {
      suggestions: historyResult.suggestions,
      source: 'history',
      sample_count: historyResult.sampleCount,
    };
  }

  const aiSuggestions = await suggestFromAi({
    userId,
    title,
    description,
    tagNames: tag_names,
    priority,
    durationMinutes: duration_minutes,
    targetDate: target_date,
    targetIsWeekend,
    freeSlots,
    lang,
  });

  if (aiSuggestions.length > 0) {
    return {
      suggestions: aiSuggestions,
      source: 'ai',
      sample_count: historyResult.sampleCount,
    };
  }

  return {
    suggestions: suggestFromFallback(freeSlots, priority, duration_minutes, lang),
    source: 'fallback',
    sample_count: historyResult.sampleCount,
  };
}
