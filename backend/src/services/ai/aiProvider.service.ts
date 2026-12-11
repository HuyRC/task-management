import { GoogleGenerativeAI } from '@google/generative-ai';

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY ?? '');

/**
 * Executes chat completion request against Groq's high-speed inference API.
 */
export async function callGroq(
  prompt: string,
  options?: { maxTokens?: number }
): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error('GROQ_API_KEY not configured');
  const maxTokens = options?.maxTokens ?? 4096;

  // Try the smaller model first to reduce latency.
  const models = [
    { name: 'openai/gpt-oss-20b', timeoutMs: 4500 },
    { name: 'openai/gpt-oss-120b', timeoutMs: 6500 },
    { name: 'qwen/qwen3.8-27b', timeoutMs: 6500 },
  ];
  let lastErr: unknown;

  for (const { name: model, timeoutMs } of models) {
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify({
          model,
          messages: [
            {
              role: 'system',
              content:
                'You are a professional project management assistant. Always respond with valid JSON only conforming to the schema. Do not include markdown codeblocks or any additional text.',
            },
            { role: 'user', content: prompt },
          ],
          temperature: 0.1,
          max_tokens: maxTokens,
          response_format: { type: 'json_object' },
        }),
      });

      if (!res.ok) {
        const err = (await res.json().catch(() => ({ error: { message: res.statusText } }))) as any;
        throw new Error(`Groq error ${res.status}: ${err?.error?.message ?? res.statusText}`);
      }

      const data = (await res.json()) as { choices: { message: { content: string } }[] };
      const content = data.choices[0]?.message?.content ?? '';
      if (content) return content;
    } catch (err: unknown) {
      lastErr = err;
      console.warn(`[AI] Groq model ${model} failed:`, err instanceof Error ? err.message : err);
    }
  }

  throw lastErr;
}

/**
 * Transcribes audio with Groq Whisper.
 */
export async function transcribeAudioWithGroq(
  audio: { data: string; mime_type: string },
  lang: 'vi' | 'en' = 'vi'
): Promise<string | null> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey || !audio?.data) return null;

  try {
    const base64Data = (
      audio.data.includes(',') ? audio.data.split(',')[1] : audio.data
    ).replace(/\s+/g, '');

    const buffer = Buffer.from(base64Data, 'base64');
    if (buffer.length < 1000) return null;

    const mime = (audio.mime_type || 'audio/webm').split(';')[0].trim().toLowerCase();
    const ext = mime.includes('mp4') ? 'mp4' : mime.includes('ogg') ? 'ogg' : 'webm';

    const blob = new Blob([buffer], { type: mime });
    const formData = new FormData();
    formData.append('file', blob, `voice.${ext}`);
    formData.append('model', 'whisper-large-v3-turbo');
    formData.append('language', lang);

    const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      signal: AbortSignal.timeout(8000),
      body: formData,
    });

    if (!res.ok) {
      console.warn('[AI] Groq Whisper failed status:', res.status);
      return null;
    }

    const data = (await res.json()) as { text?: string };
    return data.text ? data.text.trim() : null;
  } catch (err: unknown) {
    console.warn('[AI] Groq Whisper error:', err instanceof Error ? err.message : err);
    return null;
  }
}

// Dynamic Model Health Tracker & Adaptive Circuit Breaker
export interface ModelDefinition {
  name: string;
  tier: 1 | 2 | 3;
  description: string;
}

export interface ModelHealth {
  name: string;
  tier: 1 | 2 | 3;
  consecutiveFailures: number;
  lastFailedAt: number;
  lastSuccessAt: number;
  avgLatencyMs: number;
  successCount: number;
  quotaExhaustedUntil: number;
  cooldownUntil: number;
  unsupportedUntil: number;
}

export const INITIAL_MODEL_DEFS: ModelDefinition[] = [
  // Tier 1: Flash-Lite models
  { name: 'gemini-flash-lite-latest', tier: 1, description: 'Flash-Lite mới nhất, siêu tốc ~1.1s, quota khủng' },
  { name: 'gemini-3.5-flash-lite', tier: 1, description: 'Flash-Lite 3.5 ổn định, quota 1.500 req/ngày' },
  { name: 'gemini-3.1-flash-lite', tier: 1, description: 'Flash-Lite 3.1 dự phòng nhanh' },

  // Tier 2: Standard Flash models for OCR and reasoning
  { name: 'gemini-3.8-flash', tier: 2, description: 'Flash 3.8 mạnh nhất, OCR tiếng Việt cực đỉnh' },
  { name: 'gemini-3.6-flash', tier: 2, description: 'Flash 3.6 cao cấp' },
  { name: 'gemini-3.5-flash', tier: 2, description: 'Flash 3.5 tiêu chuẩn cao' },
  { name: 'gemini-3-flash-preview', tier: 2, description: 'Flash 3 Preview ổn định, OCR xuất sắc' },

  // Tier 3: Last-resort model
  { name: 'gemma-4-31b-it', tier: 3, description: 'Open weights model từ Google, dự phòng tin cậy' },
];

export const INITIAL_MODELS = INITIAL_MODEL_DEFS.map((m) => m.name);

export const modelHealthMap = new Map<string, ModelHealth>(
  INITIAL_MODEL_DEFS.map((def) => [
    def.name,
    {
      name: def.name,
      tier: def.tier,
      consecutiveFailures: 0,
      lastFailedAt: 0,
      lastSuccessAt: 0,
      avgLatencyMs: 0,
      successCount: 0,
      quotaExhaustedUntil: 0,
      cooldownUntil: 0,
      unsupportedUntil: 0,
    },
  ])
);

const UNSUPPORTED_LOCK_MS = 24 * 60 * 60 * 1000; // Missing or unsupported model
const MINUTE_QUOTA_LOCK_MS = 60 * 1000;          // Requests or tokens per minute
const DAILY_QUOTA_LOCK_MS = 12 * 60 * 60 * 1000; // Default cooldown for daily request limits
const SYNC_INTERVAL_MS = 60 * 60 * 1000;         // Minimum interval between ListModels requests

let lastModelSyncAt = 0;
let inFlightModelSync: Promise<void> | null = null;

/**
 * Checks model availability through ListModels without using the generation quota.
 * Skips missing models and models without generateContent support for 24 hours.
 */
export async function syncSupportedGeminiModels(force = false): Promise<string[]> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return getPrioritizedModels();

  const now = Date.now();
  if (!force && lastModelSyncAt > 0 && now - lastModelSyncAt < SYNC_INTERVAL_MS) {
    return getPrioritizedModels().filter((m) => {
      const h = modelHealthMap.get(m);
      return !h || h.unsupportedUntil <= now;
    });
  }

  if (inFlightModelSync) {
    await inFlightModelSync;
    return getPrioritizedModels().filter((m) => {
      const h = modelHealthMap.get(m);
      return !h || h.unsupportedUntil <= Date.now();
    });
  }

  inFlightModelSync = (async () => {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (!res.ok) {
        console.warn(`[AI Sync] ListModels API trả về status ${res.status}`);
        return;
      }

      const data = (await res.json()) as {
        models?: { name?: string; supportedGenerationMethods?: string[] }[];
      };
      if (!Array.isArray(data.models) || data.models.length === 0) return;

      const supportedSet = new Set(
        data.models
          .filter((m) => m.name && (!m.supportedGenerationMethods || m.supportedGenerationMethods.includes('generateContent')))
          .map((m) => m.name!.replace(/^models\//, ''))
      );

      const syncTime = Date.now();
      const disabledList: string[] = [];
      for (const def of INITIAL_MODEL_DEFS) {
        const stat = modelHealthMap.get(def.name);
        if (!stat) continue;
        if (!supportedSet.has(def.name)) {
          stat.unsupportedUntil = syncTime + UNSUPPORTED_LOCK_MS;
          disabledList.push(def.name);
        } else if (stat.unsupportedUntil > 0) {
          stat.unsupportedUntil = 0;
        }
      }

      lastModelSyncAt = syncTime;
      const activeCount = INITIAL_MODEL_DEFS.length - disabledList.length;
      console.log(
        `[AI Sync] Duyệt model hoàn tất: ${activeCount}/${INITIAL_MODEL_DEFS.length} khả dụng.` +
          (disabledList.length > 0 ? ` Cách ly 24h: ${disabledList.join(', ')}` : '')
      );
    } catch (err: unknown) {
      console.warn('[AI Sync] Không thể duyệt ListModels:', err instanceof Error ? err.message : err);
    } finally {
      inFlightModelSync = null;
    }
  })();

  await inFlightModelSync;
  const after = Date.now();
  return getPrioritizedModels().filter((m) => {
    const h = modelHealthMap.get(m);
    return !h || h.unsupportedUntil <= after;
  });
}

/**
 * Ranks models by availability, quota, cooldown, tier, failures, and latency.
 */
export function getPrioritizedModels(): string[] {
  const now = Date.now();

  return Array.from(modelHealthMap.values())
    .sort((a, b) => {
      const aUnsupported = a.unsupportedUntil > now;
      const bUnsupported = b.unsupportedUntil > now;
      if (aUnsupported !== bUnsupported) {
        return aUnsupported ? 1 : -1;
      }

      const aQuotaLocked = a.quotaExhaustedUntil > now;
      const bQuotaLocked = b.quotaExhaustedUntil > now;
      if (aQuotaLocked !== bQuotaLocked) {
        return aQuotaLocked ? 1 : -1;
      }

      const aCooldown = a.cooldownUntil > now;
      const bCooldown = b.cooldownUntil > now;
      if (aCooldown !== bCooldown) {
        return aCooldown ? 1 : -1;
      }

      if (a.tier !== b.tier) {
        return a.tier - b.tier;
      }

      if (a.consecutiveFailures !== b.consecutiveFailures) {
        return a.consecutiveFailures - b.consecutiveFailures;
      }

      if (a.avgLatencyMs > 0 && b.avgLatencyMs > 0 && a.avgLatencyMs !== b.avgLatencyMs) {
        return a.avgLatencyMs - b.avgLatencyMs;
      }

      return INITIAL_MODELS.indexOf(a.name) - INITIAL_MODELS.indexOf(b.name);
    })
    .map((m) => m.name);
}

export function recordModelSuccess(name: string, latencyMs: number) {
  const stat = modelHealthMap.get(name);
  if (!stat) return;
  stat.consecutiveFailures = 0;
  stat.lastSuccessAt = Date.now();
  stat.successCount++;
  stat.avgLatencyMs = stat.avgLatencyMs === 0 ? latencyMs : Math.round(stat.avgLatencyMs * 0.7 + latencyMs * 0.3);
  stat.cooldownUntil = 0;
  stat.quotaExhaustedUntil = 0;
  stat.unsupportedUntil = 0;
  if (process.env.NODE_ENV !== 'production') {
    console.log(`[AI] ${name} (Tier ${stat.tier}) OK (${latencyMs}ms)`);
  }
}

export function recordModelFailure(name: string, err: unknown) {
  const stat = modelHealthMap.get(name);
  if (!stat) return;
  const now = Date.now();
  stat.consecutiveFailures++;
  stat.lastFailedAt = now;

  const errMsg = err instanceof Error ? err.message : String(err || '');
  const detailsStr =
    err && typeof err === 'object' && 'errorDetails' in err
      ? JSON.stringify((err as any).errorDetails ?? '')
      : '';
  const combinedMsg = `${errMsg} ${detailsStr}`;
  const lowerMsg = combinedMsg.toLowerCase();

  // Skip missing or unsupported models for 24 hours.
  if (
    lowerMsg.includes('404') ||
    lowerMsg.includes('not found') ||
    lowerMsg.includes('is not supported')
  ) {
    stat.unsupportedUntil = now + UNSUPPORTED_LOCK_MS;
    console.warn(
      `[AI Model Guard] 🚫 Model ${name} (Tier ${stat.tier}) không khả dụng (404/Not Found). Gắn isUnsupported trong 24h.`
    );
    return;
  }

  // Use different cooldowns for per-minute and daily quota errors.
  if (lowerMsg.includes('429') || lowerMsg.includes('quota') || lowerMsg.includes('resource_exhausted')) {
    const match =
      combinedMsg.match(/retry(?:Delay|After)[\s'":=]+([0-9.]+)\s*s/i) ||
      combinedMsg.match(/retry after ([0-9.]+)s/i);
    const parsedSeconds = match && match[1] ? parseFloat(match[1]) : NaN;

    const isMinuteLimit =
      lowerMsg.includes('perminute') ||
      lowerMsg.includes('per minute') ||
      lowerMsg.includes('rpm') ||
      lowerMsg.includes('tpm') ||
      (!isNaN(parsedSeconds) && parsedSeconds > 0 && parsedSeconds <= 120);

    let lockMs = DAILY_QUOTA_LOCK_MS;
    if (isMinuteLimit) {
      lockMs = MINUTE_QUOTA_LOCK_MS;
    } else if (!isNaN(parsedSeconds) && parsedSeconds > 0) {
      const clampedSec = Math.min(Math.max(parsedSeconds, 60), 24 * 60 * 60);
      lockMs = clampedSec * 1000;
    }

    stat.quotaExhaustedUntil = now + lockMs;
    const label = lockMs <= 120 * 1000 ? `${Math.round(lockMs / 1000)}s (phút)` : `${(lockMs / 3600000).toFixed(1)}h (ngày)`;
    console.warn(
      `[AI Quota Tracker] ⚠️ Model ${name} (Tier ${stat.tier}) hết hạn ngạch (429). Tự động khóa ${label}.`
    );
    return;
  }

  // Back off for five minutes when the provider is overloaded.
  if (lowerMsg.includes('503') || lowerMsg.includes('high demand') || lowerMsg.includes('unavailable')) {
    stat.cooldownUntil = now + 5 * 60 * 1000;
    console.warn(
      `[AI Circuit Breaker] ⏳ Model ${name} (Tier ${stat.tier}) quá tải 503. Tạm thời cách ly 5 phút để chuyển model khác.`
    );
    return;
  }

  console.warn(
    `[AI Health] Model ${name} (Tier ${stat.tier}) gặp lỗi (${stat.consecutiveFailures} lần liên tiếp): ${errMsg.slice(0, 120)}`
  );
}

/**
 * Provider: Google Gemini API (Multimodal Vision & Audio).
 * Selects fallbacks using model health and quota limits.
 */
export async function callGemini(
  prompt: string,
  image?: { data: string; mime_type: string },
  audio?: { data: string; mime_type: string }
): Promise<string> {
  const dynamicModels = getPrioritizedModels();
  let lastErr: unknown;

  const contents: any[] = [];
  if (image?.data) {
    const base64Data = (
      image.data.includes(',') ? image.data.split(',')[1] : image.data
    ).replace(/\s+/g, '');
    const mimeType = image.mime_type || 'image/jpeg';
    contents.push({
      inlineData: {
        data: base64Data,
        mimeType,
      },
    });
  }

  if (audio?.data) {
    const base64Data = (
      audio.data.includes(',') ? audio.data.split(',')[1] : audio.data
    ).replace(/\s+/g, '');

    let cleanMime = (audio.mime_type || 'audio/webm').split(';')[0].trim().toLowerCase();
    if (!cleanMime || cleanMime.startsWith('audio/*')) cleanMime = 'audio/webm';
    // MediaRecorder's audio-only MP4 uses the same container as M4A.
    if (cleanMime === 'audio/mp4' || cleanMime === 'audio/x-m4a') cleanMime = 'audio/m4a';

    if (base64Data.length > 1000) {
      contents.push({
        inlineData: {
          data: base64Data,
          mimeType: cleanMime,
        },
      });
    }
  }

  contents.push(prompt);
  const finalContents = contents.length === 1 ? prompt : contents;
  const timeoutMs = image?.data ? 15000 : 10000;

  for (const modelName of dynamicModels) {
    const health = modelHealthMap.get(modelName);
    const checkNow = Date.now();
    if (
      health &&
      (health.unsupportedUntil > checkNow ||
        health.quotaExhaustedUntil > checkNow ||
        health.cooldownUntil > checkNow)
    ) {
      continue;
    }

    for (let attempt = 0; attempt < 2; attempt++) {
      const t0 = Date.now();
      try {
        const model = genAI.getGenerativeModel({
          model: modelName,
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.1,
            maxOutputTokens: 8192,
          },
        });

        const apiCall = model.generateContent(finalContents);
        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error(`Model ${modelName} timed out after ${timeoutMs / 1000}s`)), timeoutMs)
        );

        const result = (await Promise.race([apiCall, timeoutPromise])) as any;
        const finishReason = result.response?.candidates?.[0]?.finishReason;
        if (finishReason === 'MAX_TOKENS') {
          console.warn(`[AI Warning] Model ${modelName} chạm trần maxOutputTokens (8192), phản hồi có thể bị cắt cụt.`);
        }
        const text = result.response.text();
        const latency = Date.now() - t0;

        recordModelSuccess(modelName, latency);
        return text;
      } catch (err: unknown) {
        const errMsg = err instanceof Error ? err.message : String(err || '');
        const isQuota = errMsg.includes('429') || errMsg.includes('quota') || errMsg.includes('RESOURCE_EXHAUSTED');
        const isSpike503 = errMsg.includes('503') || errMsg.includes('high demand');

        recordModelFailure(modelName, err);
        lastErr = err;

        if (isQuota) {
          break;
        }

        if (isSpike503 && attempt === 0) {
          console.warn(`[AI] Model ${modelName} gặp 503 spike, đang tự động thử lại sau 1200ms...`);
          await new Promise((res) => setTimeout(res, 1200));
          continue;
        }

        break;
      }
    }
  }

  const finalMsg = lastErr instanceof Error ? lastErr.message : String(lastErr || '');
  if (finalMsg.includes('503') || finalMsg.includes('high demand')) {
    throw new Error('Máy chủ AI của Google hiện đang quá tải tạm thời (503 Service Unavailable). Vui lòng thử lại sau vài giây.');
  }
  if (finalMsg.includes('429') || finalMsg.includes('quota') || finalMsg.includes('rate limit')) {
    throw new Error('Hệ thống AI đạt giới hạn truy vấn tạm thời. Vui lòng đợi trong giây lát rồi thử lại.');
  }
  throw lastErr;
}

export interface ChatTurnMessage {
  role: 'user' | 'assistant';
  content: string;
}

async function callGroqChat(
  systemPrompt: string,
  messages: ChatTurnMessage[],
  maxTokens: number,
  deadline: number
): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error('GROQ_API_KEY not configured');

  const models = [
    { name: 'openai/gpt-oss-20b', timeoutMs: 8000 },
    { name: 'openai/gpt-oss-120b', timeoutMs: 12000 },
    { name: 'qwen/qwen3.8-27b', timeoutMs: 12000 },
  ];
  let lastErr: unknown;

  for (const { name: model, timeoutMs } of models) {
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) break;
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        signal: AbortSignal.timeout(Math.min(timeoutMs, remainingMs)),
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            ...messages.map((m) => ({ role: m.role, content: m.content })),
          ],
          temperature: 0.1,
          max_tokens: maxTokens,
        }),
      });

      if (!res.ok) {
        const err = (await res.json().catch(() => ({ error: { message: res.statusText } }))) as {
          error?: { message?: string };
        };
        throw new Error(`Groq chat error ${res.status}: ${err?.error?.message ?? res.statusText}`);
      }

      const data = (await res.json()) as { choices: { message: { content: string } }[] };
      const content = data.choices[0]?.message?.content?.trim() ?? '';
      if (content) return content;
    } catch (err: unknown) {
      lastErr = err;
      console.warn(`[AI Chat] Groq model ${model} failed:`, err instanceof Error ? err.message : err);
    }
  }

  throw lastErr ?? new Error('Groq chat failed');
}

async function callGeminiChat(
  systemPrompt: string,
  messages: ChatTurnMessage[],
  maxTokens: number,
  deadline: number
): Promise<string> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY not configured');
  }

  const dynamicModels = getPrioritizedModels();
  let lastErr: unknown;
  const lastMsg = messages[messages.length - 1];
  const history = messages.slice(0, -1).map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));

  for (const modelName of dynamicModels) {
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) break;
    const health = modelHealthMap.get(modelName);
    const checkNow = Date.now();
    if (
      health &&
      (health.unsupportedUntil > checkNow ||
        health.quotaExhaustedUntil > checkNow ||
        health.cooldownUntil > checkNow)
    ) {
      continue;
    }

    const t0 = Date.now();
    try {
      const model = genAI.getGenerativeModel({
        model: modelName,
        systemInstruction: systemPrompt,
        generationConfig: {
          responseMimeType: 'text/plain',
          temperature: 0.1,
          maxOutputTokens: maxTokens,
        },
      });

      const chat = model.startChat({ history });
      const result = await chat.sendMessage(lastMsg.content, {
        timeout: Math.min(15_000, remainingMs),
      });
      const text = result.response.text().trim();
      if (text) {
        recordModelSuccess(modelName, Date.now() - t0);
        return text;
      }
    } catch (err: unknown) {
      recordModelFailure(modelName, err);
      lastErr = err;
    }
  }

  throw lastErr ?? new Error('Gemini chat failed');
}

/**
 * Multi-turn natural language AI chat with Groq primary + Gemini fallback.
 */
export async function callAiChat(params: {
  systemPrompt: string;
  messages: ChatTurnMessage[];
  maxTokens?: number;
  deadline?: number;
}): Promise<{ reply: string; provider: 'groq' | 'gemini' }> {
  const { systemPrompt, messages, maxTokens = 1024 } = params;
  // Keep retries within the browser's 30-second timeout and reserve time for Gemini.
  const startedAt = Date.now();
  const deadline = Math.min(params.deadline ?? Infinity, startedAt + 25_000);
  const groqDeadline = startedAt + Math.floor((deadline - startedAt) * 0.64);

  if (process.env.GROQ_API_KEY) {
    try {
      const reply = await callGroqChat(systemPrompt, messages, maxTokens, groqDeadline);
      return { reply, provider: 'groq' };
    } catch {
      console.warn('[AI Chat] Groq failed, falling back to Gemini');
    }
  }

  const reply = await callGeminiChat(systemPrompt, messages, maxTokens, deadline);
  return { reply, provider: 'gemini' };
}
