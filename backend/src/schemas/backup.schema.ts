import { z } from 'zod';

const uuidSchema = z.string().uuid();

const backupProjectSchema = z.object({
  id: uuidSchema,
  name: z.string().min(1).max(200),
  description: z.string().max(2000).nullable().optional(),
  color: z.string().max(20).nullable().optional(),
  status: z.enum(['active', 'on_hold', 'completed']).optional(),
  due_date: z.string().nullable().optional(),
  is_archived: z.boolean().optional(),
  created_at: z.string().optional(),
});

const backupTagSchema = z.object({
  id: uuidSchema,
  name: z.string().min(1).max(100),
  color: z.string().max(20).nullable().optional(),
});

const backupTaskSchema = z.object({
  id: uuidSchema,
  title: z.string().min(1).max(300),
  description: z.string().max(10000).nullable().optional(),
  status: z.enum(['todo', 'in_progress', 'completed', 'overdue']).optional(),
  priority: z.enum(['high', 'medium', 'low']).optional(),
  start_date: z.string().nullable().optional(),
  due_date: z.string().nullable().optional(),
  project_id: uuidSchema.nullable().optional(),
  start_time: z.string().nullable().optional(),
  end_time: z.string().nullable().optional(),
  created_at: z.string().optional(),
});

const backupTaskTagSchema = z.object({
  task_id: uuidSchema,
  tag_id: uuidSchema,
});

const backupRecurringSchema = z.object({
  id: uuidSchema,
  title: z.string().min(1).max(300),
  description: z.string().max(10000).nullable().optional(),
  priority: z.enum(['high', 'medium', 'low']).optional(),
  project_id: uuidSchema.nullable().optional(),
  tag_ids: z.array(uuidSchema).nullable().optional(),
  start_time: z.string().nullable().optional(),
  end_time: z.string().nullable().optional(),
  recurrence_type: z.enum(['daily', 'weekdays', 'weekly', 'monthly', 'yearly']),
  interval_value: z.number().int().min(1).max(365).optional(),
  days_of_week: z.array(z.number().int().min(0).max(6)).nullable().optional(),
  day_of_month: z.number().int().min(1).max(31).nullable().optional(),
  month_of_year: z.number().int().min(1).max(12).nullable().optional(),
  start_date: z.string().nullable().optional(),
  end_date: z.string().nullable().optional(),
  max_occurrences: z.number().int().min(1).max(1000).nullable().optional(),
  is_active: z.boolean().optional(),
  created_at: z.string().optional(),
});

const backupAttachmentSchema = z.object({
  id: uuidSchema,
  task_id: uuidSchema,
  file_name: z.string().min(1).max(500),
  file_size: z.number().nullable().optional(),
  mime_type: z.string().nullable().optional(),
  uploaded_at: z.string().optional(),
  download_url: z.string().nullable().optional(),
});

export const backupDataSchema = z.object({
  projects: z.array(backupProjectSchema).max(1000),
  tags: z.array(backupTagSchema).max(1000),
  tasks: z.array(backupTaskSchema).max(10000),
  task_tags: z.array(backupTaskTagSchema).max(30000),
  recurring_tasks: z.array(backupRecurringSchema).max(1000),
  attachments: z.array(backupAttachmentSchema).max(5000).optional(),
});

export const backupPayloadSchema = z.object({
  backup_version: z.literal('1.0'),
  exported_at: z.string().min(1),
  checksum_sha256: z.string().regex(/^[a-f0-9]{64}$/i, 'Invalid SHA-256 checksum'),
  data: backupDataSchema,
});

export type BackupData = z.infer<typeof backupDataSchema>;
export type BackupPayload = z.infer<typeof backupPayloadSchema>;
