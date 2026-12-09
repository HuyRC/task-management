import JSZip from 'jszip';
import { supabaseUrl } from '../lib/supabase';
import {
  fetchUserAttachments,
  restoreAccountBackup,
  type AccountBackupPayload,
  type RestoreBackupResult,
} from '../api/account';
import { uploadAttachment } from '../api/attachments';

const MAX_ZIP_BYTES = 65 * 1024 * 1024; // 65 MB
const MAX_UNCOMPRESSED_BYTES = 65 * 1024 * 1024; // Anti-Zip-Bomb guard
const MAX_ZIP_ENTRIES = 500;
const DOWNLOAD_TIMEOUT_MS = 30_000;
const PBKDF2_ITERATIONS = 250_000;
const ATTACHMENT_CONCURRENCY = 4;

async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  let index = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) {
      const current = items[index++];
      await worker(current);
    }
  });
  await Promise.all(runners);
}

export class BackupPasswordRequiredError extends Error {
  constructor() {
    super('File sao lưu này được mã hóa. Vui lòng nhập mật khẩu để giải mã.');
    this.name = 'BackupPasswordRequiredError';
  }
}

interface EncryptedBackupMeta {
  encrypted: true;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt_b64: string;
  iv_b64: string;
}

const ALLOWED_STORAGE_ORIGIN = (() => {
  try {
    return new URL(supabaseUrl).origin;
  } catch {
    return '';
  }
})();

function sanitizeEntryFileName(name: string): string {
  const cleaned = name
    .replaceAll('..', '_')
    .replace(/[/\\:*?"<>|]/g, '_')
    .trim();
  return cleaned || 'attachment';
}

function isUnsafeZipPath(path: string): boolean {
  return (
    path.startsWith('/') ||
    path.startsWith('\\') ||
    path.includes('..') ||
    path.includes('\0')
  );
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function deriveAesKey(
  password: string,
  salt: Uint8Array,
  iterations: number
): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: new Uint8Array(salt),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function encryptZipBytes(plainBytes: Uint8Array, password: string): Promise<Blob> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(password, salt, PBKDF2_ITERATIONS);

  const cipherBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: new Uint8Array(iv) },
    key,
    new Uint8Array(plainBytes)
  );

  const meta: EncryptedBackupMeta = {
    encrypted: true,
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    salt_b64: bytesToBase64(salt),
    iv_b64: bytesToBase64(iv),
  };

  const outerZip = new JSZip();
  outerZip.file('meta.json', JSON.stringify(meta, null, 2));
  outerZip.file('encrypted.bin', new Uint8Array(cipherBuffer));

  return outerZip.generateAsync({
    type: 'blob',
    compression: 'STORE',
  });
}

async function decryptZipBytes(
  cipherBytes: Uint8Array,
  meta: EncryptedBackupMeta,
  password: string
): Promise<Uint8Array> {
  const salt = base64ToBytes(meta.salt_b64);
  const iv = base64ToBytes(meta.iv_b64);
  const iterations = Math.min(Math.max(Number(meta.iterations) || PBKDF2_ITERATIONS, 10_000), 1_000_000);
  const key = await deriveAesKey(password, salt, iterations);

  try {
    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: new Uint8Array(iv) },
      key,
      new Uint8Array(cipherBytes)
    );
    return new Uint8Array(plainBuffer);
  } catch {
    throw new Error('Mật khẩu giải mã file sao lưu không chính xác.');
  }
}

function validateZipStructure(zip: JSZip): void {
  const entryNames = Object.keys(zip.files);
  if (entryNames.length > MAX_ZIP_ENTRIES) {
    throw new Error('File sao lưu .zip chứa quá nhiều mục (tối đa 500).');
  }
  for (const name of entryNames) {
    if (isUnsafeZipPath(name)) {
      throw new Error('Phát hiện đường dẫn không hợp lệ bên trong file .zip.');
    }
  }
}

/**
 * Packages `backup.json` and downloaded attachment binaries into a single `.zip` archive.
 * If `password` is provided, encrypts the inner archive with AES-256-GCM (PBKDF2-SHA256).
 */
export async function createBackupZipBlob(
  backup: AccountBackupPayload,
  password?: string
): Promise<{ blob: Blob; attachmentsIncluded: number; attachmentsSkipped: number; encrypted: boolean }> {
  const zip = new JSZip();
  zip.file('backup.json', JSON.stringify(backup, null, 2));

  let attachmentsIncluded = 0;
  let attachmentsSkipped = 0;

  const attachments = backup.data.attachments ?? [];
  await runWithConcurrency(attachments, ATTACHMENT_CONCURRENCY, async (att) => {
    if (!att.download_url) {
      attachmentsSkipped += 1;
      return;
    }

    let urlOrigin: string;
    try {
      urlOrigin = new URL(att.download_url).origin;
    } catch {
      attachmentsSkipped += 1;
      return;
    }

    if (!ALLOWED_STORAGE_ORIGIN || urlOrigin !== ALLOWED_STORAGE_ORIGIN) {
      attachmentsSkipped += 1;
      return;
    }

    try {
      const res = await fetch(att.download_url, {
        signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
      });
      if (!res.ok) {
        attachmentsSkipped += 1;
        return;
      }
      const fileBlob = await res.blob();
      const safeName = sanitizeEntryFileName(att.file_name);
      zip.file(`attachments/${att.id}/${safeName}`, fileBlob);
      attachmentsIncluded += 1;
    } catch {
      attachmentsSkipped += 1;
    }
  });

  const trimmedPassword = password?.trim();
  if (trimmedPassword) {
    const innerBytes = await zip.generateAsync({
      type: 'uint8array',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });
    const encryptedBlob = await encryptZipBytes(innerBytes, trimmedPassword);
    return {
      blob: encryptedBlob,
      attachmentsIncluded,
      attachmentsSkipped,
      encrypted: true,
    };
  }

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  return { blob, attachmentsIncluded, attachmentsSkipped, encrypted: false };
}

/**
 * Validates and extracts a `.zip` backup archive (supports AES-256-GCM encrypted archives),
 * restores DB records via `/api/account/restore` (with cross-account UUID remapping),
 * and re-uploads missing attachments through `uploadAttachment`.
 */
export async function restoreFromBackupZip(
  file: File,
  password?: string
): Promise<RestoreBackupResult> {
  if (file.size > MAX_ZIP_BYTES) {
    throw new Error('File sao lưu .zip vượt quá giới hạn tối đa 65 MB.');
  }

  let zip = await JSZip.loadAsync(file);
  validateZipStructure(zip);

  const metaEntry = zip.file('meta.json');
  const encryptedEntry = zip.file('encrypted.bin');

  if (metaEntry && encryptedEntry) {
    const metaBytes = await metaEntry.async('uint8array');
    const meta = JSON.parse(new TextDecoder().decode(metaBytes)) as EncryptedBackupMeta;
    if (meta.encrypted) {
      const trimmedPassword = password?.trim();
      if (!trimmedPassword) {
        throw new BackupPasswordRequiredError();
      }
      const cipherBytes = await encryptedEntry.async('uint8array');
      if (cipherBytes.byteLength > MAX_UNCOMPRESSED_BYTES) {
        throw new Error('Dung lượng dữ liệu mã hóa vượt quá giới hạn an toàn (65 MB).');
      }
      const decryptedBytes = await decryptZipBytes(cipherBytes, meta, trimmedPassword);
      zip = await JSZip.loadAsync(decryptedBytes);
      validateZipStructure(zip);
    }
  }

  const backupJsonEntry = zip.file('backup.json');
  if (!backupJsonEntry) {
    throw new Error('Không tìm thấy backup.json bên trong file .zip.');
  }

  let totalUncompressed = 0;
  const jsonBytes = await backupJsonEntry.async('uint8array');
  totalUncompressed += jsonBytes.byteLength;
  if (totalUncompressed > MAX_UNCOMPRESSED_BYTES) {
    throw new Error('Dung lượng giải nén vượt quá giới hạn an toàn (65 MB).');
  }

  const payload = JSON.parse(new TextDecoder().decode(jsonBytes)) as AccountBackupPayload;
  const dbResult = await restoreAccountBackup(payload);

  const backupAttachments = payload.data.attachments ?? [];
  if (backupAttachments.length === 0) {
    return { ...dbResult, attachments_restored: 0, attachments_failed: 0 };
  }

  const existingAttachments = await fetchUserAttachments().catch(() => []);
  const existingIds = new Set(existingAttachments.map((a) => a.id));
  const existingSignatures = new Set(
    existingAttachments.map((a) => `${a.task_id}:${a.file_name}:${a.file_size ?? ''}`)
  );

  let attachmentsRestored = 0;
  let attachmentsFailed = 0;

  const toUpload: Array<{
    targetTaskId: string;
    safeName: string;
    mimeType: string;
    entry: JSZip.JSZipObject;
  }> = [];

  for (const att of backupAttachments) {
    const targetTaskId = dbResult.task_id_map?.[att.task_id] ?? att.task_id;
    const isSameTaskId = targetTaskId === att.task_id;

    const sig = `${targetTaskId}:${att.file_name}:${att.file_size ?? ''}`;
    if ((isSameTaskId && existingIds.has(att.id)) || existingSignatures.has(sig)) {
      continue;
    }
    existingSignatures.add(sig);

    const safeName = sanitizeEntryFileName(att.file_name);
    const entry = zip.file(`attachments/${att.id}/${safeName}`);
    if (!entry) {
      attachmentsFailed += 1;
      continue;
    }

    toUpload.push({
      targetTaskId,
      safeName,
      mimeType: att.mime_type || 'application/octet-stream',
      entry,
    });
  }

  await runWithConcurrency(toUpload, ATTACHMENT_CONCURRENCY, async (item) => {
    try {
      const bytes = await item.entry.async('uint8array');
      totalUncompressed += bytes.byteLength;
      if (totalUncompressed > MAX_UNCOMPRESSED_BYTES) {
        throw new Error('Dung lượng giải nén vượt quá giới hạn an toàn (65 MB).');
      }

      const fileObj = new File([new Uint8Array(bytes)], item.safeName, {
        type: item.mimeType,
      });
      await uploadAttachment(item.targetTaskId, fileObj);
      attachmentsRestored += 1;
    } catch {
      attachmentsFailed += 1;
    }
  });

  return {
    ...dbResult,
    attachments_restored: attachmentsRestored,
    attachments_failed: attachmentsFailed,
  };
}
