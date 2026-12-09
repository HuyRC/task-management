import { apiJson } from './client';
import type { Project, CreateProjectPayload, UpdateProjectPayload } from '../types';

export function fetchProjects(): Promise<Project[]> {
  return apiJson<Project[]>('/projects');
}

export function fetchProjectById(id: string): Promise<Project> {
  return apiJson<Project>(`/projects/${id}`);
}

export function createProject(payload: CreateProjectPayload): Promise<Project> {
  return apiJson<Project>('/projects', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateProject(id: string, payload: UpdateProjectPayload): Promise<Project> {
  return apiJson<Project>(`/projects/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteProject(id: string): Promise<void> {
  return apiJson<void>(`/projects/${id}`, {
    method: 'DELETE',
  });
}
