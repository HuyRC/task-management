import type { Response } from 'express';
import { query } from '../config/neon.js';
import type { AuthRequest } from '../types/index.js';

const NOTIF_SELECT_SQL = `
  SELECT 
    n.id, n.user_id, n.task_id, n.type, n.title, n.body, n.is_read, n.created_at,
    CASE 
      WHEN t.id IS NOT NULL THEN json_build_object(
        'id', t.id,
        'title', t.title,
        'status', t.status,
        'priority', t.priority,
        'due_date', t.due_date
      )
      ELSE NULL 
    END AS task
  FROM notifications n
  LEFT JOIN tasks t ON t.id = n.task_id
`;

/**
 * Lists all notifications for the authenticated user, newest first.
 */
export async function getNotifications(req: AuthRequest, res: Response): Promise<void> {
  const sql = `
    ${NOTIF_SELECT_SQL}
    WHERE n.user_id = $1
    ORDER BY n.created_at DESC
  `;
  const result = await query(sql, [req.user.id]);
  res.json(result.rows);
}

/**
 * Marks a specific notification as read or unread.
 */
export async function markAsRead(req: AuthRequest, res: Response): Promise<void> {
  const userId = req.user.id;
  const { id } = req.params;
  const { is_read = true } = req.body as { is_read?: boolean };

  const updateRes = await query(
    `UPDATE notifications SET is_read = $1 WHERE id = $2 AND user_id = $3 RETURNING id`,
    [is_read, id, userId]
  );

  if (updateRes.rows.length === 0) {
    res.status(404).json({ error: 'Notification not found' });
    return;
  }

  const fullRes = await query(
    `${NOTIF_SELECT_SQL} WHERE n.id = $1 AND n.user_id = $2`,
    [id, userId]
  );
  res.json(fullRes.rows[0]);
}

/**
 * Marks all unread notifications as read for the user.
 */
export async function markAllAsRead(req: AuthRequest, res: Response): Promise<void> {
  await query(
    `UPDATE notifications SET is_read = true WHERE user_id = $1 AND is_read = false`,
    [req.user.id]
  );
  res.json({ success: true });
}

/**
 * Deletes a single notification by ID.
 */
export async function deleteNotification(req: AuthRequest, res: Response): Promise<void> {
  const result = await query(
    `DELETE FROM notifications WHERE id = $1 AND user_id = $2`,
    [req.params.id, req.user.id]
  );

  if ((result.rowCount ?? 0) === 0) {
    res.status(404).json({ error: 'Notification not found' });
    return;
  }

  res.status(204).send();
}

/**
 * Clears notifications (read only by default, or all if read=false).
 */
export async function clearAllNotifications(req: AuthRequest, res: Response): Promise<void> {
  const onlyRead = req.query.read !== 'false';
  const sql = onlyRead
    ? `DELETE FROM notifications WHERE user_id = $1 AND is_read = true`
    : `DELETE FROM notifications WHERE user_id = $1`;

  await query(sql, [req.user.id]);
  res.status(204).send();
}
