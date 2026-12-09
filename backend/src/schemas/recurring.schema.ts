import { z } from 'zod';

export const recurrenceTypes = ['daily', 'weekdays', 'weekly', 'monthly', 'yearly'] as const;
const taskPriorityValues = ['high', 'medium', 'low'] as const;

const dateString = z
  .string()
  .transform((val) => (val && val.includes('T') ? val.split('T')[0] : val))
  .pipe(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'));

const timeString = z
  .string()
  .regex(/^\d{1,2}:\d{2}(:\d{2})?$/, 'Time must be in HH:MM format')
  .transform((val) => {
    const parts = val.split(':');
    return `${parts[0].padStart(2, '0')}:${parts[1]}${parts[2] ? `:${parts[2]}` : ''}`;
  });

const recurringBaseSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(255),
  description: z.string().trim().max(5000).optional().nullable(),
  priority: z.enum(taskPriorityValues).default('medium'),
  project_id: z.string().uuid().optional().nullable(),
  tag_ids: z.array(z.string().uuid()).default([]),
  start_time: timeString.optional().nullable(),
  end_time: timeString.optional().nullable(),

  recurrence_type: z.enum(recurrenceTypes),
  interval_value: z.number().int().min(1).max(365).default(1),
  days_of_week: z.array(z.number().int().min(0).max(6)).optional().nullable(),
  day_of_month: z.number().int().min(1).max(31).optional().nullable(),
  month_of_year: z.number().int().min(1).max(12).optional().nullable(),

  start_date: dateString.optional(),
  end_date: dateString.optional().nullable(),
  max_occurrences: z.number().int().min(1).max(1000).optional().nullable(),
  is_active: z.boolean().default(true),
});

const dateOrderCheck = (data: { start_date?: string; end_date?: string | null }) => {
  if (data.start_date && data.end_date) {
    return data.end_date >= data.start_date;
  }
  return true;
};

const timeOrderCheck = (data: { start_time?: string | null; end_time?: string | null }) => {
  if (data.start_time && data.end_time) {
    return data.end_time >= data.start_time;
  }
  return true;
};

const weeklyDaysCheck = (data: {
  recurrence_type?: (typeof recurrenceTypes)[number];
  days_of_week?: number[] | null;
}) => {
  if (data.recurrence_type === 'weekly' && Array.isArray(data.days_of_week)) {
    return data.days_of_week.length > 0;
  }
  return true;
};

export const createRecurringSchema = recurringBaseSchema
  .refine(dateOrderCheck, { message: 'end_date must be on or after start_date', path: ['end_date'] })
  .refine(timeOrderCheck, { message: 'end_time must be on or after start_time', path: ['end_time'] })
  .refine(weeklyDaysCheck, { message: 'days_of_week must contain at least 1 day for weekly recurrence', path: ['days_of_week'] });

export const updateRecurringSchema = recurringBaseSchema
  .partial()
  .refine(dateOrderCheck, { message: 'end_date must be on or after start_date', path: ['end_date'] })
  .refine(timeOrderCheck, { message: 'end_time must be on or after start_time', path: ['end_time'] })
  .refine(weeklyDaysCheck, { message: 'days_of_week must contain at least 1 day for weekly recurrence', path: ['days_of_week'] });

export const createRecurringBatchSchema = z.object({
  rules: z.array(createRecurringSchema).min(1).max(50),
});

export type CreateRecurringInput = z.infer<typeof createRecurringSchema>;
export type CreateRecurringBatchInput = z.infer<typeof createRecurringBatchSchema>;
export type UpdateRecurringInput = z.infer<typeof updateRecurringSchema>;
