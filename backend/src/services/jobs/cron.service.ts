import cron from 'node-cron';
import { query } from '../../config/neon.js';
import { supabase } from '../../config/supabase.js';
import { processDueRecurringTasks } from '../recurring/recurring.service.js';

function normalizeTime(t: string): string {
  return t.length <= 5 ? `${t}:00` : t;
}

function parseTimeToMinutes(hhmm: unknown, fallbackMinutes: number): number {
  if (typeof hhmm !== 'string') return fallbackMinutes;
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return fallbackMinutes;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return fallbackMinutes;
  return h * 60 + m;
}

function isUserInQuietHours(meta: Record<string, any> | undefined, now: Date): boolean {
  if (!meta?.notif_quiet_enabled) return false;
  const startMin = parseTimeToMinutes(meta.notif_quiet_start, 22 * 60);
  const endMin = parseTimeToMinutes(meta.notif_quiet_end, 7 * 60);
  if (startMin === endMin) return false;

  const tzOffset = typeof meta.notif_tz_offset === 'number'
    ? meta.notif_tz_offset
    : now.getTimezoneOffset();
  const utcMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  const localMinutes = ((utcMinutes - tzOffset) % 1440 + 1440) % 1440;

  if (startMin < endMin) {
    return localMinutes >= startMin && localMinutes < endMin;
  }
  // Overnight range, e.g. 22:00 -> 07:00
  return localMinutes >= startMin || localMinutes < endMin;
}

function formatLeadTimeLabel(minutes: number): string {
  if (minutes >= 1440) return `${Math.round(minutes / 1440)} ngày`;
  if (minutes >= 60) return `${Math.round(minutes / 60)} giờ`;
  return `${minutes} phút`;
}

/**
 * Scans for tasks approaching deadline (respecting each user's lead time and quiet hours)
 * and creates in-app notifications.
 */
export async function detectDueTasks(): Promise<void> {
  try {
    const now = new Date();
    const minDate = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const maxDate = new Date(now.getTime() + 48 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const sql = `
      SELECT id, user_id, title, due_date, end_time
      FROM tasks
      WHERE status NOT IN ('completed', 'overdue')
        AND due_date IS NOT NULL
        AND due_date BETWEEN $1::date AND $2::date
        AND notified_at IS NULL
    `;
    const result = await query(sql, [minDate, maxDate]);
    const candidates = result.rows;

    if (candidates.length === 0) return;

    const byUser: Record<string, typeof candidates> = {};
    for (const t of candidates) {
      if (!byUser[t.user_id]) byUser[t.user_id] = [];
      byUser[t.user_id].push(t);
    }

    const notifiedTaskIds: string[] = [];

    for (const [userId, userCandidates] of Object.entries(byUser)) {
      const { data: auth } = await supabase.auth.admin.getUserById(userId);
      const meta = auth.user?.user_metadata as Record<string, any> | undefined;

      if (meta?.notif_deadline === false) continue;
      if (isUserInQuietHours(meta, now)) continue;

      const leadMinutes =
        typeof meta?.notif_lead_minutes === 'number' && meta.notif_lead_minutes > 0
          ? meta.notif_lead_minutes
          : 30;
      const windowEnd = new Date(now.getTime() + leadMinutes * 60 * 1000);

      const userTasks = userCandidates.filter((t: any) => {
        const dateStr = typeof t.due_date === 'string'
          ? t.due_date.slice(0, 10)
          : (t.due_date instanceof Date ? t.due_date.toISOString().slice(0, 10) : String(t.due_date));

        const timeStr = t.end_time ? normalizeTime(t.end_time) : '23:59:59';
        const dueDate = new Date(`${dateStr}T${timeStr}`);

        return dueDate >= now && dueDate <= windowEnd;
      });

      if (userTasks.length === 0) continue;

      const leadLabel = formatLeadTimeLabel(leadMinutes);
      if (userTasks.length === 1) {
        const task = userTasks[0];
        await query(
          `INSERT INTO notifications (user_id, task_id, type, title, body)
           VALUES ($1, $2, $3, $4, $5)`,
          [
            userId,
            task.id,
            'due_soon',
            '⏰ Task sắp đến hạn',
            `"${task.title}" sẽ đến hạn trong vòng ${leadLabel}`,
          ]
        );
      } else {
        const names = userTasks.map((t: any) => `"${t.title}"`).join(', ');
        await query(
          `INSERT INTO notifications (user_id, task_id, type, title, body)
           VALUES ($1, NULL, $2, $3, $4)`,
          [
            userId,
            'due_soon',
            `⏰ ${userTasks.length} task sắp đến hạn`,
            `Các task: ${names} sẽ đến hạn trong vòng ${leadLabel}`,
          ]
        );
      }

      for (const t of userTasks) {
        notifiedTaskIds.push(t.id);
      }
    }

    if (notifiedTaskIds.length > 0) {
      await query(
        `UPDATE tasks SET notified_at = NOW() WHERE id = ANY($1::uuid[])`,
        [notifiedTaskIds]
      );
      console.log(`[Cron] Created in-app notifications for ${notifiedTaskIds.length} task(s).`);
    }
  } catch (error: any) {
    console.error('[Cron] Error in detectDueTasks:', error.message);
  }
}

/**
 * Sends email reminder via Resend API.
 */
async function sendEmail(
  to: string,
  taskTitle: string,
  dueDisplay: string,
  emailType: 'early' | 'urgent'
): Promise<boolean> {
  const resendApiKey = process.env.RESEND_API_KEY;
  if (!resendApiKey) {
    return false;
  }

  const appUrl = process.env.FRONTEND_URL ?? 'http://localhost:5173';
  const isUrgent = emailType === 'urgent';
  const subjectEmoji = isUrgent ? '🚨' : '📅';
  const headerText = isUrgent ? 'Deadline sắp đến!' : 'Nhắc nhở deadline';
  const timeText = isUrgent ? 'Còn 30 phút' : 'Còn 3 tiếng';
  const accentColor = isUrgent ? '#ef4444' : '#6366f1';

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'Task Manager <onboarding@resend.dev>',
        to: [to],
        subject: `${subjectEmoji} [${timeText}] Task "${taskTitle}" sắp đến hạn`,
        html: `
<!DOCTYPE html>
<html lang="vi">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
<body style="margin:0;padding:0;background:#0f172a;font-family:'Segoe UI',sans-serif;">
  <div style="max-width:520px;margin:40px auto;background:#1e293b;border-radius:16px;
              padding:40px;border:1px solid #334155;">
    <div style="text-align:center;margin-bottom:32px;">
      <div style="font-size:48px;margin-bottom:12px;">${isUrgent ? '🚨' : '⏰'}</div>
      <h1 style="margin:0;color:#e2e8f0;font-size:22px;font-weight:700;">${headerText}</h1>
      <div style="margin-top:8px;display:inline-block;background:${accentColor}22;
                  color:${accentColor};padding:4px 14px;border-radius:999px;
                  font-size:13px;font-weight:600;border:1px solid ${accentColor}44;">
        ${timeText}
      </div>
    </div>
    <div style="background:#0f172a;border-radius:12px;padding:24px;margin-bottom:24px;
                border-left:4px solid ${accentColor};">
      <p style="margin:0 0 6px;color:#94a3b8;font-size:12px;text-transform:uppercase;
                letter-spacing:0.08em;">Task</p>
      <p style="margin:0;color:#e2e8f0;font-size:18px;font-weight:600;">${taskTitle}</p>
    </div>
    <div style="margin-bottom:28px;padding:16px;background:#0f172a22;border-radius:8px;">
      <span style="color:#94a3b8;font-size:14px;">Deadline: </span>
      <span style="color:${accentColor};font-size:15px;font-weight:600;">${dueDisplay}</span>
    </div>
    <div style="text-align:center;">
      <a href="${appUrl}/tasks"
         style="display:inline-block;background:linear-gradient(135deg,${accentColor},#8b5cf6);
                color:white;padding:14px 32px;border-radius:10px;text-decoration:none;
                font-size:15px;font-weight:600;">
        Xem Task Ngay →
      </a>
    </div>
    <p style="margin:28px 0 0;color:#475569;font-size:12px;text-align:center;
              border-top:1px solid #334155;padding-top:20px;">
      Task Manager · Email tự động — không cần reply.
    </p>
  </div>
</body>
</html>`.trim(),
      }),
    });

    return res.ok;
  } catch (err: any) {
    console.error('[Cron Email] Resend API request error:', err.message);
    return false;
  }
}

/**
 * Scans for tasks approaching deadline (at 3h and 30m) and dispatches reminder emails.
 */
export async function sendDueEmails(): Promise<void> {
  const resendApiKey = process.env.RESEND_API_KEY;
  if (!resendApiKey) return;

  try {
    const now = new Date();
    const minDate = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const maxDate = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const sql = `
      SELECT id, user_id, title, due_date, end_time, email_3h_sent_at, email_sent_at
      FROM tasks
      WHERE status NOT IN ('completed', 'overdue')
        AND due_date IS NOT NULL
        AND due_date BETWEEN $1::date AND $2::date
    `;
    const result = await query(sql, [minDate, maxDate]);
    const tasks = result.rows;

    const toSend3h: typeof tasks = [];
    const toSend30m: typeof tasks = [];

    for (const t of tasks) {
      const dateStr = typeof t.due_date === 'string'
        ? t.due_date.slice(0, 10)
        : (t.due_date instanceof Date ? t.due_date.toISOString().slice(0, 10) : String(t.due_date));

      const timeStr = t.end_time ? normalizeTime(t.end_time) : '23:59:59';
      const dueDate = new Date(`${dateStr}T${timeStr}`);
      const msLeft = dueDate.getTime() - now.getTime();
      const minLeft = msLeft / 60000;

      if (minLeft >= 165 && minLeft <= 195 && !t.email_3h_sent_at) {
        toSend3h.push(t);
      }
      if (minLeft >= 15 && minLeft <= 45 && !t.email_sent_at) {
        toSend30m.push(t);
      }
    }

    for (const task of toSend3h) {
      const { data: auth } = await supabase.auth.admin.getUserById(task.user_id);
      if (!auth.user?.email || auth.user?.user_metadata?.notif_email === false) continue;
      if (isUserInQuietHours(auth.user?.user_metadata, now)) continue;

      const timeStr = task.end_time ? normalizeTime(task.end_time) : '23:59:59';
      const dateStr = typeof task.due_date === 'string' ? task.due_date.slice(0, 10) : String(task.due_date);
      const dueDisplay = `${dateStr} lúc ${timeStr.slice(0, 5)}`;

      const ok = await sendEmail(auth.user.email, task.title, dueDisplay, 'early');
      if (ok) {
        await query(`UPDATE tasks SET email_3h_sent_at = NOW() WHERE id = $1`, [task.id]);
        console.log(`[Cron Email 3h] → Sent to ${auth.user.email}: "${task.title}"`);
      }
    }

    for (const task of toSend30m) {
      const { data: auth } = await supabase.auth.admin.getUserById(task.user_id);
      if (!auth.user?.email || auth.user?.user_metadata?.notif_email === false) continue;
      if (isUserInQuietHours(auth.user?.user_metadata, now)) continue;

      const timeStr = task.end_time ? normalizeTime(task.end_time) : '23:59:59';
      const dateStr = typeof task.due_date === 'string' ? task.due_date.slice(0, 10) : String(task.due_date);
      const dueDisplay = `${dateStr} lúc ${timeStr.slice(0, 5)}`;

      const ok = await sendEmail(auth.user.email, task.title, dueDisplay, 'urgent');
      if (ok) {
        await query(`UPDATE tasks SET email_sent_at = NOW() WHERE id = $1`, [task.id]);
        console.log(`[Cron Email 30m] → Sent to ${auth.user.email}: "${task.title}"`);
      }
    }
  } catch (error: any) {
    console.error('[Cron Email] Error in sendDueEmails:', error.message);
  }
}

/**
 * Initializes background scheduled jobs.
 */
export function initCronJobs(): void {
  cron.schedule('* * * * *', () => {
    detectDueTasks().catch((err) => console.error('[Cron detectDueTasks error]:', err));
  });

  cron.schedule('*/5 * * * *', () => {
    sendDueEmails().catch((err) => console.error('[Cron sendDueEmails error]:', err));
  });

  // Check recurring tasks on startup and every 15 minutes
  processDueRecurringTasks().catch((err) =>
    console.error('[Cron processDueRecurringTasks startup error]:', err)
  );
  cron.schedule('*/15 * * * *', () => {
    processDueRecurringTasks().catch((err) =>
      console.error('[Cron processDueRecurringTasks error]:', err)
    );
  });

  console.log('⏰ Cron jobs initialized (tasks every 1m, emails every 5m, recurring every 15m)');
}
