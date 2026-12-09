import type { PoolClient } from 'pg';
import { query } from '../../config/neon.js';
import type {
  CreateRecurringInput,
  UpdateRecurringInput,
} from '../../schemas/recurring.schema.js';
import {
  advanceOccurrenceOnOrAfter,
  computeFirstOccurrence,
  computeNextOccurrence,
  getTodayDateStr,
  invalidateRecurringDueCache,
  normalizeDateStr,
  spawnTaskFromRule,
  type RecurringRuleRow,
} from './recurring.service.js';

export const RULE_SELECT_SQL = `
  SELECT
    r.id,
    r.user_id,
    r.title,
    r.description,
    r.priority,
    r.project_id,
    r.tag_ids,
    r.start_time,
    r.end_time,
    r.recurrence_type,
    r.interval_value,
    r.days_of_week,
    r.day_of_month,
    r.month_of_year,
    TO_CHAR(r.start_date, 'YYYY-MM-DD') AS start_date,
    TO_CHAR(r.end_date, 'YYYY-MM-DD') AS end_date,
    r.max_occurrences,
    r.occurrences,
    r.is_active,
    TO_CHAR(r.last_generated, 'YYYY-MM-DD') AS last_generated,
    TO_CHAR(r.next_occurrence, 'YYYY-MM-DD') AS next_occurrence,
    r.created_at,
    r.updated_at,
    CASE
      WHEN p.id IS NOT NULL THEN json_build_object('id', p.id, 'name', p.name, 'color', p.color)
      ELSE NULL
    END AS project
  FROM public.recurring_tasks r
  LEFT JOIN public.projects p ON p.id = r.project_id
`;

export class ServiceHttpError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
  }
}

export async function listRecurringRules(userId: string) {
  const result = await query(
    `${RULE_SELECT_SQL} WHERE r.user_id = $1 ORDER BY r.is_active DESC, r.created_at DESC`,
    [userId]
  );
  return result.rows;
}

export async function getRecurringRule(id: string, userId: string) {
  const result = await query(
    `${RULE_SELECT_SQL} WHERE r.id = $1 AND r.user_id = $2`,
    [id, userId]
  );
  if (result.rows.length === 0) {
    throw new ServiceHttpError(404, 'Recurring rule not found');
  }
  return result.rows[0];
}

/**
 * Inserts a recurring rule inside an open transaction and spawns today's task if immediately due.
 */
export async function createRecurringRuleInTx(
  client: PoolClient,
  userId: string,
  payload: CreateRecurringInput,
  todayStr: string
): Promise<{ rule: any; generated_task: any | null }> {
  const startDateStr = payload.start_date ?? todayStr;

  // Lock explicit recurrence anchor fields from start_date to avoid date drifting (e.g. 31st -> 28th)
  const [startY, startM, startD] = startDateStr.split('-').map(Number);
  const startDow = new Date(startY, startM - 1, startD, 12, 0, 0, 0).getDay();

  const resolvedDaysOfWeek =
    payload.recurrence_type === 'weekly'
      ? (payload.days_of_week && payload.days_of_week.length > 0 ? payload.days_of_week : [startDow])
      : (payload.days_of_week ?? null);

  const resolvedDayOfMonth =
    payload.recurrence_type === 'monthly' || payload.recurrence_type === 'yearly'
      ? (payload.day_of_month ?? startD)
      : (payload.day_of_month ?? null);

  const resolvedMonthOfYear =
    payload.recurrence_type === 'yearly'
      ? (payload.month_of_year ?? startM)
      : (payload.month_of_year ?? null);

  let firstOccurrence = payload.is_active
    ? computeFirstOccurrence({
        start_date: startDateStr,
        end_date: payload.end_date ?? null,
        recurrence_type: payload.recurrence_type,
        interval_value: payload.interval_value,
        days_of_week: resolvedDaysOfWeek,
        day_of_month: resolvedDayOfMonth,
        month_of_year: resolvedMonthOfYear,
      })
    : null;

  if (firstOccurrence && firstOccurrence < todayStr) {
    firstOccurrence = advanceOccurrenceOnOrAfter(firstOccurrence, todayStr, {
      end_date: payload.end_date ?? null,
      recurrence_type: payload.recurrence_type,
      interval_value: payload.interval_value,
      days_of_week: resolvedDaysOfWeek,
      day_of_month: resolvedDayOfMonth,
      month_of_year: resolvedMonthOfYear,
    });
  }

  const insertRes = await client.query(
    `INSERT INTO public.recurring_tasks (
      user_id, title, description, priority, project_id, tag_ids,
      start_time, end_time,
      recurrence_type, interval_value, days_of_week, day_of_month, month_of_year,
      start_date, end_date, max_occurrences,
      is_active, next_occurrence
    )
    VALUES (
      $1, $2, $3, $4::task_priority, $5, $6::uuid[],
      $7::time, $8::time,
      $9, $10, $11::integer[], $12, $13,
      $14::date, $15::date, $16,
      $17, $18::date
    )
    RETURNING *`,
    [
      userId,
      payload.title,
      payload.description ?? null,
      payload.priority,
      payload.project_id ?? null,
      payload.tag_ids ?? [],
      payload.start_time ?? null,
      payload.end_time ?? null,
      payload.recurrence_type,
      payload.interval_value,
      resolvedDaysOfWeek,
      resolvedDayOfMonth,
      resolvedMonthOfYear,
      startDateStr,
      payload.end_date ?? null,
      payload.max_occurrences ?? null,
      payload.is_active,
      firstOccurrence,
    ]
  );

  const createdRule = insertRes.rows[0] as RecurringRuleRow;
  let generatedTask: any = null;

  if (createdRule.is_active && firstOccurrence && firstOccurrence === todayStr) {
    generatedTask = await spawnTaskFromRule(createdRule, todayStr, {
      client,
      skipDuplicateCheck: true,
      skipLock: true,
    });
  }

  const refreshed = await client.query(`${RULE_SELECT_SQL} WHERE r.id = $1`, [createdRule.id]);

  return {
    rule: refreshed.rows[0],
    generated_task: generatedTask,
  };
}

/**
 * Updates a recurring rule, validates date/time bounds, recalculates next_occurrence,
 * and spawns today's task if the updated schedule makes it due today.
 */
export async function updateRecurringRule(
  id: string,
  userId: string,
  payload: UpdateRecurringInput
) {
  const existingRes = await query(
    `SELECT * FROM public.recurring_tasks WHERE id = $1 AND user_id = $2`,
    [id, userId]
  );
  if (existingRes.rows.length === 0) {
    throw new ServiceHttpError(404, 'Recurring rule not found');
  }

  const existing = existingRes.rows[0] as RecurringRuleRow;
  const todayStr = getTodayDateStr();
  const nextType = payload.recurrence_type ?? existing.recurrence_type;
  const nextInterval = payload.interval_value ?? existing.interval_value;
  const nextDaysOfWeek =
    payload.days_of_week !== undefined ? payload.days_of_week : existing.days_of_week;
  const nextDayOfMonth =
    payload.day_of_month !== undefined ? payload.day_of_month : existing.day_of_month;
  const nextMonthOfYear =
    payload.month_of_year !== undefined ? payload.month_of_year : existing.month_of_year;
  const nextStartDate = payload.start_date ?? normalizeDateStr(existing.start_date) ?? todayStr;
  const nextEndDate =
    payload.end_date !== undefined ? payload.end_date : normalizeDateStr(existing.end_date);
  const nextStartTime =
    payload.start_time !== undefined ? payload.start_time : existing.start_time;
  const nextEndTime = payload.end_time !== undefined ? payload.end_time : existing.end_time;
  const nextMaxOcc =
    payload.max_occurrences !== undefined ? payload.max_occurrences : existing.max_occurrences;

  if (nextEndDate && nextEndDate < nextStartDate) {
    throw new ServiceHttpError(400, 'end_date must be on or after start_date');
  }
  if (nextStartTime && nextEndTime && nextEndTime.slice(0, 5) < nextStartTime.slice(0, 5)) {
    throw new ServiceHttpError(400, 'end_time must be on or after start_time');
  }

  const wasExhausted = !existing.is_active && existing.next_occurrence === null;
  const extendedLimits = payload.end_date !== undefined || payload.max_occurrences !== undefined;
  let nextIsActive = payload.is_active ?? existing.is_active;
  if (wasExhausted && extendedLimits && payload.is_active === undefined) {
    const underMax = nextMaxOcc === null || existing.occurrences < nextMaxOcc;
    const beforeEnd = !nextEndDate || nextEndDate >= todayStr;
    if (underMax && beforeEnd) {
      nextIsActive = true;
    }
  }

  const scheduleChanged =
    payload.recurrence_type !== undefined ||
    payload.interval_value !== undefined ||
    payload.days_of_week !== undefined ||
    payload.day_of_month !== undefined ||
    payload.month_of_year !== undefined ||
    payload.start_date !== undefined ||
    payload.end_date !== undefined ||
    payload.max_occurrences !== undefined ||
    payload.is_active !== undefined ||
    nextIsActive !== existing.is_active;

  let nextOccurrence = normalizeDateStr(existing.next_occurrence);
  if (scheduleChanged) {
    if (!nextIsActive || (nextMaxOcc !== null && existing.occurrences >= nextMaxOcc)) {
      nextOccurrence = null;
    } else {
      const lastGen = normalizeDateStr(existing.last_generated);
      if (lastGen && lastGen >= nextStartDate) {
        nextOccurrence = computeNextOccurrence(lastGen, {
          recurrence_type: nextType,
          interval_value: nextInterval,
          days_of_week: nextDaysOfWeek,
          day_of_month: nextDayOfMonth,
          month_of_year: nextMonthOfYear,
          end_date: nextEndDate,
        });
      } else {
        const effectiveStart = nextStartDate < todayStr ? todayStr : nextStartDate;
        nextOccurrence = computeFirstOccurrence({
          start_date: effectiveStart,
          end_date: nextEndDate,
          recurrence_type: nextType,
          interval_value: nextInterval,
          days_of_week: nextDaysOfWeek,
          day_of_month: nextDayOfMonth,
          month_of_year: nextMonthOfYear,
        });
      }
      if (nextOccurrence && nextOccurrence < todayStr) {
        nextOccurrence = advanceOccurrenceOnOrAfter(nextOccurrence, todayStr, {
          recurrence_type: nextType,
          interval_value: nextInterval,
          days_of_week: nextDaysOfWeek,
          day_of_month: nextDayOfMonth,
          month_of_year: nextMonthOfYear,
          end_date: nextEndDate,
        });
      }
    }
  }

  const updateRes = await query(
    `UPDATE public.recurring_tasks
     SET title = $1,
         description = $2,
         priority = $3::task_priority,
         project_id = $4,
         tag_ids = $5::uuid[],
         start_time = $6::time,
         end_time = $7::time,
         recurrence_type = $8,
         interval_value = $9,
         days_of_week = $10::integer[],
         day_of_month = $11,
         month_of_year = $12,
         start_date = $13::date,
         end_date = $14::date,
         max_occurrences = $15,
         is_active = $16,
         next_occurrence = $17::date
     WHERE id = $18 AND user_id = $19
     RETURNING *`,
    [
      payload.title ?? existing.title,
      payload.description !== undefined ? payload.description : existing.description,
      payload.priority ?? existing.priority,
      payload.project_id !== undefined ? payload.project_id : existing.project_id,
      payload.tag_ids !== undefined ? payload.tag_ids : existing.tag_ids,
      nextStartTime,
      nextEndTime,
      nextType,
      nextInterval,
      nextDaysOfWeek,
      nextDayOfMonth,
      nextMonthOfYear,
      nextStartDate,
      nextEndDate,
      nextMaxOcc,
      nextIsActive,
      nextOccurrence,
      id,
      userId,
    ]
  );

  const updatedRule = updateRes.rows[0] as RecurringRuleRow;

  if (nextIsActive && nextOccurrence && nextOccurrence === todayStr) {
    await spawnTaskFromRule(updatedRule, todayStr);
  }

  invalidateRecurringDueCache();

  const finalRes = await query(`${RULE_SELECT_SQL} WHERE r.id = $1`, [id]);
  return finalRes.rows[0];
}

export async function toggleRecurringRule(id: string, userId: string) {
  const existingRes = await query(
    `SELECT * FROM public.recurring_tasks WHERE id = $1 AND user_id = $2`,
    [id, userId]
  );
  if (existingRes.rows.length === 0) {
    throw new ServiceHttpError(404, 'Recurring rule not found');
  }

  const existing = existingRes.rows[0] as RecurringRuleRow;
  const newActive = !existing.is_active;
  let nextOcc: string | null = null;

  if (newActive) {
    const todayStr = getTodayDateStr();
    const lastGen = normalizeDateStr(existing.last_generated);
    const startStr = normalizeDateStr(existing.start_date) ?? todayStr;
    if (lastGen && lastGen >= todayStr) {
      nextOcc = computeNextOccurrence(lastGen, existing);
    } else {
      nextOcc = computeFirstOccurrence({
        start_date: startStr < todayStr ? todayStr : startStr,
        end_date: normalizeDateStr(existing.end_date),
        recurrence_type: existing.recurrence_type,
        interval_value: existing.interval_value,
        days_of_week: existing.days_of_week,
        day_of_month: existing.day_of_month,
        month_of_year: existing.month_of_year,
      });
    }
  }

  await query(
    `UPDATE public.recurring_tasks SET is_active = $1, next_occurrence = $2::date WHERE id = $3 AND user_id = $4`,
    [newActive, nextOcc, id, userId]
  );

  invalidateRecurringDueCache();

  const refreshed = await query(`${RULE_SELECT_SQL} WHERE r.id = $1`, [id]);
  return refreshed.rows[0];
}

export async function triggerRecurringRuleNow(id: string, userId: string) {
  const todayStr = getTodayDateStr();
  const existingRes = await query(
    `SELECT * FROM public.recurring_tasks WHERE id = $1 AND user_id = $2`,
    [id, userId]
  );
  if (existingRes.rows.length === 0) {
    throw new ServiceHttpError(404, 'Recurring rule not found');
  }

  const rule = existingRes.rows[0] as RecurringRuleRow;
  if (!rule.is_active) {
    throw new ServiceHttpError(
      400,
      'Lịch định kỳ đang tạm dừng. Vui lòng bật lại trước khi tạo công việc.'
    );
  }

  const dupCheck = await query(
    `SELECT 1 FROM public.tasks WHERE recurring_rule_id = $1 AND start_date = $2::date LIMIT 1`,
    [id, todayStr]
  );
  if (dupCheck.rows.length > 0) {
    throw new ServiceHttpError(409, 'Công việc cho lịch này đã tồn tại trong ngày hôm nay rồi.');
  }

  const isDueToday = normalizeDateStr(rule.next_occurrence) === todayStr;
  const task = await spawnTaskFromRule(rule, todayStr, {
    skipDuplicateCheck: true,
    isManualTrigger: !isDueToday,
  });

  if (isDueToday) {
    invalidateRecurringDueCache();
  }

  const refreshed = await query(`${RULE_SELECT_SQL} WHERE r.id = $1`, [id]);
  return {
    rule: refreshed.rows[0],
    generated_task: task,
  };
}

export async function deleteRecurringRule(id: string, userId: string) {
  const result = await query(
    `DELETE FROM public.recurring_tasks WHERE id = $1 AND user_id = $2 RETURNING id`,
    [id, userId]
  );
  if (result.rows.length === 0) {
    throw new ServiceHttpError(404, 'Recurring rule not found');
  }
  invalidateRecurringDueCache();
}
