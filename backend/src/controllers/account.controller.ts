import type { NextFunction, Response } from 'express';
import { query } from '../config/neon.js';
import { supabase } from '../config/supabase.js';
import { ensureSessionsTable, invalidateSessionCache } from '../services/account/session.service.js';
import { exportUserBackup, restoreUserBackup } from '../services/account/backup.service.js';
import type { BackupPayload } from '../schemas/backup.schema.js';
import type { FeedbackInput } from '../schemas/feedback.schema.js';
import { prepareFeedbackImages } from '../services/account/feedbackImages.js';
import type { AuthRequest } from '../types/index.js';

const AVATAR_BUCKET = 'avatars';
const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 5 MB
const ATTACHMENT_QUOTA_BYTES = 50 * 1024 * 1024; // 50 MB

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

/** Verifies file header magic bytes match the declared image MIME type. */
function matchesImageMagicBytes(buf: Buffer, mimeType: string): boolean {
  if (buf.length < 12) return false;
  switch (mimeType) {
    case 'image/jpeg':
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    case 'image/png':
      return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    case 'image/gif':
      return buf.subarray(0, 4).toString('ascii') === 'GIF8';
    case 'image/webp':
      return (
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    default:
      return false;
  }
}

/** Removes stored avatar files except the path currently referenced by the profile. */
async function removeExistingAvatars(userId: string, keepPath: string | null = null): Promise<void> {
  const { data: files, error: listError } = await supabase.storage
    .from(AVATAR_BUCKET)
    .list(userId);

  if (listError) throw listError;
  if (!files || files.length === 0) return;

  const paths = files
    .map((file) => `${userId}/${file.name}`)
    .filter((path) => path !== keepPath);
  if (paths.length > 0) {
    const { error } = await supabase.storage.from(AVATAR_BUCKET).remove(paths);
    if (error) throw error;
  }
}

/** Masks the last segment(s) of an IPv4/IPv6 address to minimize PII exposure in API responses. */
function maskIpAddress(ip: string | null | undefined): string | null {
  if (!ip) return null;
  if (ip.includes('.')) {
    const parts = ip.split('.');
    return parts.length === 4 ? `${parts[0]}.${parts[1]}.${parts[2]}.***` : ip;
  }
  if (ip.includes(':')) {
    const parts = ip.split(':').filter(Boolean);
    return parts.length > 2 ? `${parts.slice(0, 2).join(':')}::****` : '::****';
  }
  return ip;
}

/**
 * Uploads a new user avatar (max 5 MB, JPEG/PNG/WebP/GIF) to Supabase Storage,
 * preserving existing avatars until the profile has saved the new avatar path.
 */
export async function uploadAvatar(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const userId = req.user.id;
  const contentType = (req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
  const ext = MIME_TO_EXT[contentType];

  if (!ext) {
    res.status(400).json({ error: 'Unsupported image format. Allowed: JPEG, PNG, WebP, GIF.' });
    return;
  }

  const buffer = req.body;
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    res.status(400).json({ error: 'Empty image payload' });
    return;
  }

  if (buffer.length > MAX_AVATAR_BYTES) {
    res.status(400).json({ error: 'Avatar exceeds maximum size of 5 MB' });
    return;
  }

  if (!matchesImageMagicBytes(buffer, contentType)) {
    res.status(400).json({ error: 'Invalid image file signature' });
    return;
  }

  try {
    const storagePath = `${userId}/${Date.now()}.${ext}`;
    const { error: uploadError } = await supabase.storage
      .from(AVATAR_BUCKET)
      .upload(storagePath, buffer, {
        contentType,
        upsert: true,
        cacheControl: '3600',
      });

    if (uploadError) {
      next(uploadError);
      return;
    }

    const { data: publicData } = supabase.storage
      .from(AVATAR_BUCKET)
      .getPublicUrl(storagePath);

    res.json({
      avatar_url: publicData.publicUrl,
      avatar_path: storagePath,
    });
  } catch (err: unknown) {
    next(err);
  }
}

/** Cleans up stale avatar files after the profile has saved its current avatar path. */
export async function cleanupAvatars(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const userId = req.user.id;
  const keepPath = typeof req.body?.keep_path === 'string' ? req.body.keep_path : null;
  if (keepPath && !keepPath.startsWith(`${userId}/`)) {
    res.status(400).json({ error: 'Invalid avatar path' });
    return;
  }
  try {
    await removeExistingAvatars(userId, keepPath);
    res.json({ ok: true });
  } catch (err: unknown) {
    next(err);
  }
}

/** Removes one newly uploaded avatar without affecting the user's saved avatar. */
export async function discardAvatarUpload(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const userId = req.user.id;
  const avatarPath = typeof req.body?.avatar_path === 'string' ? req.body.avatar_path : '';
  if (!avatarPath.startsWith(`${userId}/`)) {
    res.status(400).json({ error: 'Invalid avatar path' });
    return;
  }
  try {
    const { error } = await supabase.storage.from(AVATAR_BUCKET).remove([avatarPath]);
    if (error) throw error;
    res.json({ ok: true });
  } catch (err: unknown) {
    next(err);
  }
}

/**
 * Deletes the current user's avatar files from Supabase Storage.
 */
export async function deleteAvatar(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const userId = req.user.id;
  try {
    await removeExistingAvatars(userId);
    res.json({ ok: true });
  } catch (err: unknown) {
    next(err);
  }
}

/**
 * Returns the user's attachment storage usage and file count against the 50 MB quota.
 */
export async function getStorageUsage(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const userId = req.user.id;
  try {
    const result = await query(
      `SELECT COALESCE(SUM(file_size), 0)::bigint AS used_bytes, COUNT(*)::int AS file_count
       FROM attachments
       WHERE user_id = $1`,
      [userId]
    );
    const row = result.rows[0];
    res.json({
      used_bytes: Number(row?.used_bytes ?? 0),
      quota_bytes: ATTACHMENT_QUOTA_BYTES,
      file_count: Number(row?.file_count ?? 0),
    });
  } catch (err: unknown) {
    next(err);
  }
}

/**
 * Lists all attachments uploaded by the authenticated user along with their task title.
 */
export async function getUserAttachments(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const userId = req.user.id;
  try {
    const result = await query(
      `SELECT a.id, a.task_id, a.file_name, a.file_size, a.mime_type, a.uploaded_at,
              t.title AS task_title
       FROM public.attachments a
       LEFT JOIN public.tasks t ON t.id = a.task_id
       WHERE a.user_id = $1
       ORDER BY a.uploaded_at DESC`,
      [userId]
    );
    res.json(result.rows);
  } catch (err: unknown) {
    next(err);
  }
}

/**
 * Lists all active (non-revoked) sessions for the authenticated user.
 */
export async function getSessions(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const userId = req.user.id;
  const currentSessionId = req.user.sessionId;
  try {
    await ensureSessionsTable();
    const result = await query(
      `SELECT id, device_name, browser, os, device_type, ip_address, created_at, last_active_at
       FROM public.user_sessions
       WHERE user_id = $1 AND revoked_at IS NULL
       ORDER BY last_active_at DESC`,
      [userId]
    );
    const sessions = result.rows.map((row) => ({
      ...row,
      ip_address: maskIpAddress(row.ip_address as string | null | undefined),
      is_current: currentSessionId !== null && row.id === currentSessionId,
    }));
    res.json(sessions);
  } catch (err: unknown) {
    next(err);
  }
}

/**
 * Revokes a single session owned by the authenticated user.
 */
export async function revokeSession(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const userId = req.user.id;
  const rawId = String(req.params.id ?? '');
  const targetId = rawId === 'current' ? req.user.sessionId : rawId;
  if (!targetId) {
    res.json({ ok: true, revoked_current: true });
    return;
  }
  try {
    await ensureSessionsTable();
    const result = await query(
      `UPDATE public.user_sessions
       SET revoked_at = NOW()
       WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL
       RETURNING id`,
      [targetId, userId]
    );
    if (result.rows.length === 0) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }
    invalidateSessionCache({ userId, sessionId: targetId });
    res.json({
      ok: true,
      revoked_current: req.user.sessionId === targetId,
    });
  } catch (err: unknown) {
    next(err);
  }
}

/**
 * Revokes all sessions (or all other sessions when ?scope=others) for the user.
 */
export async function revokeAllSessions(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const userId = req.user.id;
  const currentSessionId = req.user.sessionId;
  const scope = req.query.scope === 'others' ? 'others' : 'all';

  try {
    await ensureSessionsTable();
    if (scope === 'others' && currentSessionId) {
      await query(
        `UPDATE public.user_sessions
         SET revoked_at = NOW()
         WHERE user_id = $1 AND id <> $2 AND revoked_at IS NULL`,
        [userId, currentSessionId]
      );
      invalidateSessionCache({ userId, keepSessionId: currentSessionId });
    } else {
      await query(
        `UPDATE public.user_sessions
         SET revoked_at = NOW()
         WHERE user_id = $1 AND revoked_at IS NULL`,
        [userId]
      );
      invalidateSessionCache({ userId });
    }
    res.json({ ok: true, scope });
  } catch (err: unknown) {
    next(err);
  }
}

/**
 * Exports a full JSON backup of all user-owned data with a SHA-256 integrity checksum.
 */
export async function exportBackup(req: AuthRequest, res: Response): Promise<void> {
  const backup = await exportUserBackup(req.user.id);
  res.json(backup);
}

/**
 * Restores user data from a validated backup JSON payload inside a DB transaction.
 */
export async function importBackup(req: AuthRequest, res: Response): Promise<void> {
  const summary = await restoreUserBackup(req.user.id, req.body as BackupPayload);
  res.json({ ok: true, ...summary });
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const CATEGORY_LABELS: Record<FeedbackInput['category'], string> = {
  bug: '🐞 Báo lỗi (Bug)',
  feature: '💡 Góp ý tính năng (Feature)',
  question: '❓ Câu hỏi (Question)',
  other: '💬 Khác (Other)',
};

/**
 * Sends authenticated user feedback to the configured admin email via Resend.
 */
export async function submitFeedback(req: AuthRequest, res: Response): Promise<void> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const toEmail = process.env.FEEDBACK_TO_EMAIL?.trim();

  if (!resendKey || !toEmail) {
    res.status(503).json({
      error: 'Chức năng gửi email phản hồi chưa được cấu hình trên máy chủ (thiếu RESEND_API_KEY hoặc FEEDBACK_TO_EMAIL).',
    });
    return;
  }

  const { category, subject, message, current_route, language, submissionId } = req.body as FeedbackInput;
  const attachments = await prepareFeedbackImages((req.body as FeedbackInput).images);
  const userId = req.user.id;

  let userEmail = 'unknown';
  let userName = 'User';
  try {
    const { data } = await supabase.auth.admin.getUserById(userId);
    if (data?.user) {
      userEmail = data.user.email ?? 'unknown';
      const meta = data.user.user_metadata as { full_name?: string; name?: string } | undefined;
      userName = meta?.full_name || meta?.name || userEmail;
    }
  } catch {
    // Proceed with fallback metadata
  }

  const categoryLabel = CATEGORY_LABELS[category] ?? CATEGORY_LABELS.other;
  const safeSubject = escapeHtml(subject);
  const safeMessage = escapeHtml(message).replace(/\r?\n/g, '<br />');
  const safeRoute = escapeHtml(current_route || 'N/A');
  const safeUserEmail = escapeHtml(userEmail);
  const safeUserName = escapeHtml(userName);

  const html = `
<!DOCTYPE html>
<html lang="vi">
<head><meta charset="UTF-8" /></head>
<body style="margin:0;padding:24px;background:#f8fafc;font-family:'Segoe UI',sans-serif;color:#0f172a;">
  <div style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:24px;">
    <h2 style="margin:0 0 12px;font-size:18px;color:#4f46e5;">${escapeHtml(categoryLabel)}</h2>
    <p style="margin:0 0 16px;font-size:15px;font-weight:600;">${safeSubject}</p>
    <div style="background:#f1f5f9;border-radius:10px;padding:14px;font-size:14px;line-height:1.6;margin-bottom:16px;">
      ${safeMessage}
    </div>
    <table style="width:100%;font-size:12.5px;color:#475569;border-collapse:collapse;">
      <tr><td style="padding:4px 0;font-weight:600;">Người gửi:</td><td>${safeUserName} (${safeUserEmail})</td></tr>
      <tr><td style="padding:4px 0;font-weight:600;">User ID:</td><td><code>${escapeHtml(userId)}</code></td></tr>
      <tr><td style="padding:4px 0;font-weight:600;">Trang hiện tại:</td><td><code>${safeRoute}</code></td></tr>
      <tr><td style="padding:4px 0;font-weight:600;">Ngôn ngữ:</td><td>${escapeHtml(language || 'vi')}</td></tr>
    </table>
  </div>
</body>
</html>`;

  const emailRes = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendKey}`,
      ...(submissionId ? { 'Idempotency-Key': `feedback/${userId}/${submissionId}` } : {}),
      'Content-Type': 'application/json',
    },
    signal: AbortSignal.timeout(10_000),
    body: JSON.stringify({
      from: 'Task Manager <onboarding@resend.dev>',
      to: [toEmail],
      ...(userEmail !== 'unknown' ? { reply_to: userEmail } : {}),
      attachments,
      subject: `[Task Manager Feedback] ${subject}`,
      html,
    }),
  });

  if (!emailRes.ok) {
    const errText = await emailRes.text().catch(() => '');
    console.error('[Feedback Email Error]:', emailRes.status, errText);
    if (emailRes.status === 409) {
      res.status(409).json({
        error: 'Chưa thể xác nhận lượt gửi này. Vui lòng đợi rồi thử lại với cùng nội dung.',
      });
      return;
    }
    res.status(502).json({
      error: 'Không thể gửi email phản hồi lúc này. Vui lòng thử lại sau.',
    });
    return;
  }

  res.json({ ok: true });
}
