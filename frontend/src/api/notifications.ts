import { supabase } from '../lib/supabase';
import { apiJson } from './client';
import type { Notification } from '../types';

export async function fetchNotifications(): Promise<Notification[]> {
  try {
    return await apiJson<Notification[]>('/notifications');
  } catch {
    // Fallback: direct Supabase query if backend endpoint is unavailable
    const { data, error } = await supabase
      .from('notifications')
      .select('*, task:tasks(id, title, status, priority, due_date)')
      .order('created_at', { ascending: false });

    if (error) throw new Error(error.message);
    return (data ?? []) as unknown as Notification[];
  }
}

export async function markNotificationAsRead(id: string, is_read: boolean = true): Promise<Notification> {
  try {
    return await apiJson<Notification>(`/notifications/${id}/read`, {
      method: 'PATCH',
      body: JSON.stringify({ is_read }),
    });
  } catch {
    // Fallback: direct Supabase update
    const { data, error } = await supabase
      .from('notifications')
      .update({ is_read })
      .eq('id', id)
      .select('*, task:tasks(id, title, status, priority, due_date)')
      .single();

    if (error) throw new Error(error.message);
    return data as unknown as Notification;
  }
}

export async function markAllNotificationsAsRead(): Promise<void> {
  try {
    await apiJson<{ success: boolean }>('/notifications/read-all', {
      method: 'POST',
    });
  } catch {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Not authenticated');
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', user.id)
      .eq('is_read', false);

    if (error) throw new Error(error.message);
  }
}

export function deleteNotification(id: string): Promise<void> {
  return apiJson<void>(`/notifications/${id}`, {
    method: 'DELETE',
  });
}

export function clearReadNotifications(): Promise<void> {
  return apiJson<void>('/notifications?read=true', {
    method: 'DELETE',
  });
}
