import type { PoolClient } from 'pg';
import { pool, query } from '../../config/neon.js';

export type RecurrenceType = 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly';

export interface RecurringRuleRow {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  priority: 'high' | 'medium' | 'low';
  project_id: string | null;
  tag_ids: string[];
  start_time: string | null;
  end_time: string | null;
  recurrence_type: RecurrenceType;
  interval_value: number;
  days_of_week: number[] | null;
  day_of_month: number | null;
  month_of_year: number | null;
  start_date: string | Date;
  end_date: string | Date | null;
  max_occurrences: number | null;
  occurrences: number;
  is_active: boolean;
  last_generated: string | Date | null;
  next_occurrence: string | Date | null;
}

export function formatDateStr(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function normalizeDateStr(val: string | Date | null | undefined): string | null {
  if (!val) return null;
  if (val instanceof Date) return formatDateStr(val);
  return String(val).slice(0, 10);
}

export function getTodayDateStr(): string {
  const tz = process.env.APP_TIMEZONE || 'Asia/Ho_Chi_Minh';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

function daysInMonth(year: number, monthIndex0: number): number {
  return new Date(year, monthIndex0 + 1, 0).getDate();
}

function addDays(dateStr: string, days: number): string {
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() + days);
  return formatDateStr(d);
}

/**
 * Computes the first valid occurrence date >= startDateStr for a recurring rule.
 */
export function computeFirstOccurrence(rule: {
  start_date: string;
  end_date?: string | null;
  recurrence_type: RecurrenceType;
  interval_value?: number;
  days_of_week?: number[] | null;
  day_of_month?: number | null;
  month_of_year?: number | null;
}): string | null {
  const start = parseLocalDate(rule.start_date);
  const endStr = rule.end_date ? rule.end_date.slice(0, 10) : null;
  let candidate: string;

  switch (rule.recurrence_type) {
    case 'daily': {
      candidate = formatDateStr(start);
      break;
    }

    case 'weekdays': {
      const d = new Date(start);
      while (d.getDay() === 0 || d.getDay() === 6) {
        d.setDate(d.getDate() + 1);
      }
      candidate = formatDateStr(d);
      break;
    }

    case 'weekly': {
      const days = (rule.days_of_week && rule.days_of_week.length > 0)
        ? [...new Set(rule.days_of_week)].sort((a, b) => a - b)
        : [start.getDay()];
      const d = new Date(start);
      for (let i = 0; i < 7; i++) {
        if (days.includes(d.getDay())) break;
        d.setDate(d.getDate() + 1);
      }
      candidate = formatDateStr(d);
      break;
    }

    case 'monthly': {
      const targetDay = rule.day_of_month ?? start.getDate();
      let y = start.getFullYear();
      let m = start.getMonth();
      let clamped = Math.min(targetDay, daysInMonth(y, m));
      let d = new Date(y, m, clamped, 12, 0, 0, 0);
      if (formatDateStr(d) < rule.start_date.slice(0, 10)) {
        m += 1;
        if (m > 11) {
          m = 0;
          y += 1;
        }
        clamped = Math.min(targetDay, daysInMonth(y, m));
        d = new Date(y, m, clamped, 12, 0, 0, 0);
      }
      candidate = formatDateStr(d);
      break;
    }

    case 'yearly': {
      const targetMonth0 = (rule.month_of_year ?? (start.getMonth() + 1)) - 1;
      const targetDay = rule.day_of_month ?? start.getDate();
      let y = start.getFullYear();
      let clamped = Math.min(targetDay, daysInMonth(y, targetMonth0));
      let d = new Date(y, targetMonth0, clamped, 12, 0, 0, 0);
      if (formatDateStr(d) < rule.start_date.slice(0, 10)) {
        y += 1;
        clamped = Math.min(targetDay, daysInMonth(y, targetMonth0));
        d = new Date(y, targetMonth0, clamped, 12, 0, 0, 0);
      }
      candidate = formatDateStr(d);
      break;
    }
  }

  if (endStr && candidate > endStr) {
    return null;
  }
  return candidate;
}

/**
 * Computes the next occurrence date strictly AFTER fromDateStr.
 */
export function computeNextOccurrence(
  fromDateStr: string,
  rule: {
    end_date?: string | Date | null;
    recurrence_type: RecurrenceType;
    interval_value?: number;
    days_of_week?: number[] | null;
    day_of_month?: number | null;
    month_of_year?: number | null;
  }
): string | null {
  const from = parseLocalDate(fromDateStr);
  const interval = Math.max(1, rule.interval_value ?? 1);
  const endStr = normalizeDateStr(rule.end_date);
  let nextStr: string;

  switch (rule.recurrence_type) {
    case 'daily': {
      nextStr = addDays(fromDateStr, interval);
      break;
    }

    case 'weekdays': {
      const d = new Date(from);
      d.setDate(d.getDate() + 1);
      while (d.getDay() === 0 || d.getDay() === 6) {
        d.setDate(d.getDate() + 1);
      }
      nextStr = formatDateStr(d);
      break;
    }

    case 'weekly': {
      const days = (rule.days_of_week && rule.days_of_week.length > 0)
        ? [...new Set(rule.days_of_week)].sort((a, b) => a - b)
        : [from.getDay()];
      const currentDow = from.getDay();
      const laterInWeek = days.find((dow) => dow > currentDow);

      if (laterInWeek !== undefined) {
        nextStr = addDays(fromDateStr, laterInWeek - currentDow);
      } else {
        // Jump to the first selected day in (currentWeek + interval weeks)
        const daysToSunday = 7 - currentDow;
        const offsetWeeks = (interval - 1) * 7;
        nextStr = addDays(fromDateStr, daysToSunday + offsetWeeks + days[0]);
      }
      break;
    }

    case 'monthly': {
      const targetDay = rule.day_of_month ?? from.getDate();
      const totalMonths = from.getFullYear() * 12 + from.getMonth() + interval;
      const y = Math.floor(totalMonths / 12);
      const m = totalMonths % 12;
      const clamped = Math.min(targetDay, daysInMonth(y, m));
      nextStr = formatDateStr(new Date(y, m, clamped, 12, 0, 0, 0));
      break;
    }

    case 'yearly': {
      const targetMonth0 = (rule.month_of_year ?? (from.getMonth() + 1)) - 1;
      const targetDay = rule.day_of_month ?? from.getDate();
      const y = from.getFullYear() + interval;
      const clamped = Math.min(targetDay, daysInMonth(y, targetMonth0));
      nextStr = formatDateStr(new Date(y, targetMonth0, clamped, 12, 0, 0, 0));
      break;
    }
  }

  if (endStr && nextStr > endStr) {
    return null;
  }
  return nextStr;
}

/**
 * Advances a candidate occurrence date forward until it is >= minDateStr,
 * preserving the rule's recurrence cadence. Returns null if it exceeds end_date.
 */
export function advanceOccurrenceOnOrAfter(
  candidateStr: string,
  minDateStr: string,
  rule: {
    end_date?: string | Date | null;
    recurrence_type: RecurrenceType;
    interval_value?: number;
    days_of_week?: number[] | null;
    day_of_month?: number | null;
    month_of_year?: number | null;
  }
): string | null {
  let current: string | null = candidateStr.slice(0, 10);
  let guard = 0;
  while (current && current < minDateStr && guard < 2000) {
    current = computeNextOccurrence(current, rule);
    guard++;
  }
  return current;
}

// In-memory cache of the earliest active next_occurrence to avoid waking Neon DB every 15m when nothing is due
let cachedEarliestDueDate: string | null | undefined = undefined;

export function invalidateRecurringDueCache(): void {
  cachedEarliestDueDate = undefined;
}

/**
 * Atomically spawns one task instance for `targetDateStr` from a recurring rule,
 * updates rule counters/next_occurrence, and inserts an in-app notification.
 */
export async function spawnTaskFromRule(
  rule: RecurringRuleRow,
  targetDateStr: string,
  options: {
    skipDuplicateCheck?: boolean;
    skipLock?: boolean;
    isManualTrigger?: boolean;
    minimalReturn?: boolean;
    client?: PoolClient;
  } = {}
): Promise<any | null> {
  const ownsClient = !options.client;
  const client = options.client ?? (await pool.connect());
  try {
    if (ownsClient) {
      await client.query('BEGIN');
    }

    let currentRule: RecurringRuleRow | undefined = rule;
    if (!options.skipLock) {
      // Lock the rule row to prevent concurrent duplicate generation
      const lockRes = await client.query<RecurringRuleRow>(
        `SELECT * FROM public.recurring_tasks WHERE id = $1 FOR UPDATE`,
        [rule.id]
      );
      currentRule = lockRes.rows[0];
      if (!currentRule) {
        if (ownsClient) await client.query('ROLLBACK');
        return null;
      }
    }

    if (!options.skipDuplicateCheck) {
      const lastGen = normalizeDateStr(currentRule.last_generated);
      if (lastGen && lastGen >= targetDateStr) {
        if (ownsClient) await client.query('ROLLBACK');
        return null;
      }

      const dupCheck = await client.query(
        `SELECT 1 FROM public.tasks WHERE recurring_rule_id = $1 AND start_date = $2 LIMIT 1`,
        [currentRule.id, targetDateStr]
      );
      if (dupCheck.rows.length > 0) {
        if (ownsClient) await client.query('ROLLBACK');
        return null;
      }
    }

    // Filter out any tag IDs that were deleted after the rule was created to prevent FK violations
    const rawTagIds = Array.isArray(currentRule.tag_ids) ? currentRule.tag_ids : [];
    let validTagIds: string[] = [];
    if (rawTagIds.length > 0) {
      const validTagsRes = await client.query<{ id: string }>(
        `SELECT id FROM public.tags WHERE id = ANY($1::uuid[]) AND user_id = $2`,
        [rawTagIds, currentRule.user_id]
      );
      validTagIds = validTagsRes.rows.map((r) => r.id);

      // Clean stale tag IDs on the rule itself
      if (validTagIds.length !== rawTagIds.length) {
        await client.query(
          `UPDATE public.recurring_tasks SET tag_ids = $1::uuid[] WHERE id = $2`,
          [validTagIds, currentRule.id]
        );
      }
    }

    // Insert task directly with recurring_rule_id (avoids extra UPDATE round-trip and unnecessary JSON join for cron)
    const insertTaskRes = await client.query<{ id: string }>(
      `INSERT INTO public.tasks (
        user_id, title, description, status, priority,
        start_date, due_date, project_id, start_time, end_time, recurring_rule_id
      )
      VALUES ($1, $2, $3, 'todo'::task_status, $4::task_priority, $5::date, $6::date, $7, $8::time, $9::time, $10)
      RETURNING id`,
      [
        currentRule.user_id,
        currentRule.title,
        currentRule.description,
        currentRule.priority,
        targetDateStr,
        targetDateStr,
        currentRule.project_id,
        currentRule.start_time,
        currentRule.end_time,
        currentRule.id,
      ]
    );

    const createdTaskId = insertTaskRes.rows[0]?.id;
    let createdTask: any = createdTaskId ? { id: createdTaskId, recurring_rule_id: currentRule.id } : null;

    if (createdTaskId) {
      if (validTagIds.length > 0) {
        await client.query(
          `INSERT INTO public.task_tags (task_id, tag_id)
           SELECT $1, UNNEST($2::uuid[])
           ON CONFLICT DO NOTHING`,
          [createdTaskId, validTagIds]
        );
      }

      if (!options.minimalReturn) {
        const taskJsonRes = await client.query(
          `SELECT public._get_task_with_tags($1::uuid) AS task`,
          [createdTaskId]
        );
        createdTask = taskJsonRes.rows[0]?.task ?? createdTask;
      }

      // In-app notification for newly spawned recurring task
      await client.query(
        `INSERT INTO public.notifications (user_id, task_id, type, title, body)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          currentRule.user_id,
          createdTaskId,
          'recurring_generated',
          '🔁 Công việc định kỳ mới',
          `"${currentRule.title}" đã được tự động tạo cho ngày ${targetDateStr}`,
        ]
      );
    }

    // Manual trigger generates an ad-hoc task without disrupting the scheduled next_occurrence
    if (!options.isManualTrigger) {
      const newOccurrences = (currentRule.occurrences ?? 0) + 1;
      const reachedMax =
        currentRule.max_occurrences !== null &&
        currentRule.max_occurrences !== undefined &&
        newOccurrences >= currentRule.max_occurrences;

      let nextOcc: string | null = null;
      let nextActive = currentRule.is_active;

      if (reachedMax) {
        nextActive = false;
      } else {
        nextOcc = computeNextOccurrence(targetDateStr, currentRule);
        if (!nextOcc) {
          nextActive = false;
        }
      }

      await client.query(
        `UPDATE public.recurring_tasks
         SET occurrences = $1,
             last_generated = $2,
             next_occurrence = $3,
             is_active = $4
         WHERE id = $5`,
        [newOccurrences, targetDateStr, nextOcc, nextActive, currentRule.id]
      );
    }

    if (ownsClient) {
      await client.query('COMMIT');
    }
    return createdTask;
  } catch (err) {
    if (ownsClient) {
      await client.query('ROLLBACK');
    }
    throw err;
  } finally {
    if (ownsClient) {
      client.release();
    }
  }
}

/**
 * Scans all active recurring rules due today or earlier and generates tasks for today.
 */
export async function processDueRecurringTasks(simulatedTodayStr?: string): Promise<number> {
  const isSimulated = Boolean(simulatedTodayStr && /^\d{4}-\d{2}-\d{2}$/.test(simulatedTodayStr));
  const todayStr = isSimulated ? simulatedTodayStr! : getTodayDateStr();

  if (!isSimulated && cachedEarliestDueDate !== undefined) {
    if (cachedEarliestDueDate === null || todayStr < cachedEarliestDueDate) {
      return 0;
    }
  }

  try {
    const dueRes = await query(
      `SELECT * FROM public.recurring_tasks
       WHERE is_active = true
         AND next_occurrence IS NOT NULL
         AND next_occurrence <= $1::date`,
      [todayStr]
    );

    let spawnedCount = 0;
    if (dueRes.rows.length > 0) {
      const rules = dueRes.rows as RecurringRuleRow[];
      const BATCH_SIZE = 5;

      for (let i = 0; i < rules.length; i += BATCH_SIZE) {
        const batch = rules.slice(i, i + BATCH_SIZE);
        const results = await Promise.all(
          batch.map(async (rule) => {
            try {
              const endStr = normalizeDateStr(rule.end_date);
              if (endStr && todayStr > endStr) {
                await query(
                  `UPDATE public.recurring_tasks SET is_active = false, next_occurrence = null WHERE id = $1`,
                  [rule.id]
                );
                return 0;
              }

              const nextOccStr = normalizeDateStr(rule.next_occurrence);
              if (nextOccStr && nextOccStr < todayStr) {
                const aligned = advanceOccurrenceOnOrAfter(nextOccStr, todayStr, rule);
                if (!aligned) {
                  await query(
                    `UPDATE public.recurring_tasks SET is_active = false, next_occurrence = null WHERE id = $1`,
                    [rule.id]
                  );
                  return 0;
                }
                if (aligned > todayStr) {
                  await query(
                    `UPDATE public.recurring_tasks SET next_occurrence = $1::date WHERE id = $2`,
                    [aligned, rule.id]
                  );
                  return 0;
                }
              }

              const task = await spawnTaskFromRule(rule, todayStr, { minimalReturn: true });
              return task ? 1 : 0;
            } catch (ruleErr: any) {
              console.error(`[Recurring Cron] Failed rule ${rule.id}:`, ruleErr?.message ?? ruleErr);
              return 0;
            }
          })
        );
        spawnedCount += results.reduce<number>((sum, n) => sum + n, 0);
      }
    }

    if (!isSimulated) {
      const nextMinRes = await query(
        `SELECT TO_CHAR(MIN(next_occurrence), 'YYYY-MM-DD') AS min_date
         FROM public.recurring_tasks
         WHERE is_active = true AND next_occurrence IS NOT NULL`
      );
      cachedEarliestDueDate = (nextMinRes.rows[0]?.min_date as string | null) ?? null;
    }

    if (spawnedCount > 0) {
      console.log(`🔁 [Recurring Cron] Auto-generated ${spawnedCount} recurring task(s) for ${todayStr}`);
    }
    return spawnedCount;
  } catch (err: any) {
    console.error('[Recurring Cron] Error in processDueRecurringTasks:', err?.message ?? err);
    return 0;
  }
}
