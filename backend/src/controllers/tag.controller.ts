import type { Response } from 'express';
import { query } from '../config/neon.js';
import type { AuthRequest } from '../types/index.js';

const DEFAULT_TAGS = [
  { name: 'Work', color: '#3b82f6' },
  { name: 'Study', color: '#8b5cf6' },
  { name: 'Personal', color: '#10b981' },
  { name: 'Sport', color: '#14b8a6' },
  { name: 'Social', color: '#f43f5e' },
  { name: 'Finance', color: '#eab308' },
  { name: 'Urgent', color: '#ef4444' },
];

/**
 * Retrieves user tags, automatically seeding starter tags for new accounts.
 */
export async function getTags(req: AuthRequest, res: Response): Promise<void> {
  const userId = req.user.id;
  const result = await query(
    `SELECT id, name, color FROM tags WHERE user_id = $1 ORDER BY name ASC`,
    [userId]
  );

  if (result.rows.length === 0) {
    const insertedRows = [];
    for (const t of DEFAULT_TAGS) {
      const seedRes = await query(
        `INSERT INTO tags (name, color, user_id)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id, name) DO NOTHING
         RETURNING id, name, color`,
        [t.name, t.color, userId]
      );
      if (seedRes.rows.length > 0) {
        insertedRows.push(seedRes.rows[0]);
      }
    }
    res.json(insertedRows);
    return;
  }

  res.json(result.rows);
}

/**
 * Creates a custom tag for the user.
 */
export async function createTag(req: AuthRequest, res: Response): Promise<void> {
  const userId = req.user.id;
  const { name, color } = req.body as { name: string; color?: string };

  if (!name || !name.trim()) {
    res.status(400).json({ error: 'Tag name is required' });
    return;
  }

  const result = await query(
    `INSERT INTO tags (name, color, user_id)
     VALUES ($1, $2, $3)
     RETURNING id, name, color`,
    [name.trim(), color ?? '#6b7280', userId]
  );
  res.status(201).json(result.rows[0]);
}

/**
 * Updates tag name or color with user ownership check.
 */
export async function updateTag(req: AuthRequest, res: Response): Promise<void> {
  const userId = req.user.id;
  const { id } = req.params;
  const { name, color } = req.body as { name?: string; color?: string };

  if (name !== undefined && !name.trim()) {
    res.status(400).json({ error: 'Tag name cannot be empty' });
    return;
  }

  const updates: string[] = [];
  const values: unknown[] = [id, userId];
  let paramIndex = 3;

  if (name !== undefined) {
    updates.push(`name = $${paramIndex++}`);
    values.push(name.trim());
  }
  if (color !== undefined) {
    updates.push(`color = $${paramIndex++}`);
    values.push(color);
  }

  if (updates.length === 0) {
    const resExisting = await query(
      `SELECT id, name, color FROM tags WHERE id = $1 AND user_id = $2`,
      [id, userId]
    );
    if (resExisting.rows.length === 0) {
      res.status(404).json({ error: 'Tag not found' });
      return;
    }
    res.json(resExisting.rows[0]);
    return;
  }

  const result = await query(
    `UPDATE tags SET ${updates.join(', ')} WHERE id = $1 AND user_id = $2 RETURNING id, name, color`,
    values
  );

  if (result.rows.length === 0) {
    res.status(404).json({ error: 'Tag not found' });
    return;
  }

  res.json(result.rows[0]);
}

/**
 * Deletes a tag owned by the user.
 */
export async function deleteTag(req: AuthRequest, res: Response): Promise<void> {
  const result = await query(
    `DELETE FROM tags WHERE id = $1 AND user_id = $2`,
    [req.params.id, req.user.id]
  );

  if ((result.rowCount ?? 0) === 0) {
    res.status(404).json({ error: 'Tag not found' });
    return;
  }

  res.status(204).send();
}
