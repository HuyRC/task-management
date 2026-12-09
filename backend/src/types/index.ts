import type { Request } from 'express';

export interface AuthUser {
  id: string;
  sessionId: string | null;
}

export interface AuthRequest extends Request {
  user: AuthUser;
}

export type TaskStatus = 'todo' | 'in_progress' | 'completed' | 'overdue';
export type TaskPriority = 'high' | 'medium' | 'low';

export interface Tag {
  id: string;
  name: string;
  color: string | null;
}

export interface Task {
  id: string;
  user_id: string;
  project_id: string | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  start_date: string;
  due_date: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  /** Tags joined via task_tags junction table */
  task_tags: { tag_id: string; tags: Tag }[];
}

