import MaterialIcon from '../common/MaterialIcon';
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
      <MaterialIcon icon="WarningAmber" size={18} />
    );
  }
  if (notif.type === 'due_soon') {
    return (
      <MaterialIcon icon="AccessTime" size={18} />
    );
  }
  if (
    notif.title.includes('định kỳ') ||
    notif.title.includes('🔁') ||
    notif.title.toLowerCase().includes('recurring')
  ) {
    return (
      <MaterialIcon icon="Repeat" size={18} />
    );
  }
  return (
    <MaterialIcon icon="NotificationsNone" size={18} />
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
