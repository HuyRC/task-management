import type { Response } from 'express';
import { pool } from '../config/neon.js';
import type { AuthRequest } from '../types/index.js';
import type {
  CreateRecurringBatchInput,
  CreateRecurringInput,
  UpdateRecurringInput,
} from '../schemas/recurring.schema.js';
import {
  getTodayDateStr,
  invalidateRecurringDueCache,
  processDueRecurringTasks,
} from '../services/recurring/recurring.service.js';
import {
  ServiceHttpError,
  listRecurringRules,
  getRecurringRule,
  createRecurringRuleInTx,
  updateRecurringRule,
  toggleRecurringRule,
  triggerRecurringRuleNow,
  deleteRecurringRule,
} from '../services/recurring/recurringRule.service.js';

function handleControllerError(res: Response, error: unknown): void {
  if (error instanceof ServiceHttpError) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  throw error;
}

/**
 * GET /api/recurring-tasks
 * Lists all recurring task rules for the authenticated user.
 */
export async function getRecurringTasks(req: AuthRequest, res: Response): Promise<void> {
  try {
    const rows = await listRecurringRules(req.user.id);
    res.json(rows);
  } catch (error) {
    handleControllerError(res, error);
  }
}

/**
 * GET /api/recurring-tasks/:id
 * Retrieves a single recurring task rule by ID.
 */
export async function getRecurringTaskById(req: AuthRequest, res: Response): Promise<void> {
  try {
    const rule = await getRecurringRule(String(req.params.id), req.user.id);
    res.json(rule);
  } catch (error) {
    handleControllerError(res, error);
  }
}

/**
 * POST /api/recurring-tasks
 * Creates a new recurring task rule. If active and due today, spawns the first task immediately.
 */
export async function createRecurringTask(req: AuthRequest, res: Response): Promise<void> {
  const userId = req.user.id;
  const payload = req.body as CreateRecurringInput;
  const todayStr = getTodayDateStr();

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await createRecurringRuleInTx(client, userId, payload, todayStr);
    await client.query('COMMIT');
    invalidateRecurringDueCache();
    res.status(201).json(result);
  } catch (error) {
    await client.query('ROLLBACK');
    handleControllerError(res, error);
  } finally {
    client.release();
  }
}

/**
 * POST /api/recurring-tasks/batch
 * Creates multiple recurring task rules in a single DB transaction.
 */
export async function createRecurringTasksBatch(req: AuthRequest, res: Response): Promise<void> {
  const userId = req.user.id;
  const { rules } = req.body as CreateRecurringBatchInput;
  const todayStr = getTodayDateStr();

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const results: { rule: any; generated_task: any | null }[] = [];
    for (const rulePayload of rules) {
      results.push(await createRecurringRuleInTx(client, userId, rulePayload, todayStr));
    }
    await client.query('COMMIT');
    invalidateRecurringDueCache();
    res.status(201).json(results);
  } catch (error) {
    await client.query('ROLLBACK');
    handleControllerError(res, error);
  } finally {
    client.release();
  }
}

/**
 * PATCH /api/recurring-tasks/:id
 * Updates a recurring rule and recalculates next_occurrence if schedule fields change.
 */
export async function updateRecurringTask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const updated = await updateRecurringRule(
      String(req.params.id),
      req.user.id,
      req.body as UpdateRecurringInput
    );
    res.json(updated);
  } catch (error) {
    handleControllerError(res, error);
  }
}

/**
 * PATCH /api/recurring-tasks/:id/toggle
 * Quickly pauses or resumes a recurring rule.
 */
export async function toggleRecurringTask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const updated = await toggleRecurringRule(String(req.params.id), req.user.id);
    res.json(updated);
  } catch (error) {
    handleControllerError(res, error);
  }
}

/**
 * POST /api/recurring-tasks/:id/trigger
 * Manually generates one task instance immediately for today from the rule.
 */
export async function triggerRecurringTaskNow(req: AuthRequest, res: Response): Promise<void> {
  try {
    const result = await triggerRecurringRuleNow(String(req.params.id), req.user.id);
    res.status(201).json(result);
  } catch (error) {
    handleControllerError(res, error);
  }
}

/**
 * DELETE /api/recurring-tasks/:id
 * Deletes a recurring rule (already-generated tasks remain intact).
 */
export async function deleteRecurringTask(req: AuthRequest, res: Response): Promise<void> {
  try {
    await deleteRecurringRule(String(req.params.id), req.user.id);
    res.status(204).send();
  } catch (error) {
    handleControllerError(res, error);
  }
}

/**
 * POST /api/recurring-tasks/simulate
 * Dev-only endpoint: simulates the recurring cron running on a specific YYYY-MM-DD date.
 */
export async function simulateRecurringCron(req: AuthRequest, res: Response): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    res.status(403).json({ error: 'Simulation endpoint is disabled in production' });
    return;
  }

  const rawDate = typeof req.body?.date === 'string' ? req.body.date.slice(0, 10) : '';
  const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : getTodayDateStr();

  try {
    const spawnedCount = await processDueRecurringTasks(targetDate);
    res.json({ simulated_date: targetDate, spawned_count: spawnedCount });
  } catch (error) {
    handleControllerError(res, error);
  }
}
