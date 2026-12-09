import { z } from 'zod';

export const projectStatusSchema = z.enum(['active', 'on_hold', 'completed']);
export type ProjectStatus = z.infer<typeof projectStatusSchema>;

export const createProjectSchema = z.object({
  name: z.string().trim().min(1, 'Project name is required').max(100),
  description: z.string().trim().max(500).optional().nullable(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a valid hex color').optional().nullable(),
  status: projectStatusSchema.optional().default('active'),
  due_date: z.string().optional().nullable(),
  is_archived: z.boolean().optional().default(false),
});

export const updateProjectSchema = z.object({
  name: z.string().trim().min(1, 'Project name is required').max(100).optional(),
  description: z.string().trim().max(500).optional().nullable(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a valid hex color').optional().nullable(),
  status: projectStatusSchema.optional(),
  due_date: z.string().optional().nullable(),
  is_archived: z.boolean().optional(),
});

export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;

