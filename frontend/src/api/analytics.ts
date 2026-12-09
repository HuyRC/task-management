import { apiJson } from './client';

export interface WeekDataPoint {
  week: string;      // "YYYY-Www"
  total: number;     // tasks with due_date in that week
  completed: number; // status=completed, completed_at in that week
  overdue: number;   // status=overdue, due_date in that week
}

export interface StatusDataPoint {
  status: string;
  count: number;
}

export interface CurrentWeek {
  total: number;
  completed: number;
  overdue: number;
}

export interface ThroughputPoint {
  week: string;
  completed: number;
}

export interface PriorityPoint {
  priority: 'high' | 'medium' | 'low';
  open: number;
  completed: number;
  overdue: number;
}

export interface TimeOfDayPoint {
  bucket: 'morning' | 'afternoon' | 'evening' | 'night';
  count: number;
}

import type { RecurrenceType } from '../types';

export interface ActiveRecurringRule {
  id: string;
  title: string;
  recurrence_type: RecurrenceType;
  interval_value: number;
  days_of_week: number[] | null;
  day_of_month: number | null;
  month_of_year: number | null;
  start_time: string | null;
  start_date: string | null;
  next_occurrence: string | null;
}

export interface RecurringStats {
  active_rules: number;
  active_rule_list: ActiveRecurringRule[];
  recurring_total: number;
  recurring_completed: number;
  one_off_total: number;
  one_off_completed: number;
}

export interface TagStat {
  id: string;
  name: string;
  color: string | null;
  total: number;
  completed: number;
}

export interface ProjectWorkload {
  id: string | null;
  name: string | null;
  color: string | null;
  status: string | null;
  is_archived: boolean;
  total: number;
  todo: number;
  in_progress: number;
  completed: number;
  overdue: number;
}

export interface AnalyticsData {
  total_tasks: number;
  total_completed: number;
  completion_rate: number | null;  // completed / (completed + overdue) %
  avg_completion_days: number | null;
  avg_completion_sample: number;
  current_week: CurrentWeek;
  completed_per_week: WeekDataPoint[];
  throughput_per_week: ThroughputPoint[];
  status_distribution: StatusDataPoint[];
  priority_distribution: PriorityPoint[];
  time_of_day: TimeOfDayPoint[];
  recurring: RecurringStats;
  tags: TagStat[];
  projects: ProjectWorkload[];
}

export function fetchAnalytics(): Promise<AnalyticsData> {
  return apiJson<AnalyticsData>('/tasks/analytics');
}

