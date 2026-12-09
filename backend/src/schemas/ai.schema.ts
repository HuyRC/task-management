import { z } from 'zod';

export const decomposeProjectSchema = z.object({
  project_name: z.string().trim().min(1, 'project_name is required').max(300),
  project_description: z.string().max(5000).optional(),
  language: z.enum(['vi', 'en']).optional(),
});

const mediaInputSchema = z.object({
  data: z.string().min(1),
  mime_type: z.string().min(1).max(100),
});

export const quickTaskSchema = z.object({
  text: z.string().max(10000).optional(),
  current_date: z.string().max(30).optional(),
  current_time: z.string().max(30).optional(),
  projects: z.array(z.object({ id: z.string(), name: z.string() })).max(200).optional(),
  tags: z.array(z.object({ id: z.string(), name: z.string() })).max(200).optional(),
  image: mediaInputSchema.optional(),
  audio: mediaInputSchema.optional(),
  language: z.enum(['vi', 'en']).optional(),
});

export const suggestTimeSlotSchema = z.object({
  exclude_task_id: z.string().uuid().nullable().optional(),
  title: z.string().max(500).optional(),
  description: z.string().max(5000).optional(),
  priority: z.enum(['high', 'medium', 'low']).optional(),
  project_id: z.string().uuid().nullable().optional(),
  tag_ids: z.array(z.string()).max(50).optional(),
  tag_names: z.array(z.string()).max(50).optional(),
  target_date: z.string().min(1).max(30),
  current_date: z.string().max(30).optional(),
  current_time_minutes: z.number().int().min(0).max(1440).optional(),
  timezone_offset_minutes: z.number().int().min(-840).max(840).optional(),
  duration_minutes: z.number().int().min(1).max(1440).optional(),
  language: z.enum(['vi', 'en']).optional(),
});

export const chatGuideSchema = z.object({
  message: z.string().trim().min(1, 'message is required').max(2000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().trim().min(1).max(2000),
      })
    )
    .max(12)
    .optional(),
  current_route: z.string().max(200).optional(),
  current_view: z.enum(['list', 'kanban', 'month', 'week', 'day', 'agenda']).optional(),
  language: z.enum(['vi', 'en']).optional(),
});

export type GuideChatInput = z.infer<typeof chatGuideSchema>;
