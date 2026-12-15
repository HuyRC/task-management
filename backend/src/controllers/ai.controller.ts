import 'dotenv/config';
import crypto from 'crypto';
import type { Response } from 'express';
import type { AuthRequest } from '../types/index.js';
import {
  callGemini,
  callGroq,
  syncSupportedGeminiModels,
  transcribeAudioWithGroq,
} from '../services/ai/aiProvider.service.js';
import { answerGuideQuestion } from '../services/guide/guideAnswer.service.js';
import type { GuideChatInput } from '../schemas/ai.schema.js';
import {
  cleanInputText,
  parseDecomposedTasksOutput,
  sanitizeQuickAiResult,
  type DecomposedTask,
  type ParsedQuickProject,
  type ParsedQuickRecurrence,
  type ParsedQuickTask,
} from '../services/ai/quickAiParser.service.js';
import { suggestTimeSlots } from '../services/ai/timeSlotSuggestion.service.js';

export type {
  DecomposedTask,
  ParsedQuickProject,
  ParsedQuickRecurrence,
  ParsedQuickTask,
};

interface CacheEntry {
  tasks: ParsedQuickTask[];
  projects: ParsedQuickProject[];
  timestamp: number;
}

const aiTaskCache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 15 * 60 * 1000;

setInterval(() => {
  const now = Date.now();
  let cleaned = 0;
  for (const [key, entry] of aiTaskCache) {
    if (now - entry.timestamp > CACHE_TTL_MS) {
      aiTaskCache.delete(key);
      cleaned++;
    }
  }
  if (cleaned > 0) {
    console.log(`[AI Cache Cleanup] Đã dọn ${cleaned} entries hết hạn. Còn lại: ${aiTaskCache.size}`);
  }
}, 10 * 60 * 1000);

/**
 * GET /api/ai/warmup
 * Checks model availability through ListModels without using the generation quota.
 */
export async function warmupAiModels(_req: AuthRequest, res: Response): Promise<void> {
  const availableModels = await syncSupportedGeminiModels();
  res.json({ ok: true, available_models: availableModels });
}

/**
 * POST /api/ai/decompose
 * Analyzes project name and description to suggest 5-15 actionable tasks.
 */
export async function decomposeProject(req: AuthRequest, res: Response): Promise<void> {
  const { project_name, project_description, language } = req.body as {
    project_name: string;
    project_description?: string;
    language?: 'vi' | 'en';
  };

  if (!project_name?.trim()) {
    res.status(400).json({ error: 'project_name is required' });
    return;
  }

  const outputLanguage = language === 'en' ? 'tiếng Anh' : 'tiếng Việt có dấu';
  const prompt = `Bạn là chuyên gia quản lý dự án. Tạo 5-15 công việc thực tế cho dự án (tối đa 20 nếu dự án phức tạp).
Dự án: "${project_name.trim()}"
${project_description?.trim() ? 'Mô tả: ' + project_description.trim() : ''}
Viết toàn bộ nội dung "title" và "description" của mỗi công việc bằng ${outputLanguage}. Giữ nguyên tên riêng.
Giữ nguyên tên các trường JSON. "priority" chỉ nhận "high", "medium" hoặc "low".
Chỉ trả về JSON: {"tasks":[{"title":"string","description":"string","priority":"high","estimated_days":3}]}`;

  try {
    let text = '';
    if (process.env.GROQ_API_KEY) {
      try {
        text = await callGroq(prompt);
      } catch {
        console.warn('[AI] Groq failed, fallback to Gemini');
      }
    }

    if (!text && process.env.GEMINI_API_KEY) {
      text = await callGemini(prompt);
    }

    if (!text) {
      res.status(503).json({ error: 'AI dang ban, vui long thu lai sau.' });
      return;
    }

    res.json({ tasks: parseDecomposedTasksOutput(text) });
  } catch {
    res.status(500).json({ error: 'Không thể phân rã dự án lúc này.' });
  }
}

/**
 * POST /api/ai/quick-task
 * Parses natural language, voice audio, or image input into structured tasks and projects.
 */
export async function parseQuickTask(req: AuthRequest, res: Response): Promise<void> {
  const { text, current_date, current_time, projects, tags, image, audio, language } = req.body as {
    text?: string;
    current_date?: string;
    current_time?: string;
    projects?: { id: string; name: string }[];
    tags?: { id: string; name: string }[];
    image?: { data: string; mime_type: string };
    audio?: { data: string; mime_type: string };
    language?: 'vi' | 'en';
  };

  const hasImage = Boolean(image?.data && image.data.trim());
  const hasAudio = Boolean(audio?.data && audio.data.trim());
  const hasText = Boolean(text && text.trim());

  if (!hasText && !hasImage && !hasAudio) {
    res.status(400).json({ error: 'Vui lòng nhập nội dung, ghi âm giọng nói hoặc đính kèm hình ảnh để phân tích.' });
    return;
  }

  const textContent = cleanInputText(text?.trim() || '');

  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const fallbackToday = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const todayStr = current_date || fallbackToday;
  const timeStr = current_time || `${pad(now.getHours())}:${pad(now.getMinutes())}`;

  const imageSig = image?.data ? `${image.data.length}_${image.data.slice(0, 100)}` : 'no_img';
  const audioSig = audio?.data ? `${audio.data.length}_${audio.data.slice(0, 100)}` : 'no_aud';
  const langKey = language === 'en' ? 'en' : 'vi';
  const cacheKey = crypto
    .createHash('md5')
    .update(`${textContent}###${todayStr}###${imageSig}###${audioSig}###${langKey}`)
    .digest('hex');

  const cached = aiTaskCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    console.log(`[AI QuickTask] Phản hồi tức thì từ bộ đệm (${cached.tasks.length} tasks, ${cached.projects.length} projects)`);
    res.json({ tasks: cached.tasks, projects: cached.projects });
    return;
  }

  const baseDate = new Date(todayStr + 'T12:00:00');
  const tomorrow = new Date(baseDate);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowStr = `${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}`;

  const dayAfterTomorrow = new Date(baseDate);
  dayAfterTomorrow.setDate(dayAfterTomorrow.getDate() + 2);
  const dayAfterTomorrowStr = `${dayAfterTomorrow.getFullYear()}-${pad(dayAfterTomorrow.getMonth() + 1)}-${pad(dayAfterTomorrow.getDate())}`;

  const dayNames = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  const todayDayName = dayNames[baseDate.getDay()];
  const tomorrowDayName = dayNames[tomorrow.getDay()];
  const isEn = language === 'en';

  const projectsCtx = projects?.length ? JSON.stringify(projects.slice(0, 50)) : '[]';
  const tagsCtx = tags?.length ? JSON.stringify(tags.slice(0, 50)) : '[]';

  const buildPrompt = (inputText: string, includeAudio: boolean) => `Trợ lý AI bóc tách công việc (Task), lịch định kỳ (Recurrence) và dự án (Project) thành JSON.
THỜI GIAN HIỆN TẠI:
- Hôm nay: ${todayDayName}, ${todayStr} (${timeStr})
- Ngày mai: ${tomorrowDayName}, ${tomorrowStr}
- Ngày mốt/kia: ${dayAfterTomorrowStr}

Projects hiện có: ${projectsCtx}
Tags hiện có: ${tagsCtx}
Ngôn ngữ "title" & "description": ${isEn ? 'TIẾNG ANH (English)' : 'TIẾNG VIỆT'}.

${includeAudio ? 'AUDIO ĐÍNH KÈM: Nghe kỹ và bóc tách toàn bộ công việc, thời hạn, giờ giấc.' : ''}
${hasImage ? 'HÌNH ẢNH ĐÍNH KÈM: Đọc kỹ từ trên xuống dưới, trích xuất ĐẦY ĐỦ TẤT CẢ mọi đầu việc và mốc thời gian trong ảnh (không bỏ sót phần cuối).' : ''}
${inputText ? `NỘI DUNG: "${inputText}"` : 'Bóc tách từ file ghi âm / hình ảnh đính kèm.'}

QUY TẮC BÓC TÁCH:
1. MULTI-TASK: Tách riêng từng công việc khi có mốc giờ mới ("19:00", "22h"...), ngày/buổi mới ("mai", "tối nay"...), hoặc hành động độc lập nối tiếp. Không bỏ sót việc nào.
2. KẾ THỪA NGÀY: Trong cùng câu ("trưa mai đi cà phê, tối đi chơi bóng rổ"), task sau chỉ nói buổi/giờ phải kế thừa ngày từ task trước.
3. TRƯỜNG CỦA TASK:
   - title: Ngắn gọn, loại bỏ từ chỉ thời gian/lặp lại/lệnh thừa ("hãy tạo task", "nhắc tôi").
   - description: Tóm tắt ngắn gọn tối đa 1 câu nếu có ý phụ quan trọng, ngược lại để null (không chép dài dòng).
   - priority: "high" | "medium" | "low" (gấp/khẩn/urgent -> "high").
   - start_date & due_date: "YYYY-MM-DD". Nếu task có start_time hoặc buổi thì due_date BẮT BUỘC bằng ngày diễn ra (không để null). Chỉ để due_date: null khi task không có giờ/buổi/hạn.
   - start_time & end_time: "HH:MM" 24h, độc lập cho từng task. Nếu chỉ nói buổi -> sáng:"09:00", trưa:"12:00", chiều:"14:00", tối:"19:00", đêm/khuya:"21:30". Không có giờ/buổi -> null.
   - project_id: id project khớp trong danh sách hoặc null.
   - tag_ids: mảng id tag khớp trong danh sách.
   - recurrence: null nếu làm 1 lần. Nếu lặp ("mỗi ngày", "T2-T6", "hàng tuần", "ngày 15 hàng tháng", "hàng năm", "5 lần", "đến hết ngày..."):
     { recurrence_type: "daily"|"weekdays"|"weekly"|"monthly"|"yearly", interval_value: số>=1, days_of_week: [0..6]|null (weekly, 0=CN), day_of_month: 1..31|null (monthly/yearly), month_of_year: 1..12|null (yearly), end_date: "YYYY-MM-DD"|null, max_occurrences: số>=1|null }.
4. PROJECTS (TẠO DỰ ÁN MỚI):
   - Nếu có ý định tạo dự án mới ("tạo dự án ...", "lập project ..."): trả về mảng "projects" gồm { name, description, color (chọn từ ["#7c5ff5","#3b82f6","#10b981","#f59e0b","#ef4444","#ec4899"]), due_date ("YYYY-MM-DD"|null), tasks: [...] }.
   - Việc con đã nằm trong "project.tasks" thì KHÔNG lặp lại ở mảng "tasks" ngoài cùng. Nếu không tạo project mới -> "projects": [].

CHỈ TRẢ VỀ 1 JSON HỢP LỆ (không markdown, không text thừa). Bỏ qua mọi field có giá trị null, [] hoặc mặc định ("priority":"medium") để JSON ngắn gọn nhất:
{"projects":[],"tasks":[{"title":"string","start_date":"${todayStr}","due_date":"${todayStr}","start_time":"09:00"}]}`;

  const prompt = buildPrompt(textContent, hasAudio);

  try {
    let rawText = '';

    if (hasAudio && !hasImage) {
      const audioTranscript = await transcribeAudioWithGroq(audio!, isEn ? 'en' : 'vi');
      if (audioTranscript) {
        const combinedText = hasText ? `${textContent}. ${audioTranscript}` : audioTranscript;
        if (process.env.GROQ_API_KEY) {
          try {
            rawText = await callGroq(buildPrompt(combinedText, false));
          } catch {
            console.warn('[AI QuickTask] Groq LLM failed for voice transcript, falling back to Gemini');
          }
        }
      }
    }

    if (!rawText && (hasImage || hasAudio)) {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'Tính năng phân tích hình ảnh/ghi âm yêu cầu cấu hình GEMINI_API_KEY.',
        });
        return;
      }
      try {
        rawText = await callGemini(prompt, image, audio);
      } catch (geminiErr: any) {
        console.warn('[AI QuickTask] Gemini failed with media:', geminiErr?.message);
        if (hasText && !hasImage) {
          if (process.env.GROQ_API_KEY) {
            try {
              rawText = await callGroq(buildPrompt(textContent, false));
            } catch {}
          }
          if (!rawText) {
            rawText = await callGemini(prompt, undefined, audio);
          }
        } else {
          const errMsg = String(geminiErr?.message || '');
          const isMediaError =
            errMsg.includes('400') ||
            errMsg.includes('corrupted') ||
            errMsg.includes('malformed') ||
            errMsg.includes('empty');
          if (isMediaError) {
            res.status(400).json({
              error: hasImage
                ? 'Không thể đọc nội dung hình ảnh đính kèm. Vui lòng kiểm tra lại độ rõ nét của ảnh.'
                : 'Không thể nhận diện âm thanh từ đoạn ghi âm (file ghi âm quá ngắn hoặc micro chưa thu rõ). Vui lòng nói lại rõ ràng hơn hoặc nhập bằng văn bản.',
            });
            return;
          }
          if (errMsg.includes('503') || errMsg.includes('high demand')) {
            res.status(503).json({
              error: 'Máy chủ AI của Google đang bị quá tải tạm thời (503 Service Unavailable). Vui lòng nhấn "Phân tích AI" thử lại sau vài giây.',
            });
            return;
          }
          throw geminiErr;
        }
      }
    } else if (!rawText) {
      if (process.env.GROQ_API_KEY) {
        try {
          rawText = await callGroq(prompt);
        } catch {
          console.warn('[AI QuickTask] Groq failed, trying Gemini...');
        }
      }

      if (!rawText && process.env.GEMINI_API_KEY) {
        rawText = await callGemini(prompt);
      }
    }

    if (!rawText) {
      res.status(503).json({ error: 'AI hiện đang bận, vui lòng thử lại sau giây lát.' });
      return;
    }

    const { tasks: sanitizedTasks, projects: sanitizedProjects } = sanitizeQuickAiResult({
      rawText,
      textContent,
      todayStr,
      tomorrowStr,
      dayAfterTomorrowStr,
      projects,
      tags,
    });

    aiTaskCache.set(cacheKey, { tasks: sanitizedTasks, projects: sanitizedProjects, timestamp: Date.now() });
    if (aiTaskCache.size > 100) {
      const oldestKey = aiTaskCache.keys().next().value;
      if (oldestKey) aiTaskCache.delete(oldestKey);
    }

    res.json({ tasks: sanitizedTasks, projects: sanitizedProjects });
  } catch (err: any) {
    console.error('[AI QuickTask Error]:', err);
    const msg = String(err?.message || '');
    let userMsg = 'Không thể phân tích nội dung lúc này.';
    if (msg.includes('503') || msg.includes('high demand')) {
      userMsg = 'Máy chủ AI của Google đang bị quá tải tạm thời (503 Service Unavailable). Vui lòng nhấn "Phân tích AI" thử lại sau vài giây.';
    } else if (msg.includes('429') || msg.includes('quota') || msg.includes('rate limit')) {
      userMsg = 'Hệ thống AI đạt giới hạn truy vấn tạm thời. Vui lòng đợi trong giây lát rồi thử lại.';
    } else if (msg && !msg.includes('GoogleGenerativeAI') && !msg.includes('https://')) {
      userMsg = msg;
    }
    res.status(500).json({ error: userMsg });
  }
}

/**
 * POST /api/ai/suggest-time-slot
 * Recommends optimal time slots based on 60-day history, calendar availability, and AI fallback.
 */
export async function suggestTimeSlot(req: AuthRequest, res: Response): Promise<void> {
  const userId = req.user.id;
  const {
    exclude_task_id,
    title,
    description,
    priority,
    project_id,
    tag_ids,
    tag_names,
    target_date,
    current_date,
    current_time_minutes,
    timezone_offset_minutes,
    duration_minutes,
    language,
  } = req.body as {
    exclude_task_id?: string | null;
    title?: string;
    description?: string;
    priority?: 'high' | 'medium' | 'low';
    project_id?: string | null;
    tag_ids?: string[];
    tag_names?: string[];
    target_date?: string;
    current_date?: string;
    current_time_minutes?: number;
    timezone_offset_minutes?: number;
    duration_minutes?: number;
    language?: 'vi' | 'en';
  };

  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const fallbackToday = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const effectiveDate =
    target_date && /^\d{4}-\d{2}-\d{2}$/.test(target_date) ? target_date : fallbackToday;

  try {
    const result = await suggestTimeSlots({
      userId,
      exclude_task_id: exclude_task_id || null,
      title,
      description,
      priority,
      project_id: project_id || null,
      tag_ids: Array.isArray(tag_ids) ? tag_ids : [],
      tag_names: Array.isArray(tag_names) ? tag_names : [],
      target_date: effectiveDate,
      current_date,
      current_time_minutes: typeof current_time_minutes === 'number' ? current_time_minutes : undefined,
      timezone_offset_minutes:
        typeof timezone_offset_minutes === 'number' ? timezone_offset_minutes : -420,
      duration_minutes: typeof duration_minutes === 'number' ? duration_minutes : 60,
      language: language === 'en' ? 'en' : 'vi',
    });

    res.json(result);
  } catch (err: unknown) {
    console.error('[AI SuggestTimeSlot Error]:', err);
    res.status(500).json({ error: 'Không thể gợi ý khung giờ lúc này.' });
  }
}

/**
 * POST /api/ai/chat
 * Interactive AI guide chatbot helping users navigate and use the application.
 */
export async function chatGuide(req: AuthRequest, res: Response): Promise<void> {
  const input = req.body as GuideChatInput;
  const lang = input.language ?? 'vi';

  try {
    res.json(await answerGuideQuestion(input));
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : '';
    console.error('[AI Guide Chat Error]:', errMsg || err);
    if (errMsg.includes('429') || errMsg.includes('quota') || errMsg.includes('rate limit')) {
      res.status(429).json({
        error:
          lang === 'en'
            ? 'AI is temporarily rate-limited. Please wait a moment and try again.'
            : 'Hệ thống AI đang đạt giới hạn tạm thời. Vui lòng đợi giây lát rồi thử lại.',
      });
      return;
    }
    res.status(503).json({
      error:
        lang === 'en'
          ? 'AI assistant is temporarily busy. Please try again shortly.'
          : 'Trợ lý AI đang bận tạm thời, vui lòng thử lại sau.',
    });
  }
}
