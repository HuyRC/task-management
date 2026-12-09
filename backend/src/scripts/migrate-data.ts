import 'dotenv/config';
import { supabase } from '../config/supabase.js';
import { query, pool } from '../config/neon.js';

/**
 * Transfers rows from a Supabase table into Neon PostgreSQL.
 */
async function migrateTable(
  tableName: string,
  fetchFn: () => Promise<{ data: any[] | null; error: any }>,
  insertFn: (rows: any[]) => Promise<number>
) {
  process.stdout.write(`⏳ Migrating table "${tableName}"... `);
  const { data, error } = await fetchFn();

  if (error) {
    console.log(`❌ Error fetching from Supabase: ${error.message}`);
    return 0;
  }

  if (!data || data.length === 0) {
    console.log(`ℹ️  No data found (0 rows).`);
    return 0;
  }

  try {
    const count = await insertFn(data);
    console.log(`✅ Migrated ${count} row(s).`);
    return count;
  } catch (err: any) {
    console.log(`❌ Error inserting into Neon: ${err.message}`);
    return 0;
  }
}

/**
 * Main migration coordinator.
 */
async function main() {
  console.log('🚀 Starting Data Migration: Supabase ➔ Neon\n');

  try {
    // 1. Projects
    await migrateTable(
      'projects',
      async () => supabase.from('projects').select('*'),
      async (rows) => {
        let count = 0;
        for (const r of rows) {
          const sql = `
            INSERT INTO projects (
              id, user_id, name, description, color, status, due_date, is_archived, created_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            ON CONFLICT (id) DO NOTHING
          `;
          const values = [
            r.id,
            r.user_id,
            r.name,
            r.description ?? null,
            r.color ?? null,
            r.status ?? 'active',
            r.due_date ?? null,
            r.is_archived ?? false,
            r.created_at ?? new Date().toISOString(),
          ];
          const res = await query(sql, values);
          if ((res.rowCount ?? 0) > 0) count++;
        }
        return count;
      }
    );

    // 2. Tags
    await migrateTable(
      'tags',
      async () => supabase.from('tags').select('*'),
      async (rows) => {
        let count = 0;
        for (const r of rows) {
          const sql = `
            INSERT INTO tags (id, user_id, name, color)
            VALUES ($1, $2, $3, $4)
            ON CONFLICT (id) DO NOTHING
          `;
          const values = [r.id, r.user_id, r.name, r.color ?? null];
          const res = await query(sql, values);
          if ((res.rowCount ?? 0) > 0) count++;
        }
        return count;
      }
    );

    // 3. Tasks
    await migrateTable(
      'tasks',
      async () => supabase.from('tasks').select('*'),
      async (rows) => {
        let count = 0;
        for (const r of rows) {
          const sql = `
            INSERT INTO tasks (
              id, user_id, project_id, title, description, status, priority,
              start_date, due_date, start_time, end_time, created_at, updated_at,
              completed_at, notified_at, email_sent_at, email_3h_sent_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
            ON CONFLICT (id) DO NOTHING
          `;
          const values = [
            r.id,
            r.user_id,
            r.project_id ?? null,
            r.title,
            r.description ?? null,
            r.status ?? 'todo',
            r.priority ?? 'medium',
            r.start_date ?? new Date().toISOString().slice(0, 10),
            r.due_date ?? null,
            r.start_time ?? null,
            r.end_time ?? null,
            r.created_at ?? new Date().toISOString(),
            r.updated_at ?? new Date().toISOString(),
            r.completed_at ?? null,
            r.notified_at ?? null,
            r.email_sent_at ?? null,
            r.email_3h_sent_at ?? null,
          ];
          const res = await query(sql, values);
          if ((res.rowCount ?? 0) > 0) count++;
        }
        return count;
      }
    );

    // 4. Task_Tags
    await migrateTable(
      'task_tags',
      async () => supabase.from('task_tags').select('*'),
      async (rows) => {
        let count = 0;
        for (const r of rows) {
          const sql = `
            INSERT INTO task_tags (task_id, tag_id)
            VALUES ($1, $2)
            ON CONFLICT (task_id, tag_id) DO NOTHING
          `;
          const values = [r.task_id, r.tag_id];
          const res = await query(sql, values);
          if ((res.rowCount ?? 0) > 0) count++;
        }
        return count;
      }
    );

    // 5. Attachments
    await migrateTable(
      'attachments',
      async () => supabase.from('attachments').select('*'),
      async (rows) => {
        let count = 0;
        for (const r of rows) {
          const sql = `
            INSERT INTO attachments (
              id, task_id, user_id, storage_path, file_name, file_size, mime_type, uploaded_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            ON CONFLICT (id) DO NOTHING
          `;
          const values = [
            r.id,
            r.task_id,
            r.user_id,
            r.storage_path,
            r.file_name,
            r.file_size ?? null,
            r.mime_type ?? 'application/octet-stream',
            r.uploaded_at ?? new Date().toISOString(),
          ];
          const res = await query(sql, values);
          if ((res.rowCount ?? 0) > 0) count++;
        }
        return count;
      }
    );

    // 6. Notifications
    await migrateTable(
      'notifications',
      async () => supabase.from('notifications').select('*'),
      async (rows) => {
        let count = 0;
        for (const r of rows) {
          const sql = `
            INSERT INTO notifications (
              id, user_id, task_id, type, title, body, is_read, created_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            ON CONFLICT (id) DO NOTHING
          `;
          const values = [
            r.id,
            r.user_id,
            r.task_id ?? null,
            r.type ?? 'due_soon',
            r.title,
            r.body ?? null,
            r.is_read ?? false,
            r.created_at ?? new Date().toISOString(),
          ];
          const res = await query(sql, values);
          if ((res.rowCount ?? 0) > 0) count++;
        }
        return count;
      }
    );

    console.log('\n🎉 Data Migration Completed Successfully!');
  } catch (err: any) {
    console.error('Fatal error during migration:', err);
  } finally {
    await pool.end();
  }
}

main();
