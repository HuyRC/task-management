export interface DecomposedTask {
  title: string;
  description: string;
  priority: 'high' | 'medium' | 'low';
  estimated_days: number;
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

const ALLOWED_PROJECT_COLORS = new Set([
  '#7c5ff5', '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#ec4899',
]);

export function parseDecomposedTasksOutput(text: string): DecomposedTask[] {
  let parsed: { tasks: DecomposedTask[] };
  try {
    parsed = JSON.parse(text);
  } catch {
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) throw new Error('Invalid JSON from AI');
    parsed = JSON.parse(match[0]);
  }

  if (!Array.isArray(parsed?.tasks)) {
    throw new Error('Invalid response structure from AI');
  }

  return parsed.tasks
    .filter((t) => t?.title?.trim())
    .slice(0, 20)
    .map((t) => ({
      title: String(t.title).trim().slice(0, 200),
      description: String(t.description ?? '').trim().slice(0, 1000),
      priority: (['high', 'medium', 'low'] as const).includes(t.priority) ? t.priority : 'medium',
      estimated_days: Math.max(1, Math.min(30, Number(t.estimated_days) || 1)),
    }));
}

export function parseQuickTaskJson(rawText: string): { tasks: any[]; projects: any[] } {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/, '')
    .replace(/```$/g, '')
    .trim();

  const extractFromObj = (p: any): { tasks: any[]; projects: any[] } | null => {
    if (!p || typeof p !== 'object') return null;
    if (Array.isArray(p.tasks) || Array.isArray(p.projects) || p.project) {
      return {
        tasks: Array.isArray(p.tasks) ? p.tasks : [],
        projects: Array.isArray(p.projects) ? p.projects : p.project ? [p.project] : [],
      };
    }
    if (Array.isArray(p)) return { tasks: p, projects: [] };
    if (p.title) return { tasks: [p], projects: [] };
    if (p.name) return { tasks: [], projects: [p] };
    return null;
  };

  // 1. Direct standard parse
  try {
    const res = extractFromObj(JSON.parse(cleaned));
    if (res) return res;
  } catch {}

  // 2. Fix missing commas between objects and trailing commas
  try {
    const fixed = cleaned
      .replace(/}\s*\{/g, '},{')
      .replace(/,\s*([\]}])/g, '$1');
    const res = extractFromObj(JSON.parse(fixed));
    if (res) return res;
  } catch {}

  // 3. Extract individual valid JSON objects using regex (recovers truncated or malformed responses)
  const tasks: any[] = [];
  const projects: any[] = [];
  const regex = /\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(cleaned)) !== null) {
    try {
      const fixed = match[0].replace(/,\s*([\]}])/g, '$1');
      const obj = JSON.parse(fixed);
      if (obj.title) {
        tasks.push(obj);
      } else if (obj.name && !obj.title) {
        projects.push(obj);
      } else if (Array.isArray(obj.tasks) || Array.isArray(obj.projects)) {
        if (Array.isArray(obj.tasks)) tasks.push(...obj.tasks);
        if (Array.isArray(obj.projects)) projects.push(...obj.projects);
      }
    } catch {}
  }

  return { tasks, projects };
}

export function cleanInputText(text: string): string {
  if (!text) return '';
  return text
    .replace(/(\d{1,2})\s*:\s*(\d{2})/g, '$1:$2')
    .replace(/\s+/g, ' ')
    .trim();
}

function padTime(t?: string | null): string | null {
  if (!t) return null;
  const match = t.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return null;
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

function matchVn(reStr: string, str: string): boolean {
  return new RegExp(`(?:^|[^\\p{L}\\p{N}])(${reStr})(?:[^\\p{L}\\p{N}]|$)`, 'iu').test(str);
}

function matchTime(str: string): RegExpMatchArray | null {
  return str.match(/\b(\d{1,2})\s*(?:giờ|h|g|:)\s*(\d{0,2})\b/i);
}

/**
 * Normalizes dates, times, recurrence, and project and tag references from the AI response.
 */
export function sanitizeQuickAiResult(params: {
  rawText: string;
  textContent: string;
  todayStr: string;
  tomorrowStr: string;
  dayAfterTomorrowStr: string;
  projects?: { id: string; name: string }[];
  tags?: { id: string; name: string }[];
}): { tasks: ParsedQuickTask[]; projects: ParsedQuickProject[] } {
  const { rawText, textContent, todayStr, tomorrowStr, dayAfterTomorrowStr, projects, tags } = params;

  const parsedJson = parseQuickTaskJson(rawText);
  let rawList = parsedJson.tasks;
  const rawProjects = parsedJson.projects;
  if (rawList.length === 0 && rawProjects.length === 0) {
    rawList = [{ title: textContent || 'Công việc mới', priority: 'medium', start_date: todayStr, due_date: null }];
  }

  const validTagIds = new Set((tags || []).map((t) => t.id));
  const validProjectIds = new Set((projects || []).map((p) => p.id));

  const explicitDateMatch = textContent.match(/\b(?:ngày\s+)?(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})\b/i);
  let defaultDateFromPrompt: string | null = null;
  if (explicitDateMatch) {
    const d = explicitDateMatch[1].padStart(2, '0');
    const m = explicitDateMatch[2].padStart(2, '0');
    const y = explicitDateMatch[3];
    defaultDateFromPrompt = `${y}-${m}-${d}`;
  }

  const primaryRegex = /[,;\n]+|\s+(?:và|rồi|sau đó|tiếp theo|kế tiếp)\s+/i;
  const rawSegments = textContent ? textContent.split(primaryRegex).map((s) => s.trim()).filter(Boolean) : [];

  const sanitizeTaskItem = (item: any, idx: number, allowSegmentOverride = true): ParsedQuickTask => {
    const itemTitle = String(item.title || textContent || `Công việc #${idx + 1}`).trim();

    let itemStartDate = item.start_date || defaultDateFromPrompt || todayStr;
    let itemDueDate = item.due_date || (defaultDateFromPrompt ? defaultDateFromPrompt : null);

    if (allowSegmentOverride) {
      if (rawList.length === 1 && rawProjects.length === 0) {
        if (matchVn('ngày mai|chiều mai|sáng mai|tối mai|trưa mai|mai', textContent)) {
          itemStartDate = tomorrowStr;
          itemDueDate = tomorrowStr;
        } else if (matchVn('ngày kia|ngày mốt|mốt', textContent)) {
          itemStartDate = dayAfterTomorrowStr;
          itemDueDate = dayAfterTomorrowStr;
        } else if (matchVn('hôm nay|chiều nay|sáng nay|tối nay|trưa nay', textContent)) {
          itemStartDate = todayStr;
          itemDueDate = todayStr;
        }
      } else if (rawSegments.length === rawList.length && rawSegments[idx]) {
        const taskSeg = rawSegments[idx].toLowerCase();
        if (matchVn('ngày mai|chiều mai|sáng mai|tối mai|trưa mai|mai', taskSeg)) {
          itemStartDate = tomorrowStr;
          itemDueDate = tomorrowStr;
        } else if (matchVn('ngày kia|ngày mốt|mốt', taskSeg)) {
          itemStartDate = dayAfterTomorrowStr;
          itemDueDate = dayAfterTomorrowStr;
        } else if (matchVn('hôm nay|chiều nay|sáng nay|tối nay|trưa nay', taskSeg)) {
          itemStartDate = todayStr;
          itemDueDate = todayStr;
        }
      }
    }

    let finalStartTime = padTime(item.start_time);
    const contextToCheck = (rawSegments.length === rawList.length ? rawSegments[idx] : itemTitle).toLowerCase();
    const specificTimeMatch = matchTime(contextToCheck);

    if (!finalStartTime) {
      if (specificTimeMatch) {
        const h = specificTimeMatch[1].padStart(2, '0');
        const m = (specificTimeMatch[2] || '00').padStart(2, '0');
        finalStartTime = `${h}:${m}`;
      } else if (matchVn('đêm|khuya', contextToCheck)) finalStartTime = '21:30';
      else if (matchVn('tối', contextToCheck)) finalStartTime = '19:00';
      else if (matchVn('chiều', contextToCheck)) finalStartTime = '14:00';
      else if (matchVn('trưa', contextToCheck)) finalStartTime = '12:00';
      else if (matchVn('sáng', contextToCheck)) finalStartTime = '09:00';
    }

    if (finalStartTime && !itemDueDate) {
      itemDueDate = itemStartDate || todayStr;
    }
    if (itemDueDate && !itemStartDate) {
      itemStartDate = itemDueDate;
    }
    if (itemStartDate && itemDueDate && itemStartDate > itemDueDate) {
      itemStartDate = itemDueDate;
    }

    const formattedTitle = itemTitle.charAt(0).toUpperCase() + itemTitle.slice(1);
    const validProjectId = item.project_id && validProjectIds.has(item.project_id) ? item.project_id : null;
    const validTags = Array.isArray(item.tag_ids)
      ? item.tag_ids.filter((id: string) => validTagIds.has(id))
      : [];

    let validRecurrence: ParsedQuickRecurrence | null = null;
    const rawRec = item.recurrence;
    if (rawRec && typeof rawRec === 'object') {
      const validTypes = ['daily', 'weekdays', 'weekly', 'monthly', 'yearly'] as const;
      if (validTypes.includes(rawRec.recurrence_type)) {
        const recType = rawRec.recurrence_type as ParsedQuickRecurrence['recurrence_type'];
        const rawInterval = Number(rawRec.interval_value);
        const intervalVal = Number.isInteger(rawInterval) ? Math.min(365, Math.max(1, rawInterval)) : 1;

        const [sy, sm, sd] = itemStartDate.split('-').map(Number);
        const startDow = new Date(sy, sm - 1, sd, 12, 0, 0, 0).getDay();

        let daysOfWeek: number[] | null = null;
        if (recType === 'weekly') {
          const parsedDows: number[] = Array.isArray(rawRec.days_of_week)
            ? Array.from(
                new Set<number>(
                  rawRec.days_of_week
                    .map((d: unknown) => Number(d))
                    .filter((d: number) => Number.isInteger(d) && d >= 0 && d <= 6)
                )
              )
            : [];
          daysOfWeek = parsedDows.length > 0 ? parsedDows : [startDow];
        }

        let dayOfMonth: number | null = null;
        if (recType === 'monthly' || recType === 'yearly') {
          const rawDom = Number(rawRec.day_of_month);
          dayOfMonth = Number.isInteger(rawDom) && rawDom >= 1 && rawDom <= 31 ? rawDom : sd;
        }

        let monthOfYear: number | null = null;
        if (recType === 'yearly') {
          const rawMoy = Number(rawRec.month_of_year);
          monthOfYear = Number.isInteger(rawMoy) && rawMoy >= 1 && rawMoy <= 12 ? rawMoy : sm;
        }

        const rawEndDate = typeof rawRec.end_date === 'string' ? rawRec.end_date.slice(0, 10) : null;
        const endDate =
          rawEndDate && /^\d{4}-\d{2}-\d{2}$/.test(rawEndDate) && rawEndDate >= itemStartDate
            ? rawEndDate
            : null;

        const rawMaxOcc = Number(rawRec.max_occurrences);
        const maxOccurrences =
          Number.isInteger(rawMaxOcc) && rawMaxOcc >= 1 && rawMaxOcc <= 1000 ? rawMaxOcc : null;

        validRecurrence = {
          recurrence_type: recType,
          interval_value: intervalVal,
          days_of_week: daysOfWeek,
          day_of_month: dayOfMonth,
          month_of_year: monthOfYear,
          end_date: endDate,
          max_occurrences: maxOccurrences,
        };
      }
    }

    const rawEndTime = finalStartTime ? padTime(item.end_time) : null;
    const finalEndTime =
      rawEndTime && finalStartTime && rawEndTime < finalStartTime ? null : rawEndTime;

    return {
      title: formattedTitle.slice(0, 200),
      description: item.description ? String(item.description).trim().slice(0, 1000) : null,
      priority: (['high', 'medium', 'low'] as const).includes(item.priority) ? item.priority : 'medium',
      start_date: itemStartDate,
      due_date: itemDueDate,
      start_time: finalStartTime,
      end_time: finalEndTime,
      project_id: validProjectId,
      tag_ids: validTags,
      recurrence: validRecurrence,
    };
  };

  const sanitizedTasks: ParsedQuickTask[] = rawList.map((item: any, idx: number) =>
    sanitizeTaskItem(item, idx, true)
  );

  const sanitizedProjects: ParsedQuickProject[] = rawProjects
    .filter((p: any) => p && typeof p.name === 'string' && p.name.trim())
    .map((p: any) => {
      const rawColor = typeof p.color === 'string' ? p.color.trim().toLowerCase() : '';
      const color = ALLOWED_PROJECT_COLORS.has(rawColor) ? rawColor : '#7c5ff5';
      const rawDue = typeof p.due_date === 'string' ? p.due_date.slice(0, 10) : null;
      const dueDate = rawDue && /^\d{4}-\d{2}-\d{2}$/.test(rawDue) ? rawDue : null;
      const childTasks = Array.isArray(p.tasks)
        ? p.tasks.map((ct: any, cIdx: number) => sanitizeTaskItem(ct, cIdx, false))
        : [];
      const cleanName = String(p.name).trim();
      return {
        name: (cleanName.charAt(0).toUpperCase() + cleanName.slice(1)).slice(0, 100),
        description: p.description ? String(p.description).trim().slice(0, 500) : null,
        color,
        due_date: dueDate,
        tasks: childTasks,
      };
    });

  return { tasks: sanitizedTasks, projects: sanitizedProjects };
}
