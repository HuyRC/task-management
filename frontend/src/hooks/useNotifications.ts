import { createElement, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuthStore } from '../store/authStore';
import {
  fetchNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotification,
  clearReadNotifications,
} from '../api/notifications';
import type { Notification } from '../types';

function cleanNotifTitle(title: string): string {
  return title.replace(/^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\s]+/u, '').trim() || title;
}

function getNotifToastIcon(notif: Notification) {
  const isOverdue = notif.type === 'overdue';
  const isDueSoon = notif.type === 'due_soon';
  const isRecurring =
    notif.title.includes('định kỳ') ||
    notif.title.includes('🔁') ||
    notif.title.toLowerCase().includes('recurring');

  const bg = isOverdue
    ? 'rgba(239, 68, 68, 0.12)'
    : isDueSoon
    ? 'rgba(245, 158, 11, 0.14)'
    : 'rgba(99, 102, 241, 0.12)';
  const color = isOverdue ? '#ef4444' : isDueSoon ? '#d97706' : '#6366f1';

  const svg = isOverdue
    ? createElement(
        'svg',
        {
          width: 16,
          height: 16,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 2.2,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        },
        createElement('path', {
          d: 'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z',
        }),
        createElement('path', { d: 'M12 9v4' }),
        createElement('path', { d: 'M12 17h.01' })
      )
    : isDueSoon
    ? createElement(
        'svg',
        {
          width: 16,
          height: 16,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 2.2,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        },
        createElement('circle', { cx: 12, cy: 12, r: 10 }),
        createElement('polyline', { points: '12 6 12 12 16 14' })
      )
    : isRecurring
    ? createElement(
        'svg',
        {
          width: 16,
          height: 16,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 2.2,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        },
        createElement('path', { d: 'm17 2 4 4-4 4' }),
        createElement('path', { d: 'M3 11v-1a4 4 0 0 1 4-4h14' }),
        createElement('path', { d: 'm7 22-4-4 4-4' }),
        createElement('path', { d: 'M21 13v1a4 4 0 0 1-4 4H3' })
      )
    : createElement(
        'svg',
        {
          width: 16,
          height: 16,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 2.2,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        },
        createElement('path', { d: 'M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9' }),
        createElement('path', { d: 'M13.73 21a2 2 0 0 1-3.46 0' })
      );

  return createElement(
    'span',
    {
      style: {
        width: '32px',
        height: '32px',
        borderRadius: '10px',
        background: bg,
        color,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      },
    },
    svg
  );
}

export const NOTIFICATIONS_QUERY_KEY = ['notifications'] as const;

/**
 * Global notifications listener.
 * Detects newly arrived unread notifications and triggers toast alerts.
 */
export function useNotifications() {
  const { user } = useAuthStore();
  const { data: notifications, isSuccess } = useNotificationsList();
  const seenIdsRef = useRef<Set<string>>(new Set());
  const isInitializedRef = useRef(false);

  useEffect(() => {
    if (!user) {
      seenIdsRef.current.clear();
      isInitializedRef.current = false;
      return;
    }

    if (!isSuccess || !notifications) {
      return;
    }

    if (!isInitializedRef.current) {
      notifications.forEach((n) => seenIdsRef.current.add(n.id));
      isInitializedRef.current = true;
      return;
    }

    for (const notif of notifications) {
      if (!seenIdsRef.current.has(notif.id)) {
        seenIdsRef.current.add(notif.id);

        if (!notif.is_read) {
          toast(cleanNotifTitle(notif.title), {
            description: notif.body ?? undefined,
            duration: 6000,
            icon: getNotifToastIcon(notif),
          });
        }
      }
    }
  }, [notifications, isSuccess, user]);
}

/**
 * Fetches user notifications with a 15-second background polling interval.
 */
export function useNotificationsList() {
  const { user } = useAuthStore();

  return useQuery({
    queryKey: NOTIFICATIONS_QUERY_KEY,
    queryFn: fetchNotifications,
    enabled: !!user,
    staleTime: 1000 * 10,
    refetchInterval: 1000 * 15,
    refetchOnWindowFocus: true,
  });
}

/**
 * Returns total count of unread notifications.
 */
export function useUnreadNotificationCount() {
  const { data: notifications = [] } = useNotificationsList();
  return notifications.filter((n) => !n.is_read).length;
}

/**
 * Mutation to mark a single notification as read or unread with optimistic update.
 */
export function useMarkNotificationAsRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, is_read = true }: { id: string; is_read?: boolean }) =>
      markNotificationAsRead(id, is_read),
    onMutate: async ({ id, is_read = true }) => {
      await queryClient.cancelQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
      const prev = queryClient.getQueryData<Notification[]>(NOTIFICATIONS_QUERY_KEY);

      if (prev) {
        queryClient.setQueryData<Notification[]>(
          NOTIFICATIONS_QUERY_KEY,
          prev.map((n) => (n.id === id ? { ...n, is_read } : n))
        );
      }
      return { prev };
    },
    onError: (_err, _vars, context) => {
      if (context?.prev) {
        queryClient.setQueryData(NOTIFICATIONS_QUERY_KEY, context.prev);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
    },
  });
}

/**
 * Mutation to mark all unread notifications as read.
 */
export function useMarkAllNotificationsAsRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: markAllNotificationsAsRead,
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
      const prev = queryClient.getQueryData<Notification[]>(NOTIFICATIONS_QUERY_KEY);

      if (prev) {
        queryClient.setQueryData<Notification[]>(
          NOTIFICATIONS_QUERY_KEY,
          prev.map((n) => ({ ...n, is_read: true }))
        );
      }
      return { prev };
    },
    onError: (_err, _vars, context) => {
      if (context?.prev) {
        queryClient.setQueryData(NOTIFICATIONS_QUERY_KEY, context.prev);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
    },
  });
}

/**
 * Mutation to delete a single notification.
 */
export function useDeleteNotification() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => deleteNotification(id),
    onMutate: async (id: string) => {
      await queryClient.cancelQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
      const prev = queryClient.getQueryData<Notification[]>(NOTIFICATIONS_QUERY_KEY);

      if (prev) {
        queryClient.setQueryData<Notification[]>(
          NOTIFICATIONS_QUERY_KEY,
          prev.filter((n) => n.id !== id)
        );
      }
      return { prev };
    },
    onError: (_err, _id, context) => {
      if (context?.prev) {
        queryClient.setQueryData(NOTIFICATIONS_QUERY_KEY, context.prev);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
    },
  });
}

/**
 * Mutation to delete all read notifications.
 */
export function useClearReadNotifications() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: clearReadNotifications,
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
      const prev = queryClient.getQueryData<Notification[]>(NOTIFICATIONS_QUERY_KEY);

      if (prev) {
        queryClient.setQueryData<Notification[]>(
          NOTIFICATIONS_QUERY_KEY,
          prev.filter((n) => !n.is_read)
        );
      }
      return { prev };
    },
    onError: (_err, _vars, context) => {
      if (context?.prev) {
        queryClient.setQueryData(NOTIFICATIONS_QUERY_KEY, context.prev);
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
    },
  });
}
