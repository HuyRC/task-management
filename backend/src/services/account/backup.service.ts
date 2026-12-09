import crypto from 'node:crypto';
import { pool } from '../../config/neon.js';
import { supabase } from '../../config/supabase.js';
import { AppError } from '../../middleware/errorHandler.js';
import type { BackupData, BackupPayload } from '../../schemas/backup.schema.js';

const ATTACHMENT_BUCKET = 'attachments';

/**
 * Computes a deterministic SHA-256 hex digest over the backup data payload.
 */
export function computeBackupChecksum(data: BackupData): string {
  return crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex');
}

/**
 * Exports all user-owned entities inside a `REPEATABLE READ` read-only transaction,
 * enriched with short-lived signed download URLs for attachments and a SHA-256 checksum.
 */
export async function exportUserBackup(userId: string): Promise<BackupPayload> {
  const client = await pool.connect();
  let projects: BackupData['projects'] = [];
  let tags: BackupData['tags'] = [];
  let tasks: BackupData['tasks'] = [];
  let taskTags: BackupData['task_tags'] = [];
  let recurringTasks: BackupData['recurring_tasks'] = [];
  let rawAttachments: Array<{
    id: string;
    task_id: string;
    storage_path: string;
    file_name: string;
    file_size: number | null;
    mime_type: string | null;
    uploaded_at: string;
  }> = [];

  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');

    const [projRes, tagRes, taskRes, taskTagRes, recRes, attRes] = await Promise.all([
      client.query(
        `SELECT id, name, description, color, status, due_date, is_archived, created_at
         FROM public.projects
         WHERE user_id = $1
         ORDER BY created_at ASC`,
        [userId]
      ),
      client.query(
        `SELECT id, name, color
         FROM public.tags
         WHERE user_id = $1
         ORDER BY name ASC`,
        [userId]
      ),
      client.query(
        `SELECT id, title, description, status, priority, start_date, due_date, project_id, start_time, end_time, created_at
         FROM public.tasks
         WHERE user_id = $1
         ORDER BY created_at ASC`,
        [userId]
      ),
      client.query(
        `SELECT tt.task_id, tt.tag_id
         FROM public.task_tags tt
         INNER JOIN public.tasks t ON t.id = tt.task_id
         WHERE t.user_id = $1`,
        [userId]
      ),
      client.query(
        `SELECT id, title, description, priority, project_id, tag_ids, start_time, end_time,
                recurrence_type, interval_value, days_of_week, day_of_month, month_of_year,
                start_date, end_date, max_occurrences, is_active, created_at
         FROM public.recurring_tasks
         WHERE user_id = $1
         ORDER BY created_at ASC`,
        [userId]
      ),
      client.query(
        `SELECT id, task_id, storage_path, file_name, file_size, mime_type, uploaded_at
         FROM public.attachments
         WHERE user_id = $1
         ORDER BY uploaded_at ASC`,
        [userId]
      ),
    ]);

    await client.query('COMMIT');

    projects = projRes.rows;
    tags = tagRes.rows;
    tasks = taskRes.rows;
    taskTags = taskTagRes.rows;
    recurringTasks = recRes.rows;
    rawAttachments = attRes.rows;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }

  // Generate short-lived signed URLs in a single batch call (best-effort)
  const paths = rawAttachments
    .map((att) => att.storage_path)
    .filter((p): p is string => Boolean(p));

  const signedUrlByPath = new Map<string, string>();
  if (paths.length > 0) {
    const { data: signedList } = await supabase.storage
      .from(ATTACHMENT_BUCKET)
      .createSignedUrls(paths, 3600);

    for (const item of signedList ?? []) {
      if (!item.error && item.path && item.signedUrl) {
        signedUrlByPath.set(item.path, item.signedUrl);
      }
    }
  }

  const attachments: BackupData['attachments'] = rawAttachments.map((att) => ({
    id: att.id,
    task_id: att.task_id,
    file_name: att.file_name,
    file_size: att.file_size,
    mime_type: att.mime_type,
    uploaded_at: att.uploaded_at,
    download_url: att.storage_path ? (signedUrlByPath.get(att.storage_path) ?? null) : null,
  }));

  const data: BackupData = {
    projects,
    tags,
    tasks,
    task_tags: taskTags,
    recurring_tasks: recurringTasks,
    attachments,
  };

  return {
    backup_version: '1.0',
    exported_at: new Date().toISOString(),
    checksum_sha256: computeBackupChecksum(data),
    data,
  };
}

type OwnedTable = 'projects' | 'tags' | 'tasks' | 'recurring_tasks';

async function fetchExistingOwners(
  client: import('pg').PoolClient,
  table: OwnedTable,
  ids: string[]
): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const res = await client.query(
    `SELECT id, user_id FROM public.${table} WHERE id = ANY($1::uuid[])`,
    [ids]
  );
  return new Map(res.rows.map((r) => [String(r.id), String(r.user_id)]));
}

function resolveSafeProjectId(
  rawProjectId: string | null | undefined,
  projectIdMap: Map<string, string>,
  validProjectIds: Set<string>
): string | null {
  if (!rawProjectId) return null;
  const mapped = projectIdMap.get(rawProjectId) ?? rawProjectId;
  return validProjectIds.has(mapped) ? mapped : null;
}

export interface RestoreSummary {
  projects_restored: number;
  tags_restored: number;
  tasks_restored: number;
  recurring_restored: number;
  task_id_map: Record<string, string>;
}

/**
 * Verifies backup integrity via SHA-256 checksum and restores user data inside a transaction.
 * Always binds `user_id` to the authenticated user. If a record's UUID already belongs to
 * another user (cross-account restore), a fresh UUID is generated and mapped automatically.
 */
export async function restoreUserBackup(
  userId: string,
  payload: BackupPayload
): Promise<RestoreSummary> {
  const expectedChecksum = computeBackupChecksum(payload.data);
  const actualBuffer = Buffer.from(payload.checksum_sha256.toLowerCase(), 'utf8');
  const expectedBuffer = Buffer.from(expectedChecksum.toLowerCase(), 'utf8');

  if (
    actualBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(actualBuffer, expectedBuffer)
  ) {
    throw new AppError(
      'File sao lưu không hợp lệ hoặc đã bị chỉnh sửa (sai checksum SHA-256).',
      400,
      'INVALID_BACKUP_CHECKSUM'
    );
  }

  const { projects, tags, tasks, task_tags, recurring_tasks } = payload.data;
  const client = await pool.connect();

  let projectsRestored = 0;
  let tagsRestored = 0;
  let tasksRestored = 0;
  let recurringRestored = 0;
  const taskIdMap: Record<string, string> = {};

  try {
    await client.query('BEGIN');

    // 1. Restore projects (remap UUID if owned by another user)
    const existingProjOwner = await fetchExistingOwners(
      client,
      'projects',
      projects.map((p) => p.id)
    );
    const projectIdMap = new Map<string, string>();

    for (const p of projects) {
      const owner = existingProjOwner.get(p.id);
      if (owner === userId) {
        projectIdMap.set(p.id, p.id);
        continue;
      }
      const targetId = owner ? crypto.randomUUID() : p.id;
      const res = await client.query(
        `INSERT INTO public.projects (id, user_id, name, description, color, status, due_date, is_archived, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, COALESCE($9::timestamptz, NOW()))
         ON CONFLICT DO NOTHING`,
        [
          targetId,
          userId,
          p.name,
          p.description ?? null,
          p.color ?? null,
          p.status ?? 'active',
          p.due_date ?? null,
          p.is_archived ?? false,
          p.created_at ?? null,
        ]
      );
      if ((res.rowCount ?? 0) > 0) {
        projectsRestored += 1;
        projectIdMap.set(p.id, targetId);
      }
    }

    const userProjRes = await client.query(
      `SELECT id FROM public.projects WHERE user_id = $1`,
      [userId]
    );
    const validProjectIds = new Set<string>(userProjRes.rows.map((r) => String(r.id)));

    // 2. Restore tags & build mapping from backup tag ID -> user's actual DB tag ID
    const userTagsRes = await client.query(
      `SELECT id, name FROM public.tags WHERE user_id = $1`,
      [userId]
    );
    const nameToTagId = new Map<string, string>(
      userTagsRes.rows.map((r) => [String(r.name), String(r.id)])
    );
    const existingTagOwner = await fetchExistingOwners(
      client,
      'tags',
      tags.map((t) => t.id)
    );
    const tagIdMap = new Map<string, string>();

    for (const tg of tags) {
      const existingByName = nameToTagId.get(tg.name);
      if (existingByName) {
        tagIdMap.set(tg.id, existingByName);
        continue;
      }
      const owner = existingTagOwner.get(tg.id);
      const targetId = owner ? crypto.randomUUID() : tg.id;
      const res = await client.query(
        `INSERT INTO public.tags (id, user_id, name, color)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT DO NOTHING`,
        [targetId, userId, tg.name, tg.color ?? '#6b7280']
      );
      if ((res.rowCount ?? 0) > 0) {
        tagsRestored += 1;
        tagIdMap.set(tg.id, targetId);
        nameToTagId.set(tg.name, targetId);
      }
    }

    // 3. Restore tasks (remap UUID if owned by another user)
    const existingTaskOwner = await fetchExistingOwners(
      client,
      'tasks',
      tasks.map((t) => t.id)
    );

    for (const tk of tasks) {
      const owner = existingTaskOwner.get(tk.id);
      if (owner === userId) {
        taskIdMap[tk.id] = tk.id;
        continue;
      }
      const targetId = owner ? crypto.randomUUID() : tk.id;
      const safeProjectId = resolveSafeProjectId(tk.project_id, projectIdMap, validProjectIds);

      const res = await client.query(
        `INSERT INTO public.tasks (
           id, user_id, title, description, status, priority,
           start_date, due_date, project_id, start_time, end_time, created_at
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, COALESCE($12::timestamptz, NOW()))
         ON CONFLICT DO NOTHING`,
        [
          targetId,
          userId,
          tk.title,
          tk.description ?? null,
          tk.status ?? 'todo',
          tk.priority ?? 'medium',
          tk.start_date ?? null,
          tk.due_date ?? null,
          safeProjectId,
          tk.start_time ?? null,
          tk.end_time ?? null,
          tk.created_at ?? null,
        ]
      );
      if ((res.rowCount ?? 0) > 0) {
        tasksRestored += 1;
        taskIdMap[tk.id] = targetId;
      }
    }

    const userTasksRes = await client.query(
      `SELECT id FROM public.tasks WHERE user_id = $1`,
      [userId]
    );
    const validTaskIds = new Set<string>(userTasksRes.rows.map((r) => String(r.id)));

    // 4. Restore task_tags using mapped task & tag IDs
    for (const tt of task_tags) {
      const mappedTaskId = taskIdMap[tt.task_id];
      if (!mappedTaskId || !validTaskIds.has(mappedTaskId)) continue;
      const mappedTagId = tagIdMap.get(tt.tag_id);
      if (!mappedTagId) continue;
      await client.query(
        `INSERT INTO public.task_tags (task_id, tag_id)
         VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [mappedTaskId, mappedTagId]
      );
    }

    // 5. Restore recurring_tasks (remap UUID if owned by another user)
    const existingRecOwner = await fetchExistingOwners(
      client,
      'recurring_tasks',
      recurring_tasks.map((r) => r.id)
    );

    for (const rt of recurring_tasks) {
      const owner = existingRecOwner.get(rt.id);
      if (owner === userId) continue;

      const targetId = owner ? crypto.randomUUID() : rt.id;
      const safeProjectId = resolveSafeProjectId(rt.project_id, projectIdMap, validProjectIds);
      const safeTagIds = (rt.tag_ids ?? [])
        .map((tid) => tagIdMap.get(tid))
        .filter((tid): tid is string => Boolean(tid));

      const res = await client.query(
        `INSERT INTO public.recurring_tasks (
           id, user_id, title, description, priority, project_id, tag_ids,
           start_time, end_time, recurrence_type, interval_value, days_of_week,
           day_of_month, month_of_year, start_date, end_date, max_occurrences, is_active, created_at
         )
         VALUES (
           $1, $2, $3, $4, $5, $6, $7,
           $8, $9, $10, $11, $12,
           $13, $14, $15, $16, $17, $18, COALESCE($19::timestamptz, NOW())
         )
         ON CONFLICT DO NOTHING`,
        [
          targetId,
          userId,
          rt.title,
          rt.description ?? null,
          rt.priority ?? 'medium',
          safeProjectId,
          safeTagIds,
          rt.start_time ?? null,
          rt.end_time ?? null,
          rt.recurrence_type,
          rt.interval_value ?? 1,
          rt.days_of_week ?? null,
          rt.day_of_month ?? null,
          rt.month_of_year ?? null,
          rt.start_date ?? null,
          rt.end_date ?? null,
          rt.max_occurrences ?? null,
          rt.is_active ?? true,
          rt.created_at ?? null,
        ]
      );
      recurringRestored += res.rowCount ?? 0;
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }

  return {
    projects_restored: projectsRestored,
    tags_restored: tagsRestored,
    tasks_restored: tasksRestored,
    recurring_restored: recurringRestored,
    task_id_map: taskIdMap,
  };
}
