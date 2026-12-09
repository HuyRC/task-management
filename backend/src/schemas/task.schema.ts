import { z } from 'zod';

const taskStatusValues = ['todo', 'in_progress', 'completed', 'overdue'] as const;
const taskPriorityValues = ['high', 'medium', 'low'] as const;

// ISO date string YYYY-MM-DD (accepts YYYY-MM-DD or ISO timestamp YYYY-MM-DDTHH:mm:ss...)
const dateString = z
  .string()
  .transform((val) => (val && val.includes('T') ? val.split('T')[0] : val))
  .pipe(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'));

// HH:MM, H:MM, or HH:MM:SS time string (PostgreSQL returns HH:MM:SS)
const timeString = z
  .string()
  .regex(/^\d{1,2}:\d{2}(:\d{2})?$/, 'Time must be in HH:MM format')
  .transform((val) => {
    const parts = val.split(':');
    return `${parts[0].padStart(2, '0')}:${parts[1]}${parts[2] ? `:${parts[2]}` : ''}`;
  });

// Base object (shared fields) — NO refine, so .partial() works on it
const taskBaseSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(255),
  description: z.string().trim().max(5000).optional(),
  status: z.enum(taskStatusValues).default('todo'),
  priority: z.enum(taskPriorityValues).default('medium'),
  start_date: dateString.optional(),
  due_date: dateString.optional().nullable(),
  project_id: z.string().uuid().optional().nullable(),
  tag_ids: z.array(z.string().uuid()).optional(),
  start_time: timeString.optional().nullable(),
  end_time: timeString.optional().nullable(),
});

const dateOrderCheck = (data: { start_date?: string; due_date?: string | null }) => {
  if (data.start_date && data.due_date) {
    return data.due_date >= data.start_date;
  }
  return true;
};
const dateOrderError = { message: 'due_date must be on or after start_date', path: ['due_date'] };

const timeOrderCheck = (data: {
  start_date?: string;
  due_date?: string | null;
  start_time?: string | null;
  end_time?: string | null;
}) => {
  // Validate time ordering only when dates are identical and both times are provided
  if (
    data.start_date &&
    data.due_date &&
    data.start_date === data.due_date &&
    data.start_time &&
    data.end_time
  ) {
    return data.end_time >= data.start_time;
  }
  return true;
};
const timeOrderError = { message: 'end_time must be on or after start_time when on the same day', path: ['end_time'] };

export const createTaskSchema = taskBaseSchema
  .refine(dateOrderCheck, dateOrderError)
  .refine(timeOrderCheck, timeOrderError);

export const updateTaskSchema = taskBaseSchema.partial()
  .refine(dateOrderCheck, dateOrderError)
  .refine(timeOrderCheck, timeOrderError);

export const createTasksBatchSchema = z.object({
  tasks: z.array(createTaskSchema).min(1).max(100),
});

export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type CreateTasksBatchInput = z.infer<typeof createTasksBatchSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
