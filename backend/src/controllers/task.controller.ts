import type { Response } from 'express';
import { pool, query } from '../config/neon.js';
import { respondWithInternalError } from '../middleware/errorHandler.js';
import type { AuthRequest } from '../types/index.js';
import type { CreateTaskInput, CreateTasksBatchInput, UpdateTaskInput } from '../schemas/task.schema.js';

/**
 * Returns ISO week label (e.g. "2026-W42") for a given Date.
 */
function isoWeekLabel(date: Date): string {
  if (isNaN(date.getTime())) return '';
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

/** Morning 05–12, afternoon 12–17, evening 17–21, otherwise night. */
function timeOfDayBucket(startTime: unknown): 'morning' | 'afternoon' | 'evening' | 'night' | null {
  if (startTime == null || startTime === '') return null;
  const match = String(startTime).match(/(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const hour = Number(match[1]);
  if (Number.isNaN(hour)) return null;
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}

function asDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
  const raw = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const date = new Date(`${raw}T12:00:00`);
    return isNaN(date.getTime()) ? null : date;
  }
  const date = new Date(raw);
  return isNaN(date.getTime()) ? null : date;
}

const TASK_SELECT_SQL = `
  SELECT 
    t.*,
    CASE 
      WHEN p.id IS NOT NULL THEN json_build_object('id', p.id, 'name', p.name, 'color', p.color)
      ELSE NULL 
    END AS project,
    COALESCE(
      (
        SELECT json_agg(
          json_build_object(
            'tag_id', tt.tag_id,
            'tags', json_build_object('id', tg.id, 'name', tg.name, 'color', tg.color)
          )
        )
        FROM task_tags tt
        JOIN tags tg ON tg.id = tt.tag_id
        WHERE tt.task_id = t.id
      ),
      '[]'::json
    ) AS task_tags,
    (
      SELECT COUNT(*)::int
      FROM attachments a
      WHERE a.task_id = t.id AND a.user_id = t.user_id
    ) AS attachment_count
  FROM tasks t
  LEFT JOIN projects p ON p.id = t.project_id
`;

/**
 * Lists tasks for the authenticated user, supporting optional pagination.
 */
export async function getTasks(req: AuthRequest, res: Response): Promise<void> {
  const userId = req.user.id;
  const pageQuery = req.query.page ? parseInt(req.query.page as string, 10) : undefined;
  const limitQuery = req.query.limit ? parseInt(req.query.limit as string, 10) : undefined;

  try {
    if (pageQuery !== undefined && limitQuery !== undefined && pageQuery > 0 && limitQuery > 0) {
      const offset = (pageQuery - 1) * limitQuery;

      const countResult = await query(
        `SELECT COUNT(*)::int AS total FROM tasks WHERE user_id = $1`,
        [userId]
      );
      const total = countResult.rows[0]?.total ?? 0;

      const dataResult = await query(
        `${TASK_SELECT_SQL} WHERE t.user_id = $1 ORDER BY t.created_at DESC LIMIT $2 OFFSET $3`,
        [userId, limitQuery, offset]
      );

      res.json({
        tasks: dataResult.rows,
        pagination: {
          page: pageQuery,
          limit: limitQuery,
          total,
          totalPages: Math.ceil(total / limitQuery),
          hasMore: offset + limitQuery < total,
        },
      });
      return;
    }

    const result = await query(
      `${TASK_SELECT_SQL} WHERE t.user_id = $1 ORDER BY t.created_at DESC`,
      [userId]
    );

    res.json(result.rows);
  } catch (error) {
    respondWithInternalError(error, req, res);
  }
}

/**
 * Retrieves a single task by ID with relations.
 */
export async function getTaskById(req: AuthRequest, res: Response): Promise<void> {
  const userId = req.user.id;
  const { id } = req.params;

  try {
    const result = await query(
      `${TASK_SELECT_SQL} WHERE t.id = $1 AND t.user_id = $2`,
      [id, userId]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    res.json(result.rows[0]);
  } catch (error: any) {
    throw error;
  }
}

/**
 * Creates a task and atomically associates tags via Postgres RPC.
 */
export async function createTask(req: AuthRequest, res: Response): Promise<void> {
  const userId = req.user.id;
  const { tag_ids, ...taskPayload } = req.body as CreateTaskInput;

  try {
    const rpcSql = `
      SELECT public.create_task_with_tags(
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11
      ) AS data
    `;
    const values = [
      userId,
      taskPayload.title,
      taskPayload.description ?? null,
      taskPayload.status ?? 'todo',
      taskPayload.priority ?? 'medium',
      taskPayload.start_date ?? null,
      taskPayload.due_date ?? null,
      taskPayload.project_id ?? null,
      tag_ids && tag_ids.length > 0 ? tag_ids : null,
      taskPayload.start_time ?? null,
      taskPayload.end_time ?? null,
    ];

    const result = await query(rpcSql, values);
    res.status(201).json(result.rows[0]?.data);
  } catch (error: any) {
    throw error;
  }
}

/**
 * Creates multiple tasks in a single DB transaction using Postgres RPC.
 */
export async function createTasksBatch(req: AuthRequest, res: Response): Promise<void> {
  const userId = req.user.id;
  const { tasks } = req.body as CreateTasksBatchInput;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const rpcSql = `
      SELECT public.create_task_with_tags(
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11
      ) AS data
    `;
    const created: any[] = [];
    const baseMs = Date.now();
    // Assign later timestamps to earlier inputs so newest-first lists preserve batch order.
    for (let i = tasks.length - 1; i >= 0; i--) {
      const { tag_ids, ...taskPayload } = tasks[i];
      const values = [
        userId,
        taskPayload.title,
        taskPayload.description ?? null,
        taskPayload.status ?? 'todo',
        taskPayload.priority ?? 'medium',
        taskPayload.start_date ?? null,
        taskPayload.due_date ?? null,
        taskPayload.project_id ?? null,
        tag_ids && tag_ids.length > 0 ? tag_ids : null,
        taskPayload.start_time ?? null,
        taskPayload.end_time ?? null,
      ];
      const result = await client.query(rpcSql, values);
      const taskRow = result.rows[0]?.data;
      if (taskRow) {
        if (tasks.length > 1 && taskRow.id) {
          const orderedTs = new Date(baseMs + (tasks.length - 1 - i)).toISOString();
          await client.query(`UPDATE public.tasks SET created_at = $1 WHERE id = $2`, [orderedTs, taskRow.id]);
          taskRow.created_at = orderedTs;
        }
        created.unshift(taskRow);
      }
    }
    await client.query('COMMIT');
    res.status(201).json(created);
  } catch (error: any) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Updates task fields and atomically synchronizes tag associations via Postgres RPC.
 */
export async function updateTask(req: AuthRequest, res: Response): Promise<void> {
  const userId = req.user.id;
  const { id } = req.params;
  const { tag_ids, ...taskPayload } = req.body as UpdateTaskInput;

  try {
    const rpcSql = `
      SELECT public.update_task_with_tags(
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16
      ) AS data
    `;
    const values = [
      id,
      userId,
      taskPayload.title ?? null,
      taskPayload.description ?? null,
      taskPayload.status ?? null,
      taskPayload.priority ?? null,
      taskPayload.start_date ?? null,
      taskPayload.due_date === null ? null : (taskPayload.due_date ?? null),
      taskPayload.project_id === null ? null : (taskPayload.project_id ?? null),
      tag_ids !== undefined ? tag_ids : null,
      taskPayload.due_date === null,
      taskPayload.project_id === null,
      taskPayload.start_time === null ? null : (taskPayload.start_time ?? null),
      taskPayload.end_time === null ? null : (taskPayload.end_time ?? null),
      taskPayload.start_time === null,
      taskPayload.end_time === null,
    ];

    const result = await query(rpcSql, values);
    res.json(result.rows[0]?.data);
  } catch (error: any) {
    if (error.code === 'P0404' || error.message?.includes('P0404')) {
      res.status(404).json({ error: 'Task not found or access denied' });
      return;
    }
    throw error;
  }
}

/**
 * Deletes a task by ID.
 */
export async function deleteTask(req: AuthRequest, res: Response): Promise<void> {
  const userId = req.user.id;
  const { id } = req.params;

  try {
    const result = await query(
      `DELETE FROM tasks WHERE id = $1 AND user_id = $2`,
      [id, userId]
    );

    if ((result.rowCount ?? 0) === 0) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }

    res.status(204).send();
  } catch (error: any) {
    throw error;
  }
}

/**
 * Computes dashboard metrics from tasks, projects, tags, and recurring rules.
 */
export async function getAnalytics(req: AuthRequest, res: Response): Promise<void> {
  const userId = req.user.id;

  try {
    const [taskResult, projectResult, tagResult, ruleResult] = await Promise.all([
      query(
        `SELECT status, priority, due_date, completed_at, start_date,
                start_time, project_id, recurring_rule_id
         FROM tasks
         WHERE user_id = $1`,
        [userId],
      ),
      query(
        `SELECT id, name, color, status, is_archived
         FROM projects
         WHERE user_id = $1`,
        [userId],
      ),
      query(
        `SELECT tg.id, tg.name, tg.color,
                COUNT(t.id)::int AS total,
                COUNT(t.id) FILTER (WHERE t.status = 'completed')::int AS completed
         FROM tags tg
         LEFT JOIN task_tags tt ON tt.tag_id = tg.id
         LEFT JOIN tasks t ON t.id = tt.task_id
         WHERE tg.user_id = $1
         GROUP BY tg.id, tg.name, tg.color
         ORDER BY COUNT(t.id) DESC, tg.name ASC`,
        [userId],
      ),
      query(
        `SELECT id, title, recurrence_type, interval_value, days_of_week,
                day_of_month, month_of_year, start_time, start_date, next_occurrence
         FROM recurring_tasks
         WHERE user_id = $1 AND is_active = true
         ORDER BY next_occurrence ASC NULLS LAST, created_at DESC`,
        [userId],
      ),
    ]);
    const tasks = taskResult.rows;

    const statusCounts: Record<string, number> = { todo: 0, in_progress: 0, completed: 0, overdue: 0 };
    for (const t of tasks) {
      if (t.status in statusCounts) statusCounts[t.status]++;
    }
    const statusDistribution = Object.entries(statusCounts).map(([status, count]) => ({ status, count }));

    const now = new Date();
    const weekLabels: string[] = [];
    for (let i = 7; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i * 7);
      weekLabels.push(isoWeekLabel(d));
    }
    const currentWeekLabel = weekLabels[weekLabels.length - 1];

    const weekMap: Record<string, { total: number; completed: number; overdue: number }> = {};
    const throughputMap: Record<string, number> = {};
    for (const wl of weekLabels) {
      weekMap[wl] = { total: 0, completed: 0, overdue: 0 };
      throughputMap[wl] = 0;
    }

    const priorityCounts: Record<string, { open: number; completed: number; overdue: number }> = {
      high: { open: 0, completed: 0, overdue: 0 },
      medium: { open: 0, completed: 0, overdue: 0 },
      low: { open: 0, completed: 0, overdue: 0 },
    };
    const timeCounts: Record<string, number> = { morning: 0, afternoon: 0, evening: 0, night: 0 };
    let recurringTotal = 0;
    let recurringCompleted = 0;
    let oneOffTotal = 0;
    let oneOffCompleted = 0;

    type ProjectWorkload = {
      id: string | null;
      name: string | null;
      color: string | null;
      status: string | null;
      is_archived: boolean;
      total: number;
      todo: number;
      in_progress: number;
      completed: number;
      overdue: number;
    };
    const projectMap = new Map<string, ProjectWorkload>();
    for (const project of projectResult.rows) {
      projectMap.set(project.id, {
        id: project.id,
        name: project.name,
        color: project.color,
        status: project.status,
        is_archived: Boolean(project.is_archived),
        total: 0,
        todo: 0,
        in_progress: 0,
        completed: 0,
        overdue: 0,
      });
    }
    const unassigned: ProjectWorkload = {
      id: null,
      name: null,
      color: null,
      status: null,
      is_archived: false,
      total: 0,
      todo: 0,
      in_progress: 0,
      completed: 0,
      overdue: 0,
    };

    for (const t of tasks) {
      const priority = t.priority in priorityCounts ? t.priority : 'medium';
      if (t.status === 'completed') priorityCounts[priority].completed++;
      else if (t.status === 'overdue') priorityCounts[priority].overdue++;
      else priorityCounts[priority].open++;

      const bucket = timeOfDayBucket(t.start_time);
      if (bucket) timeCounts[bucket]++;

      if (t.recurring_rule_id) {
        recurringTotal++;
        if (t.status === 'completed') recurringCompleted++;
      } else {
        oneOffTotal++;
        if (t.status === 'completed') oneOffCompleted++;
      }

      const workload = t.project_id && projectMap.has(t.project_id)
        ? projectMap.get(t.project_id)!
        : unassigned;
      workload.total++;
      if (t.status === 'todo') workload.todo++;
      else if (t.status === 'in_progress') workload.in_progress++;
      else if (t.status === 'completed') workload.completed++;
      else if (t.status === 'overdue') workload.overdue++;

      if (t.status === 'completed' && t.completed_at) {
        const completedDate = asDate(t.completed_at);
        const doneWeek = completedDate ? isoWeekLabel(completedDate) : '';
        if (doneWeek && doneWeek in throughputMap) throughputMap[doneWeek]++;
      }

      if (!t.due_date) continue;
      const dueDate = asDate(t.due_date);
      if (!dueDate) continue;
      const dueWeek = isoWeekLabel(dueDate);
      if (!dueWeek || !(dueWeek in weekMap)) continue;

      weekMap[dueWeek].total++;
      if (t.status === 'completed') weekMap[dueWeek].completed++;
      if (t.status === 'overdue') weekMap[dueWeek].overdue++;
    }

    const completedPerWeek = weekLabels.map((wl) => ({
      week: wl,
      total: weekMap[wl].total,
      completed: weekMap[wl].completed,
      overdue: weekMap[wl].overdue,
    }));

    const currentWeek = weekMap[currentWeekLabel] ?? { total: 0, completed: 0, overdue: 0 };

    const totalCompleted = statusCounts['completed'] ?? 0;
    const totalOverdue = statusCounts['overdue'] ?? 0;
    const completionRate =
      totalCompleted + totalOverdue > 0
        ? Math.round((totalCompleted / (totalCompleted + totalOverdue)) * 1000) / 10
        : null;

    const completedTasks = tasks.filter((t) => t.status === 'completed' && t.completed_at);
    const completionDays = completedTasks
      .filter((t) => t.start_date)
      .map((t) => {
        const startDateStr =
          t.start_date instanceof Date
            ? t.start_date.toISOString().slice(0, 10)
            : String(t.start_date).slice(0, 10);
        const completedDateStr =
          t.completed_at instanceof Date
            ? t.completed_at.toISOString().slice(0, 10)
            : String(t.completed_at).slice(0, 10);
        const start = new Date(startDateStr).getTime();
        const end = new Date(completedDateStr).getTime();
        if (isNaN(start) || isNaN(end)) return null;
        return Math.max(0, (end - start) / 86400000);
      })
      .filter((d): d is number => d !== null);
    const avgCompletionDays =
      completionDays.length > 0
        ? Math.round((completionDays.reduce((a, b) => a + b, 0) / completionDays.length) * 10) / 10
        : null;

    const projectWorkload = [...projectMap.values()].sort((a, b) => {
      if (a.is_archived !== b.is_archived) return a.is_archived ? 1 : -1;
      if (b.overdue !== a.overdue) return b.overdue - a.overdue;
      return b.total - a.total;
    });
    if (unassigned.total > 0) projectWorkload.push(unassigned);

    res.json({
      total_tasks: tasks.length,
      total_completed: totalCompleted,
      completion_rate: completionRate,
      avg_completion_days: avgCompletionDays,
      avg_completion_sample: completionDays.length,
      current_week: {
        total: currentWeek.total,
        completed: currentWeek.completed,
        overdue: currentWeek.overdue,
      },
      completed_per_week: completedPerWeek,
      throughput_per_week: weekLabels.map((week) => ({ week, completed: throughputMap[week] })),
      status_distribution: statusDistribution,
      priority_distribution: (['high', 'medium', 'low'] as const).map((priority) => ({
        priority,
        ...priorityCounts[priority],
      })),
      time_of_day: (['morning', 'afternoon', 'evening', 'night'] as const).map((bucket) => ({
        bucket,
        count: timeCounts[bucket],
      })),
      recurring: {
        active_rules: ruleResult.rows.length,
        active_rule_list: ruleResult.rows.slice(0, 3).map((r) => ({
          id: r.id,
          title: r.title,
          recurrence_type: r.recurrence_type,
          interval_value: Number(r.interval_value ?? 1),
          days_of_week: r.days_of_week ?? null,
          day_of_month: r.day_of_month ?? null,
          month_of_year: r.month_of_year ?? null,
          start_time: r.start_time ? String(r.start_time).slice(0, 5) : null,
          start_date: r.start_date ? (r.start_date instanceof Date ? r.start_date.toISOString().slice(0, 10) : String(r.start_date).slice(0, 10)) : null,
          next_occurrence: r.next_occurrence ? (r.next_occurrence instanceof Date ? r.next_occurrence.toISOString().slice(0, 10) : String(r.next_occurrence).slice(0, 10)) : null,
        })),
        recurring_total: recurringTotal,
        recurring_completed: recurringCompleted,
        one_off_total: oneOffTotal,
        one_off_completed: oneOffCompleted,
      },
      tags: tagResult.rows.map((tag) => ({
        id: tag.id,
        name: tag.name,
        color: tag.color,
        total: Number(tag.total),
        completed: Number(tag.completed),
      })),
      projects: projectWorkload,
    });
  } catch (error: any) {
    throw error;
  }
}
