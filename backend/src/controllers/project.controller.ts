import type { Response } from 'express';
import { query } from '../config/neon.js';
import type { AuthRequest } from '../types/index.js';
import type { CreateProjectInput, UpdateProjectInput } from '../schemas/project.schema.js';

const PROJECT_COLUMNS =
  'id, user_id, name, description, color, status, due_date, is_archived, created_at';

/**
 * Lists all projects owned by the authenticated user with aggregate task metrics.
 */
export async function getProjects(req: AuthRequest, res: Response): Promise<void> {
  const sql = `
    SELECT 
      p.id, p.user_id, p.name, p.description, p.color, p.status, p.due_date, p.is_archived, p.created_at,
      COUNT(t.id)::int AS task_count,
      COUNT(CASE WHEN t.status = 'completed' THEN 1 END)::int AS completed_count
    FROM projects p
    LEFT JOIN tasks t ON t.project_id = p.id AND t.user_id = $1
    WHERE p.user_id = $1
    GROUP BY p.id
    ORDER BY p.created_at ASC
  `;
  const result = await query(sql, [req.user.id]);
  res.json(result.rows);
}

/**
 * Fetches a single project with its task statistics.
 */
export async function getProjectById(req: AuthRequest, res: Response): Promise<void> {
  const sql = `
    SELECT 
      p.id, p.user_id, p.name, p.description, p.color, p.status, p.due_date, p.is_archived, p.created_at,
      COUNT(t.id)::int AS task_count,
      COUNT(CASE WHEN t.status = 'completed' THEN 1 END)::int AS completed_count
    FROM projects p
    LEFT JOIN tasks t ON t.project_id = p.id AND t.user_id = $1
    WHERE p.id = $2 AND p.user_id = $1
    GROUP BY p.id
  `;
  const result = await query(sql, [req.user.id, req.params.id]);

  if (result.rows.length === 0) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }

  res.json(result.rows[0]);
}

/**
 * Creates a new project for the authenticated user.
 */
export async function createProject(req: AuthRequest, res: Response): Promise<void> {
  const payload = req.body as CreateProjectInput;
  const sql = `
    INSERT INTO projects (
      user_id, name, description, color, status, due_date, is_archived
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    RETURNING ${PROJECT_COLUMNS}
  `;
  const values = [
    req.user.id,
    payload.name,
    payload.description ?? null,
    payload.color ?? null,
    payload.status ?? 'active',
    payload.due_date ?? null,
    payload.is_archived ?? false,
  ];

  const result = await query(sql, values);
  res.status(201).json({
    ...result.rows[0],
    task_count: 0,
    completed_count: 0,
  });
}

/**
 * Updates project properties and recalculates task metrics.
 */
export async function updateProject(req: AuthRequest, res: Response): Promise<void> {
  const userId = req.user.id;
  const { id } = req.params;
  const payload = req.body as UpdateProjectInput;

  const updates: string[] = [];
  const values: unknown[] = [id, userId];
  let paramIndex = 3;

  if (payload.name !== undefined) {
    updates.push(`name = $${paramIndex++}`);
    values.push(payload.name);
  }
  if (payload.description !== undefined) {
    updates.push(`description = $${paramIndex++}`);
    values.push(payload.description || null);
  }
  if (payload.color !== undefined) {
    updates.push(`color = $${paramIndex++}`);
    values.push(payload.color);
  }
  if (payload.status !== undefined) {
    updates.push(`status = $${paramIndex++}`);
    values.push(payload.status);
  }
  if (payload.due_date !== undefined) {
    updates.push(`due_date = $${paramIndex++}`);
    values.push(payload.due_date || null);
  }
  if (payload.is_archived !== undefined) {
    updates.push(`is_archived = $${paramIndex++}`);
    values.push(payload.is_archived);
  }

  if (updates.length === 0) {
    return getProjectById(req, res);
  }

  const updateSql = `
    UPDATE projects
    SET ${updates.join(', ')}
    WHERE id = $1 AND user_id = $2
    RETURNING ${PROJECT_COLUMNS}
  `;
  const updateResult = await query(updateSql, values);

  if (updateResult.rows.length === 0) {
    res.status(404).json({ error: 'Project not found or access denied' });
    return;
  }

  const countSql = `
    SELECT 
      COUNT(id)::int AS task_count,
      COUNT(CASE WHEN status = 'completed' THEN 1 END)::int AS completed_count
    FROM tasks
    WHERE project_id = $1 AND user_id = $2
  `;
  const countResult = await query(countSql, [id, userId]);
  const counts = countResult.rows[0] ?? { task_count: 0, completed_count: 0 };

  res.json({
    ...updateResult.rows[0],
    task_count: counts.task_count,
    completed_count: counts.completed_count,
  });
}

/**
 * Deletes a project. Linked tasks have project_id unlinked (ON DELETE SET NULL).
 */
export async function deleteProject(req: AuthRequest, res: Response): Promise<void> {
  const result = await query(
    `DELETE FROM projects WHERE id = $1 AND user_id = $2`,
    [req.params.id, req.user.id]
  );

  if ((result.rowCount ?? 0) === 0) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }

  res.status(204).send();
}
