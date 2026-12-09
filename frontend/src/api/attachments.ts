/**
 * @file attachments.ts
 * @description Client-side attachment handling: binary magic bytes inspection,
 * strict SVG XSS sanitization, OOXML validation, upload progress, and storage quota enforcement.
 */

import { supabase, supabaseUrl, supabaseAnonKey } from '../lib/supabase';
import { detectImageType } from '../lib/imageSignature';
import { apiJson } from './client';
import type { Attachment } from '../types';

const BUCKET = 'attachments';
const ORPHAN_QUEUE_KEY = 'orphaned_attachments_queue';

// --- Limits & Supported MIME Types ---

export const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB per file
export const MAX_FILES_PER_TASK = 10; // Max 10 files per task
export const MAX_USER_TOTAL_STORAGE_BYTES = 50 * 1024 * 1024; // 50 MB total quota per user

export const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/svg+xml',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'text/csv',
];

// --- Orphan File Cleanup System ---

/**
 * Stores an orphaned storage path in localStorage to retry deletion later if network drops.
 */
export function queueOrphanForCleanup(storagePath: string): void {
  try {
    const raw = localStorage.getItem(ORPHAN_QUEUE_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    if (!list.includes(storagePath)) {
      list.push(storagePath);
      localStorage.setItem(ORPHAN_QUEUE_KEY, JSON.stringify(list));
    }
  } catch (e) {
    console.error('Failed to queue orphan storage path:', e);
  }
}

/**
 * Scans and purges lingering orphaned storage paths from the queue.
 */
export async function cleanupOrphanAttachments(): Promise<void> {
  try {
    const raw = localStorage.getItem(ORPHAN_QUEUE_KEY);
    if (!raw) return;
    const list: string[] = JSON.parse(raw);
    if (!Array.isArray(list) || list.length === 0) return;

    const remaining: string[] = [];
    for (const path of list) {
      try {
        const { error } = await supabase.storage.from(BUCKET).remove([path]);
        if (error) {
          console.warn(`Retry remove orphan file failed for ${path}:`, error.message);
          remaining.push(path);
        }
      } catch (err) {
        console.warn(`Exception cleaning up orphan file ${path}:`, err);
        remaining.push(path);
      }
    }

    if (remaining.length > 0) {
      localStorage.setItem(ORPHAN_QUEUE_KEY, JSON.stringify(remaining));
    } else {
      localStorage.removeItem(ORPHAN_QUEUE_KEY);
    }
  } catch (e) {
    console.error('Error during cleanupOrphanAttachments:', e);
  }
}

// --- Path Formatting Utilities ---

function sanitizeFileName(fileName: string): string {
  const normalized = fileName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');

  return normalized
    .replace(/[^a-zA-Z0-9.-]/g, '_')
    .replace(/_+/g, '_');
}

function buildStoragePath(userId: string, fileName: string): string {
  const uuid = crypto.randomUUID();
  const cleanName = sanitizeFileName(fileName);
  return `${userId}/${uuid}-${cleanName}`;
}

// --- Deep ZIP / OOXML Structure Validation ---

/**
 * Inspects ZIP and Office OOXML archives (.docx, .xlsx).
 * Verifies [Content_Types].xml and directory structures (word/, xl/) to prevent disguised archives.
 */
async function validateZipOfficeStructure(file: File): Promise<void> {
  const fileNameLower = file.name.toLowerCase();
  const isDocx =
    fileNameLower.endsWith('.docx') ||
    file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const isXlsx =
    fileNameLower.endsWith('.xlsx') ||
    file.type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  if (!isDocx && !isXlsx) {
    throw new Error(
      'Cảnh báo bảo mật: File nén ZIP thông thường không được phép tải lên. Chỉ chấp nhận tài liệu DOCX hoặc XLSX hợp lệ.'
    );
  }

  const maxScanBytes = Math.min(file.size, 131072);
  const slice = file.slice(0, maxScanBytes);
  const buffer = await slice.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  const fileEntries: string[] = [];
  let offset = 0;

  // Scan local file header signatures (0x50 0x4B 0x03 0x04)
  while (offset + 30 <= bytes.length) {
    if (
      bytes[offset] === 0x50 &&
      bytes[offset + 1] === 0x4b &&
      bytes[offset + 2] === 0x03 &&
      bytes[offset + 3] === 0x04
    ) {
      const fileNameLength = bytes[offset + 26] | (bytes[offset + 27] << 8);
      const extraFieldLength = bytes[offset + 28] | (bytes[offset + 29] << 8);
      const nameStart = offset + 30;
      const nameEnd = nameStart + fileNameLength;

      if (nameEnd <= bytes.length) {
        const nameBytes = bytes.subarray(nameStart, nameEnd);
        const entryName = new TextDecoder('utf-8', { fatal: false }).decode(nameBytes);
        fileEntries.push(entryName);
      }
      offset = nameStart + fileNameLength + extraFieldLength;
    } else {
      offset++;
    }
  }

  const textChunk = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  const hasContentTypes =
    fileEntries.includes('[Content_Types].xml') || textChunk.includes('[Content_Types].xml');
  const hasWordDir =
    fileEntries.some((n) => n.startsWith('word/')) || textChunk.includes('word/');
  const hasXlDir =
    fileEntries.some((n) => n.startsWith('xl/')) || textChunk.includes('xl/');

  if (!hasContentTypes) {
    throw new Error(
      'Nội dung file không hợp lệ: Không tìm thấy định dạng tài liệu Office OOXML ([Content_Types].xml)'
    );
  }

  if (isDocx && !hasWordDir) {
    throw new Error('Nội dung file DOCX không hợp lệ (thiếu cấu trúc thư mục word/)');
  }

  if (isXlsx && !hasXlDir) {
    throw new Error('Nội dung file XLSX không hợp lệ (thiếu cấu trúc thư mục xl/)');
  }
}

// --- SVG Sanitization & XSS Inspection ---

/**
 * Validates and sanitizes SVG files via DOMParser to prevent XSS and remote entity injection.
 */
async function validateSvgContent(file: File): Promise<void> {
  const fileNameLower = file.name.toLowerCase();
  if (!fileNameLower.endsWith('.svg') && file.type !== 'image/svg+xml') {
    throw new Error('Nội dung file SVG không khớp với phần mở rộng (.svg) hoặc MIME type');
  }

  const text = await file.text();

  if (text.includes('\0')) {
    throw new Error('File SVG chứa ký tự nhị phân bất thường (NUL byte)');
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(text, 'image/svg+xml');

  const parserError = doc.querySelector('parsererror');
  if (parserError) {
    throw new Error('Cấu trúc file SVG bị lỗi hoặc không phải XML hợp lệ');
  }

  const root = doc.documentElement;
  if (!root || root.nodeName.toLowerCase() !== 'svg') {
    throw new Error('File SVG không có thẻ gốc <svg> hợp lệ');
  }

  // Denylist dangerous elements that can execute script or load external contexts
  const forbiddenTags = new Set([
    'script',
    'foreignobject',
    'iframe',
    'frame',
    'frameset',
    'object',
    'embed',
    'applet',
    'meta',
    'link',
    'base',
    'style',
    'form',
    'input',
    'button',
    'textarea',
    'select',
    'audio',
    'video',
  ]);

  const allElements = doc.querySelectorAll('*');
  for (let i = 0; i < allElements.length; i++) {
    const el = allElements[i];
    const tagName = el.tagName.toLowerCase();

    if (forbiddenTags.has(tagName)) {
      throw new Error(`Cảnh báo bảo mật: File SVG chứa thẻ bị cấm <${tagName}> (nguy cơ XSS)`);
    }

    for (let j = 0; j < el.attributes.length; j++) {
      const attr = el.attributes[j];
      const attrName = attr.name.toLowerCase();
      const rawValue = attr.value;

      // Disallow inline event handlers (onclick, onload, etc.)
      if (attrName.startsWith('on')) {
        throw new Error(
          `Cảnh báo bảo mật: File SVG chứa thuộc tính sự kiện không an toàn (${attr.name})`
        );
      }

      const normalizedValue = rawValue
        // eslint-disable-next-line no-control-regex
        .replace(/[\u0000-\u0020\u007F-\u009F\s]+/g, '')
        .toLowerCase();

      // Disallow javascript: and active URL schemes
      if (
        attrName === 'href' ||
        attrName === 'xlink:href' ||
        attrName === 'src' ||
        attrName === 'action' ||
        attrName === 'formaction' ||
        attrName === 'data'
      ) {
        if (
          normalizedValue.startsWith('javascript:') ||
          normalizedValue.startsWith('vbscript:') ||
          normalizedValue.startsWith('data:text/html') ||
          normalizedValue.startsWith('data:text/javascript') ||
          normalizedValue.startsWith('data:image/svg+xml')
        ) {
          throw new Error(
            `Cảnh báo bảo mật: File SVG chứa liên kết URL không an toàn (${attr.name})`
          );
        }

        if (tagName === 'use' && !rawValue.startsWith('#') && (rawValue.startsWith('http://') || rawValue.startsWith('https://') || rawValue.startsWith('//') || rawValue.startsWith('data:'))) {
          throw new Error('Cảnh báo bảo mật: Thẻ <use> trong SVG không được phép tham chiếu tài nguyên từ xa');
        }
      }

      // Disallow dangerous inline styles (expression, behaviors, @import)
      if (attrName === 'style') {
        if (
          normalizedValue.includes('javascript:') ||
          normalizedValue.includes('expression(') ||
          normalizedValue.includes('behavior:') ||
          normalizedValue.includes('-moz-binding') ||
          normalizedValue.includes('@import') ||
          (normalizedValue.includes('url(') && !normalizedValue.includes('url(#'))
        ) {
          throw new Error('Cảnh báo bảo mật: Thuộc tính style trong SVG chứa biểu thức không an toàn');
        }
      }
    }
  }
}

// --- Binary Signature & Magic Bytes Validation ---

/**
 * Validates file magic bytes against declared MIME type to prevent extension spoofing and malware uploads.
 */
export async function validateFileSignature(file: File): Promise<void> {
  const slice = file.slice(0, 32);
  const buffer = await slice.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  if (bytes.length < 4 && file.size > 0) {
    throw new Error('File bị hỏng hoặc không có dữ liệu');
  }

  // Reject executable formats (PE, ELF, Mach-O, scripts)
  const isExecutable =
    (bytes[0] === 0x4d && bytes[1] === 0x5a) ||
    (bytes[0] === 0x7f && bytes[1] === 0x45 && bytes[2] === 0x4c && bytes[3] === 0x46) ||
    (bytes[0] === 0xca && bytes[1] === 0xfe && bytes[2] === 0xba && bytes[3] === 0xbe) ||
    (bytes[0] === 0x23 && bytes[1] === 0x21);

  if (isExecutable) {
    throw new Error('Cảnh báo bảo mật: File thực thi hoặc script bị cấm tải lên');
  }

  const imageType = detectImageType(bytes);
  const isGIF =
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) &&
    bytes[5] === 0x61;
  const isPDF =
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46;
  const isZipContainer =
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07) &&
    (bytes[3] === 0x04 || bytes[3] === 0x06 || bytes[3] === 0x08);
  const isLegacyOffice =
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0 &&
    bytes[4] === 0xa1 &&
    bytes[5] === 0xb1 &&
    bytes[6] === 0x1a &&
    bytes[7] === 0xe1;

  if (isZipContainer) {
    await validateZipOfficeStructure(file);
    return;
  }

  if (isLegacyOffice) {
    const fileNameLower = file.name.toLowerCase();
    const isDoc = fileNameLower.endsWith('.doc') || file.type === 'application/msword';
    const isXls = fileNameLower.endsWith('.xls') || file.type === 'application/vnd.ms-excel';
    if (!isDoc && !isXls) {
      throw new Error('Nội dung file Office OLE2 không khớp với định dạng .doc hoặc .xls');
    }
    return;
  }

  if (isPDF) {
    if (!file.type.includes('pdf') && !file.name.toLowerCase().endsWith('.pdf')) {
      throw new Error('Nội dung file PDF không khớp với phần mở rộng');
    }
    return;
  }

  if (imageType || isGIF) {
    if (!file.type.startsWith('image/')) {
      throw new Error('Nội dung ảnh không khớp với định dạng được khai báo');
    }
    return;
  }

  const textHeader = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  const isSvg =
    file.type === 'image/svg+xml' ||
    file.name.toLowerCase().endsWith('.svg') ||
    textHeader.toLowerCase().includes('<svg') ||
    (textHeader.toLowerCase().includes('<?xml') && textHeader.toLowerCase().includes('<svg'));

  if (isSvg) {
    await validateSvgContent(file);
    return;
  }

  const fileNameLower = file.name.toLowerCase();
  const isTextOrCsv =
    file.type === 'text/plain' ||
    file.type === 'text/csv' ||
    fileNameLower.endsWith('.txt') ||
    fileNameLower.endsWith('.csv');

  if (isTextOrCsv) {
    for (let i = 0; i < bytes.length; i++) {
      if (bytes[i] === 0x00) {
        throw new Error('File văn bản chứa dữ liệu nhị phân bất thường (NUL byte)');
      }
    }
    return;
  }

  throw new Error(
    `Định dạng chữ ký file không hợp lệ hoặc không được hỗ trợ (${file.type || 'unknown'})`
  );
}

// --- Clock Skew Resilience ---

function isClockSkewError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('JWT issued at future') || msg.includes('PGRST303');
}

export function isClockSkewFailure(err: unknown): boolean {
  return isClockSkewError(err) || (err instanceof Error && err.message.startsWith('Đồng hồ máy tính'));
}

async function withClockSkewRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err: unknown) {
    if (!isClockSkewError(err)) throw err;
    console.warn('Clock skew detected (JWT issued at future). Refreshing session...', err);
    await supabase.auth.refreshSession().catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, 1000));
    try {
      return await fn();
    } catch (err2: unknown) {
      if (!isClockSkewError(err2)) throw err2;
      console.error('Clock skew persists after session refresh', err2);
      throw new Error(
        'Đồng hồ máy tính của bạn đang lệch so với máy chủ. Vui lòng đồng bộ lại ngày giờ hệ thống rồi thử lại.',
        { cause: err2 }
      );
    }
  }
}

// --- Backend API Client ---

async function backendRequest<T>(
  path: string,
  init: RequestInit = {},
  fallbackMsg = 'Yêu cầu thất bại',
): Promise<T> {
  try {
    return await apiJson<T>(path, {
      ...init,
      fallbackError: fallbackMsg,
    });
  } catch (err) {
    if (err instanceof TypeError) {
      throw new Error('Không thể kết nối máy chủ. Hãy kiểm tra backend đang chạy.', { cause: err });
    }
    throw err;
  }
}

// --- Quota & Pre-flight Checks ---

async function checkUserQuotaAndFileLimit(
  taskId: string,
  newFileSize: number,
): Promise<void> {
  await backendRequest<{ ok: true }>(
    `/attachments/check?task_id=${encodeURIComponent(taskId)}&size=${newFileSize}`,
    {},
    'Kiểm tra giới hạn file thất bại',
  );
}

// --- Attachment Operations ---

/**
 * Retrieves all attachments associated with a given task ID.
 */
export async function fetchAttachments(taskId: string): Promise<Attachment[]> {
  return backendRequest<Attachment[]>(
    `/attachments?task_id=${encodeURIComponent(taskId)}`,
    {},
    'Lỗi tải danh sách file đính kèm',
  );
}

/**
 * Uploads an attachment to Supabase Storage with progress tracking, then persists metadata in DB.
 */
export async function uploadAttachment(
  taskId: string,
  file: File,
  onProgress?: (pct: number) => void
): Promise<Attachment> {
  if (file.size > MAX_FILE_SIZE) {
    throw new Error(`File quá lớn. Tối đa ${MAX_FILE_SIZE / (1024 * 1024)} MB`);
  }

  await validateFileSignature(file);

  const {
    data: { session },
  } = await supabase.auth.getSession();
  const user = session?.user;

  if (!user) {
    throw new Error('Bạn cần đăng nhập để thực hiện tải file');
  }

  await checkUserQuotaAndFileLimit(taskId, file.size);
  const storagePath = buildStoragePath(user.id, file.name);

  // Upload to storage bucket
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token || supabaseAnonKey;

    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${supabaseUrl}/storage/v1/object/${BUCKET}/${storagePath}`);
      xhr.setRequestHeader('apikey', supabaseAnonKey);
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      xhr.setRequestHeader('x-upsert', 'false');
      xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');

      if (onProgress) {
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) {
            const percent = Math.round((e.loaded / e.total) * 100);
            onProgress(percent);
          }
        };
      }

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve();
        } else {
          try {
            const res = JSON.parse(xhr.responseText);
            const msg = res.message || res.error || res.msg || `Tải file thất bại (${xhr.status})`;
            reject(new Error(msg));
          } catch {
            const msg = xhr.statusText ? `Tải file thất bại (${xhr.status}: ${xhr.statusText})` : `Tải file thất bại (${xhr.status})`;
            reject(new Error(msg));
          }
        }
      };

      xhr.onerror = () => {
        reject(new Error('Lỗi kết nối mạng khi tải file'));
      };

      xhr.send(file);
    });
  } catch (uploadErr) {
    supabase.storage.from(BUCKET).remove([storagePath]).catch(() => {});
    throw uploadErr instanceof Error ? uploadErr : new Error('Upload storage thất bại');
  }

  // Persist record in database
  try {
    const record = await backendRequest<Attachment>(
      '/attachments',
      {
        method: 'POST',
        body: JSON.stringify({
          task_id: taskId,
          storage_path: storagePath,
          file_name: file.name,
          file_size: file.size,
          mime_type: file.type || 'application/octet-stream',
        }),
      },
      'Lưu thông tin file thất bại',
    );

    return record;
  } catch (dbErr) {
    // Rollback file on storage if DB insertion fails
    await supabase.storage.from(BUCKET).remove([storagePath]).catch(() => {
      queueOrphanForCleanup(storagePath);
    });
    queueOrphanForCleanup(storagePath);
    throw dbErr instanceof Error ? dbErr : new Error('Lỗi ghi dữ liệu file đính kèm');
  }
}

/**
 * Creates a signed download URL for an attachment file.
 */
export async function getSignedUrl(storagePath: string, expiresIn: number = 3600): Promise<string> {
  return withClockSkewRetry(async () => {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(storagePath, expiresIn);

    if (error || !data?.signedUrl) {
      throw new Error(error?.message || 'Không thể tạo đường dẫn tải file');
    }

    return data.signedUrl;
  });
}

/**
 * Triggers browser file download from a signed URL.
 */
export async function forceDownload(url: string, fileName: string): Promise<void> {
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) {
    throw new Error('Không thể tải file từ máy chủ');
  }
  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(blobUrl);
}

/**
 * Deletes attachment metadata and its storage object via backend.
 */
export async function deleteAttachment(attachmentId: string, _storagePath?: string): Promise<void> {
  void _storagePath;
  await backendRequest<void>(
    `/attachments/${encodeURIComponent(attachmentId)}`,
    { method: 'DELETE' },
    'Xóa file thất bại',
  );
}