import type { Notification } from '../../types';

export interface NotificationGroup {
  key: string;
  label: string;
  items: Notification[];
}

export function groupNotificationsByDate(list: Notification[], locale: string): NotificationGroup[] {
  const isVi = locale.startsWith('vi');
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterdayStart = todayStart - 86_400_000;

  const groups: Record<string, Notification[]> = {
    today: [],
    yesterday: [],
    earlier: [],
  };

  for (const item of list) {
    const t = new Date(item.created_at).getTime();
    if (t >= todayStart) {
      groups.today.push(item);
    } else if (t >= yesterdayStart) {
      groups.yesterday.push(item);
    } else {
      groups.earlier.push(item);
    }
  }

  const result: NotificationGroup[] = [];
  if (groups.today.length > 0) {
    result.push({ key: 'today', label: isVi ? 'Hôm nay' : 'Today', items: groups.today });
  }
  if (groups.yesterday.length > 0) {
    result.push({ key: 'yesterday', label: isVi ? 'Hôm qua' : 'Yesterday', items: groups.yesterday });
  }
  if (groups.earlier.length > 0) {
    result.push({ key: 'earlier', label: isVi ? 'Trước đó' : 'Earlier', items: groups.earlier });
  }
  return result;
}

export function renderNotifIcon(notif: Notification) {
  if (notif.type === 'overdue') {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
        <path d="M12 9v4" />
        <path d="M12 17h.01" />
      </svg>
    );
  }
  if (notif.type === 'due_soon') {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <polyline points="12 6 12 12 16 14" />
      </svg>
    );
  }
  if (
    notif.title.includes('định kỳ') ||
    notif.title.includes('🔁') ||
    notif.title.toLowerCase().includes('recurring')
  ) {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <path d="m17 2 4 4-4 4" />
        <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
        <path d="m7 22-4-4 4-4" />
        <path d="M21 13v1a4 4 0 0 1-4 4H3" />
      </svg>
    );
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

/**
 * Strip leading emoji characters so the UI icon represents the category cleanly
 */
export function cleanNotificationTitle(title: string): string {
  return title.replace(/^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\s]+/u, '').trim() || title;
}

/**
 * Format relative time or nice date string based on locale
 */
export function formatNotificationTime(dateStr: string, locale: string): string {
  try {
    const date = new Date(dateStr);
    const now = new Date();
    const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (diffSec < 60) {
      return locale === 'vi' ? 'Vừa xong' : 'Just now';
    }
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) {
      return locale === 'vi' ? `${diffMin} phút trước` : `${diffMin}m ago`;
    }
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) {
      return locale === 'vi' ? `${diffHours} giờ trước` : `${diffHours}h ago`;
    }
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) {
      return locale === 'vi' ? `${diffDays} ngày trước` : `${diffDays}d ago`;
    }

    return date.toLocaleDateString(locale === 'vi' ? 'vi-VN' : 'en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return dateStr;
  }
}
