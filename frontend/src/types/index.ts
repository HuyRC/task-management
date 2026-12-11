export type TaskStatus = 'todo' | 'in_progress' | 'completed' | 'overdue';
export type TaskPriority = 'high' | 'medium' | 'low';
export type ProjectStatus = 'active' | 'on_hold' | 'completed';

export interface Project {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  color: string | null;
  status: ProjectStatus;
  due_date: string | null;
  is_archived: boolean;
  created_at: string;
  task_count?: number;
  completed_count?: number;
}

export interface CreateProjectPayload {
  name: string;
  description?: string;
  color?: string;
  status?: ProjectStatus;
  due_date?: string | null;
  is_archived?: boolean;
}

export type UpdateProjectPayload = Partial<CreateProjectPayload>;

export interface Tag {
  id: string;
  name: string;
  color: string | null;
}

export interface Task {
  id: string;
  user_id: string;
  project_id: string | null;
  project?: Pick<Project, 'id' | 'name' | 'color'> | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  start_date: string;       // YYYY-MM-DD
  due_date: string | null;  // YYYY-MM-DD
  start_time: string | null; // HH:MM (null = all day)
  end_time: string | null;   // HH:MM (null = all day)
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  recurring_rule_id?: string | null;
  task_tags: { tag_id: string; tags: Tag }[];
  attachment_count?: number;
}

export type RecurrenceType = 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly';

export interface RecurringTask {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  priority: TaskPriority;
  project_id: string | null;
  project?: Pick<Project, 'id' | 'name' | 'color'> | null;
  tag_ids: string[];
  start_time: string | null;
  end_time: string | null;
  recurrence_type: RecurrenceType;
  interval_value: number;
  days_of_week: number[] | null;
  day_of_month: number | null;
  month_of_year: number | null;
  start_date: string;
  end_date: string | null;
  max_occurrences: number | null;
  occurrences: number;
  is_active: boolean;
  last_generated: string | null;
  next_occurrence: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateRecurringPayload {
  title: string;
  description?: string | null;
  priority?: TaskPriority;
  project_id?: string | null;
  tag_ids?: string[];
  start_time?: string | null;
  end_time?: string | null;
  recurrence_type: RecurrenceType;
  interval_value?: number;
  days_of_week?: number[] | null;
  day_of_month?: number | null;
  month_of_year?: number | null;
  start_date?: string;
  end_date?: string | null;
  max_occurrences?: number | null;
  is_active?: boolean;
}

export type UpdateRecurringPayload = Partial<CreateRecurringPayload>;

export interface CreateTaskPayload {
  title: string;
  description?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  start_date?: string;
  due_date?: string | null;
  project_id?: string | null;
  tag_ids?: string[];
  start_time?: string | null; // HH:MM
  end_time?: string | null;   // HH:MM
}

export type UpdateTaskPayload = Partial<CreateTaskPayload>;

export interface Attachment {
  id: string;
  task_id: string;
  user_id: string;
  storage_path: string;   // {user_id}/{uuid}-{filename}
  file_name: string;      // original filename for display
  file_size: number | null;
  mime_type: string | null;
  uploaded_at: string;
}

export interface ApiError {
  error: string;
  details?: Record<string, string[]>;
}

export interface Notification {
  id: string;
  user_id: string;
  task_id: string | null;
  type: 'due_soon' | 'overdue' | string;
  title: string;
  body: string | null;
  is_read: boolean;
  created_at: string;
  task?: {
    id: string;
    title: string;
    status: TaskStatus;
    priority: TaskPriority;
    due_date: string | null;
  } | null;
}

