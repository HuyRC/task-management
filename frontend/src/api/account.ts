import { apiJson } from './client';

export const MAX_AVATAR_SIZE = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_AVATAR_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
];

export async function uploadAvatar(
  file: File
): Promise<{ avatar_url: string; avatar_path: string }> {
  if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
    throw new Error('Chỉ hỗ trợ ảnh định dạng JPEG, PNG, WebP hoặc GIF');
  }
  if (file.size > MAX_AVATAR_SIZE) {
    throw new Error('Dung lượng ảnh tối đa là 5 MB');
  }

  return apiJson<{ avatar_url: string; avatar_path: string }>('/account/avatar', {
    method: 'POST',
    headers: { 'Content-Type': file.type },
    body: file,
    fallbackError: 'Tải ảnh đại diện thất bại',
  });
}

export function deleteAvatar(): Promise<void> {
  return apiJson<void>('/account/avatar', {
    method: 'DELETE',
    fallbackError: 'Xóa ảnh đại diện thất bại',
  });
}

/** Removes stale avatar files while keeping the avatar currently referenced by the profile. */
export function cleanupAvatars(keepPath: string | null): Promise<void> {
  return apiJson<void>('/account/avatar/cleanup', {
    method: 'POST',
    body: JSON.stringify({ keep_path: keepPath }),
    fallbackError: 'Không thể dọn ảnh đại diện cũ',
  });
}

/** Removes a newly uploaded avatar if saving its profile metadata failed. */
export function discardAvatarUpload(avatarPath: string): Promise<void> {
  return apiJson<void>('/account/avatar/upload', {
    method: 'DELETE',
    body: JSON.stringify({ avatar_path: avatarPath }),
    fallbackError: 'Không thể xóa ảnh tải lên chưa lưu',
  });
}

export interface AccountStorageUsage {
  used_bytes: number;
  quota_bytes: number;
  file_count: number;
}

export function fetchStorageUsage(): Promise<AccountStorageUsage> {
  return apiJson<AccountStorageUsage>('/account/storage', {
    fallbackError: 'Không thể tải thông tin dung lượng',
  });
}

export interface UserSession {
  id: string;
  device_name: string;
  browser: string;
  os: string;
  device_type: 'desktop' | 'mobile';
  ip_address: string | null;
  created_at: string;
  last_active_at: string;
  is_current: boolean;
}

export function fetchSessions(): Promise<UserSession[]> {
  return apiJson<UserSession[]>('/account/sessions', {
    fallbackError: 'Không thể tải danh sách thiết bị',
  });
}

export function revokeSession(sessionId: string): Promise<{ ok: boolean; revoked_current: boolean }> {
  return apiJson<{ ok: boolean; revoked_current: boolean }>(
    `/account/sessions/${encodeURIComponent(sessionId)}`,
    {
      method: 'DELETE',
      fallbackError: 'Không thể đăng xuất thiết bị',
    }
  );
}

export function revokeAllSessions(scope: 'others' | 'all'): Promise<{ ok: boolean; scope: string }> {
  return apiJson<{ ok: boolean; scope: string }>(`/account/sessions?scope=${scope}`, {
    method: 'DELETE',
    fallbackError: 'Không thể đăng xuất các thiết bị',
  });
}

export interface AccountAttachmentItem {
  id: string;
  task_id: string;
  file_name: string;
  file_size: number | null;
  mime_type: string | null;
  uploaded_at: string;
  task_title: string | null;
}

export function fetchUserAttachments(): Promise<AccountAttachmentItem[]> {
  return apiJson<AccountAttachmentItem[]>('/account/attachments', {
    fallbackError: 'Không thể tải danh sách tệp đính kèm',
  });
}

export function deleteUserAttachment(attachmentId: string): Promise<void> {
  return apiJson<void>(`/attachments/${encodeURIComponent(attachmentId)}`, {
    method: 'DELETE',
    fallbackError: 'Không thể xóa tệp đính kèm',
  });
}

export interface BackupAttachmentEntry {
  id: string;
  task_id: string;
  file_name: string;
  file_size: number | null;
  mime_type: string | null;
  uploaded_at?: string;
  download_url?: string | null;
}

export interface AccountBackupPayload {
  backup_version: '1.0';
  exported_at: string;
  checksum_sha256: string;
  data: {
    projects: unknown[];
    tags: unknown[];
    tasks: Array<{ id: string }>;
    task_tags: unknown[];
    recurring_tasks: unknown[];
    attachments?: BackupAttachmentEntry[];
  };
}

export interface RestoreBackupResult {
  ok: boolean;
  projects_restored: number;
  tags_restored: number;
  tasks_restored: number;
  recurring_restored: number;
  task_id_map?: Record<string, string>;
  attachments_restored?: number;
  attachments_failed?: number;
}

export function exportAccountBackup(): Promise<AccountBackupPayload> {
  return apiJson<AccountBackupPayload>('/account/backup', {
    timeoutMs: 30_000,
    fallbackError: 'Không thể tạo bản sao lưu dữ liệu',
  });
}

export function restoreAccountBackup(payload: AccountBackupPayload): Promise<RestoreBackupResult> {
  return apiJson<RestoreBackupResult>('/account/restore', {
    method: 'POST',
    body: JSON.stringify(payload),
    timeoutMs: 30_000,
    fallbackError: 'Không thể khôi phục dữ liệu từ file sao lưu',
  });
}

export type FeedbackCategory = 'bug' | 'feature' | 'question' | 'other';

export interface FeedbackPayload {
  submissionId: string;
  images?: File[];
  category: FeedbackCategory;
  subject: string;
  message: string;
  current_route?: string;
  language?: 'vi' | 'en';
}

export function submitFeedback(payload: FeedbackPayload, signal?: AbortSignal): Promise<{ ok: boolean }> {
  const { images, ...fields } = payload;
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined) body.append(key, value);
  }
  for (const file of images ?? []) body.append('images', file);
  return apiJson<{ ok: boolean }>('/account/feedback', {
    method: 'POST',
    signal,
    body,
    timeoutMs: 60_000,
    fallbackError: 'Không thể gửi phản hồi lúc này',
  });
}
