import type { Response } from 'express';
import { query } from '../config/neon.js';
import { supabase } from '../config/supabase.js';
import type { AuthRequest } from '../types/index.js';

const BUCKET = 'attachments';
const MAX_FILES_PER_TASK = 10;
const MAX_USER_TOTAL_STORAGE_BYTES = 50 * 1024 * 1024; // 50 MB quota

/**
 * Retrieves all attachments associated with a specific task.
 */
export async function getAttachments(req: AuthRequest, res: Response): Promise<void> {
  const taskId = String(req.query.task_id);
  const sql = `
    SELECT id, task_id, user_id, storage_path, file_name, file_size, mime_type, uploaded_at
    FROM attachments
    WHERE task_id = $1 AND user_id = $2
    ORDER BY uploaded_at DESC
  `;
  const result = await query(sql, [taskId, req.user.id]);
  res.json(result.rows);
}

/**
 * Validates file count limits and user storage quota before upload begins.
 */
export async function checkAttachmentLimit(req: AuthRequest, res: Response): Promise<void> {
  const userId = req.user.id;
  const taskId = String(req.query.task_id);
  const size = Number(req.query.size ?? 0);

  const checkSql = `
    SELECT
      COUNT(*) FILTER (WHERE task_id = $2)::int AS file_count,
      COALESCE(SUM(file_size), 0)::bigint AS total_bytes
    FROM attachments
    WHERE user_id = $1
  `;
  const checkRes = await query(checkSql, [userId, taskId]);
  const fileCount = checkRes.rows[0]?.file_count ?? 0;
  const totalBytes = Number(checkRes.rows[0]?.total_bytes ?? 0);

  if (fileCount >= MAX_FILES_PER_TASK) {
    res.status(400).json({ error: `Task has reached maximum limit of ${MAX_FILES_PER_TASK} attachments` });
    return;
  }

  if (totalBytes + size > MAX_USER_TOTAL_STORAGE_BYTES) {
    res.status(400).json({
      error: `Storage quota exceeded (max ${MAX_USER_TOTAL_STORAGE_BYTES / (1024 * 1024)} MB)`,
    });
    return;
  }

  res.json({ ok: true });
}

/**
 * Saves attachment metadata after successful storage upload.
 */
export async function createAttachment(req: AuthRequest, res: Response): Promise<void> {
  const userId = req.user.id;
  const { task_id, storage_path, file_name, file_size, mime_type } = req.body as {
    task_id: string;
    storage_path: string;
    file_name: string;
    file_size?: number;
    mime_type?: string;
  };

  if (!storage_path.startsWith(`${userId}/`)) {
    res.status(403).json({ error: 'Invalid storage path' });
    return;
  }

  const taskRes = await query(
    `SELECT id FROM tasks WHERE id = $1 AND user_id = $2`,
    [task_id, userId]
  );

  if (taskRes.rows.length === 0) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }

  const insertSql = `
    INSERT INTO attachments (
      task_id, user_id, storage_path, file_name, file_size, mime_type
    )
    VALUES ($1, $2, $3, $4, $5, $6)
    RETURNING id, task_id, user_id, storage_path, file_name, file_size, mime_type, uploaded_at
  `;
  const result = await query(insertSql, [
    task_id,
    userId,
    storage_path,
    file_name,
    file_size ?? null,
    mime_type ?? 'application/octet-stream',
  ]);

  res.status(201).json(result.rows[0]);
}

/**
 * Removes attachment metadata from database and deletes physical file from Supabase Storage.
 */
export async function deleteAttachment(req: AuthRequest, res: Response): Promise<void> {
  const userId = req.user.id;
  const { id } = req.params;

  const deleteSql = `
    DELETE FROM attachments
    WHERE id = $1 AND user_id = $2
    RETURNING storage_path
  `;
  const result = await query(deleteSql, [id, userId]);

  if (result.rows.length === 0) {
    res.status(404).json({ error: 'Attachment not found' });
    return;
  }

  const storagePath = result.rows[0].storage_path;

  if (storagePath) {
    const { error: storageErr } = await supabase.storage.from(BUCKET).remove([storagePath]);
    if (storageErr) {
      console.warn('Storage delete warning:', storageErr.message);
    }
  }

  res.status(204).send();
}
