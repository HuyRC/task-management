import { apiJson } from './client';

export interface AiDecomposedTask {
  title: string;
  description: string;
  priority: 'high' | 'medium' | 'low';
  estimated_days: number;
  selected?: boolean;
}

export interface DecomposeProjectPayload {
  project_name: string;
  project_description?: string;
  language?: 'vi' | 'en';
}

export interface ParsedQuickRecurrence {
  recurrence_type: 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly';
  interval_value?: number;
  days_of_week?: number[] | null;
  day_of_month?: number | null;
  month_of_year?: number | null;
  end_date?: string | null;
  max_occurrences?: number | null;
}

export interface ParsedQuickTask {
  title: string;
  description: string | null;
  priority: 'high' | 'medium' | 'low';
  start_date: string;
  due_date: string | null;
  start_time: string | null;
  end_time: string | null;
  project_id: string | null;
  tag_ids: string[];
  recurrence?: ParsedQuickRecurrence | null;
}

export interface ParsedQuickProject {
  name: string;
  description: string | null;
  color: string | null;
  due_date: string | null;
  tasks?: ParsedQuickTask[];
}

export interface QuickAiParseResult {
  tasks: ParsedQuickTask[];
  projects: ParsedQuickProject[];
}

export interface ParseQuickTaskPayload {
  text?: string;
  current_date?: string;
  current_time?: string;
  projects?: { id: string; name: string }[];
  tags?: { id: string; name: string }[];
  image?: {
    data: string;
    mime_type: string;
  };
  audio?: {
    data: string;
    mime_type: string;
  };
  language?: 'vi' | 'en';
}

const AI_TIMEOUT_MS = 30_000;

export async function warmupAiModels(): Promise<void> {
  await apiJson<void>('/ai/warmup', {
    method: 'GET',
    fallbackError: 'AI warmup failed',
  }).catch(() => undefined);
}

export async function decomposeProjectAI(
  payload: DecomposeProjectPayload
): Promise<AiDecomposedTask[]> {
  const data = await apiJson<{ tasks: AiDecomposedTask[] }>('/ai/decompose', {
    method: 'POST',
    body: JSON.stringify(payload),
    timeoutMs: AI_TIMEOUT_MS,
    fallbackError: 'AI decompose failed',
  });
  return data.tasks.map((t) => ({ ...t, selected: true }));
}

export async function parseQuickTaskAI(
  payload: ParseQuickTaskPayload,
  signal?: AbortSignal
): Promise<QuickAiParseResult> {
  const data = await apiJson<unknown>('/ai/quick-task', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
    timeoutMs: AI_TIMEOUT_MS,
    fallbackError: 'Không thể phân tích task bằng AI',
  });
  if (data && typeof data === 'object' && ('tasks' in data || 'projects' in data)) {
    const obj = data as { tasks?: ParsedQuickTask[]; projects?: ParsedQuickProject[] };
    return {
      tasks: Array.isArray(obj.tasks) ? obj.tasks : [],
      projects: Array.isArray(obj.projects) ? obj.projects : [],
    };
  }
  if (Array.isArray(data)) {
    return { tasks: data as ParsedQuickTask[], projects: [] };
  }
  if (data && typeof data === 'object' && 'title' in data) {
    return { tasks: [data as ParsedQuickTask], projects: [] };
  }
  return { tasks: [], projects: [] };
}

export type TimeBucketId = 'early_morning' | 'morning' | 'noon' | 'afternoon' | 'evening';

export type ReasonChipIcon =
  | 'study'
  | 'deep_work'
  | 'sport'
  | 'errand'
  | 'social'
  | 'relax'
  | 'general'
  | 'history'
  | 'tag'
  | 'calendar'
  | 'sunrise'
  | 'sun'
  | 'sunset'
  | 'moon'
  | 'clock';

export interface ReasonChip {
  icon: ReasonChipIcon;
  label: string;
}

export interface TimeSlotSuggestion {
  start_time: string;
  end_time: string;
  bucket: TimeBucketId;
  bucket_label: string;
  score: number;
  confidence: 'high' | 'medium' | 'low';
  source: 'history' | 'ai' | 'fallback';
  reason: string;
  reason_chips?: ReasonChip[];
}

export interface SuggestTimeSlotPayload {
  exclude_task_id?: string | null;
  title?: string;
  description?: string;
  priority?: 'high' | 'medium' | 'low';
  project_id?: string | null;
  tag_ids?: string[];
  tag_names?: string[];
  target_date: string;
  current_date?: string;
  current_time_minutes?: number;
  timezone_offset_minutes?: number;
  duration_minutes?: number;
  language?: 'vi' | 'en';
}

export interface SuggestTimeSlotResponse {
  suggestions: TimeSlotSuggestion[];
  source: 'history' | 'ai' | 'fallback';
  sample_count: number;
}

export async function suggestTimeSlotsAI(
  payload: SuggestTimeSlotPayload,
  signal?: AbortSignal
): Promise<SuggestTimeSlotResponse> {
  return apiJson<SuggestTimeSlotResponse>('/ai/suggest-time-slot', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
    timeoutMs: AI_TIMEOUT_MS,
    fallbackError: 'Không thể gợi ý khung giờ',
  });
}

export interface GuideChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export type GuideView = 'list' | 'kanban' | 'month' | 'week' | 'day' | 'agenda';

export interface GuideChatPayload {
  message: string;
  history?: GuideChatMessage[];
  current_route?: string;
  current_view?: GuideView;
  language?: 'vi' | 'en';
}

export interface GuideChatResponse {
  reply: string;
  provider?: 'groq' | 'gemini';
}

export async function sendGuideChatMessage(
  payload: GuideChatPayload,
  signal?: AbortSignal
): Promise<GuideChatResponse> {
  return apiJson<GuideChatResponse>('/ai/chat', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
    timeoutMs: AI_TIMEOUT_MS,
    fallbackError: 'Không thể kết nối trợ lý AI',
  });
}
