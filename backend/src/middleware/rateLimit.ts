import rateLimit from 'express-rate-limit';
import type { Request } from 'express';
import type { AuthRequest } from '../types/index.js';

function getUserKey(req: Request): string {
  const userId = (req as Partial<AuthRequest>).user?.id;
  return userId ? `user:${userId}` : `anon:${req.ip ?? 'unknown'}`;
}

function rateLimitMessage(message: string) {
  return {
    error: message,
    code: 'RATE_LIMIT_EXCEEDED',
  };
}

/** Global API limiter: 120 requests per minute per IP. */
export const globalApiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: rateLimitMessage('Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút.'),
});

/** AI endpoints per-minute limiter: 20 requests per minute per authenticated user. */
export const aiMinuteLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: getUserKey,
  message: rateLimitMessage('Bạn đã dùng tính năng AI quá nhanh. Vui lòng đợi 1 phút rồi thử lại.'),
});

/** AI endpoints hourly limiter: 80 requests per hour per authenticated user. */
export const aiHourlyLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 80,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: getUserKey,
  message: rateLimitMessage('Bạn đã đạt giới hạn sử dụng AI trong giờ này. Vui lòng thử lại sau.'),
});

/** Sensitive account actions (sessions, avatar): 20 requests per 15 minutes per user. */
export const accountSensitiveLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: getUserKey,
  message: rateLimitMessage('Quá nhiều yêu cầu thay đổi tài khoản. Vui lòng thử lại sau ít phút.'),
});

/** Data backup export limiter: 5 requests per 15 minutes per user. */
export const backupExportLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: getUserKey,
  message: rateLimitMessage('Bạn chỉ có thể tạo bản sao lưu tối đa 5 lần mỗi 15 phút.'),
});

/** Data backup restore limiter: 5 requests per 15 minutes per user. */
export const backupRestoreLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: getUserKey,
  message: rateLimitMessage('Bạn chỉ có thể khôi phục dữ liệu tối đa 5 lần mỗi 15 phút.'),
});

/** User feedback email limiter: 5 requests per 15 minutes per user. */
export const feedbackLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: getUserKey,
  message: rateLimitMessage('Bạn chỉ có thể gửi phản hồi tối đa 5 lần mỗi 15 phút.'),
});
