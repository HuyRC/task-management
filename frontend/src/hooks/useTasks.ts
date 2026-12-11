import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  fetchTasks,
  fetchTaskById,
  createTask,
  createTasksBatch,
  updateTask,
  deleteTask,
} from '../api/tasks';
import { fetchTags, createTag as createTagApi, updateTag as updateTagApi, deleteTag as deleteTagApi } from '../api/tags';
import {
  fetchAttachments,
  uploadAttachment,
  deleteAttachment,
  isClockSkewFailure,
} from '../api/attachments';
import type { Task, CreateTaskPayload, UpdateTaskPayload } from '../types';
import { ANALYTICS_KEY } from './useAnalytics';

const TASKS_KEY = ['tasks'] as const;
const TAGS_KEY  = ['tags']  as const;

// Queries

export function useTasks() {
  return useQuery({
    queryKey: TASKS_KEY,
    queryFn: fetchTasks,
  });
}

export function useTask(id: string) {
  return useQuery({
    queryKey: [...TASKS_KEY, id],
    queryFn: () => fetchTaskById(id),
    enabled: Boolean(id),
  });
}

/** Fetch all tags belonging to the current user */
export function useTags() {
  return useQuery({
    queryKey: TAGS_KEY,
    queryFn: fetchTags,
  });
}

/** Mutation to create a new custom tag for the user */
export function useCreateTag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { name: string; color?: string }) => createTagApi(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: TAGS_KEY });
      qc.invalidateQueries({ queryKey: ANALYTICS_KEY });
    },
  });
}

/** Mutation to update name/color of an existing tag */
export function useUpdateTag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: { name?: string; color?: string } }) =>
      updateTagApi(id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: TAGS_KEY });
      qc.invalidateQueries({ queryKey: ANALYTICS_KEY });
    },
  });
}

/** Mutation to delete a tag */
export function useDeleteTag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteTagApi(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: TAGS_KEY });
      qc.invalidateQueries({ queryKey: TASKS_KEY }); // re-render tasks to reflect cascade-deleted tags
      qc.invalidateQueries({ queryKey: ANALYTICS_KEY });
    },
  });
}

// Mutations

export function useCreateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateTaskPayload) => createTask(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: TASKS_KEY });
      qc.invalidateQueries({ queryKey: ANALYTICS_KEY });
    },
  });
}

/** Invalidates cached queries once after the batch request succeeds. */
export function useCreateTasksBatch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payloads: CreateTaskPayload[]) => createTasksBatch(payloads),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: TASKS_KEY });
      qc.invalidateQueries({ queryKey: ANALYTICS_KEY });
    },
  });
}

export function useUpdateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateTaskPayload }) =>
      updateTask(id, payload),
    onMutate: async ({ id, payload }) => {
      // 1. Cancel any outgoing refetches so they don't overwrite our optimistic update
      await qc.cancelQueries({ queryKey: TASKS_KEY });

      // 2. Snapshot previous tasks
      const previousTasks = qc.getQueryData<Task[]>(TASKS_KEY);

      // 3. Optimistically update tasks cache
      if (previousTasks) {
        qc.setQueryData<Task[]>(TASKS_KEY, (old = []) =>
          old.map((task) => {
            if (task.id !== id) return task;

            let completedAt = task.completed_at;
            if (payload.status === 'completed') {
              completedAt = task.completed_at || new Date().toISOString();
            } else if (payload.status) {
              completedAt = null;
            }

            return {
              ...task,
              ...payload,
              completed_at: completedAt,
              updated_at: new Date().toISOString(),
            };
          })
        );
      }

      return { previousTasks };
    },
    onError: (_err, _variables, context) => {
      // Rollback on error
      if (context?.previousTasks) {
        qc.setQueryData(TASKS_KEY, context.previousTasks);
      }
    },
    onSettled: () => {
      // Sync cache with server
      qc.invalidateQueries({ queryKey: TASKS_KEY });
      qc.invalidateQueries({ queryKey: ANALYTICS_KEY });
    },
  });
}

export function useDeleteTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteTask(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: TASKS_KEY });
      qc.invalidateQueries({ queryKey: ANALYTICS_KEY });
    },
  });
}

// Attachment Hooks

/** Query key factory for attachments of a specific task */
const attachmentKey = (taskId: string) => ['attachments', taskId] as const;

/** Fetch attachments list for a task */
export function useAttachments(taskId: string | undefined) {
  return useQuery({
    queryKey: attachmentKey(taskId ?? ''),
    queryFn: () => fetchAttachments(taskId!),
    enabled: Boolean(taskId),
    staleTime: 30_000,
    retry: (failureCount, err) => !isClockSkewFailure(err) && failureCount < 1,
  });
}

/** Upload an attachment for a task */
export function useUploadAttachment(taskId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      file,
      onProgress,
    }: {
      file: File;
      onProgress?: (pct: number) => void;
    }) => uploadAttachment(taskId, file, onProgress),
    onSuccess: () => Promise.all([
      qc.invalidateQueries({ queryKey: attachmentKey(taskId) }),
      qc.invalidateQueries({ queryKey: TASKS_KEY }),
    ]),
  });
}

/** Delete an attachment (both Storage and DB) */
export function useDeleteAttachment(taskId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      attachmentId,
      storagePath,
    }: {
      attachmentId: string;
      storagePath: string;
    }) => deleteAttachment(attachmentId, storagePath),
    onSuccess: () => Promise.all([
      qc.invalidateQueries({ queryKey: attachmentKey(taskId) }),
      qc.invalidateQueries({ queryKey: TASKS_KEY }),
    ]),
  });
}
