import { apiJson } from './client';
import type { Tag } from '../types';

export function fetchTags(): Promise<Tag[]> {
  return apiJson<Tag[]>('/tags');
}

export function createTag(payload: { name: string; color?: string }): Promise<Tag> {
  return apiJson<Tag>('/tags', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateTag(
  id: string,
  payload: { name?: string; color?: string },
): Promise<Tag> {
  return apiJson<Tag>(`/tags/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteTag(id: string): Promise<void> {
  return apiJson<void>(`/tags/${id}`, {
    method: 'DELETE',
  });
}
