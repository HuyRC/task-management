import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useAttachments, useDeleteAttachment } from '../../hooks/useTasks';
import { getSignedUrl, forceDownload } from '../../api/attachments';
import { toast } from '../../store/toastStore';
import type { Attachment } from '../../types';
import styles from './AttachmentList.module.css';

interface AttachmentListProps {
  taskId: string;
  hideHeading?: boolean;
}

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function getFileEmoji(mimeType: string | null, fileName: string): string {
  if (mimeType?.startsWith('image/')) return '🖼️';
  if (mimeType === 'application/pdf' || fileName.endsWith('.pdf')) return '📄';
  if (mimeType?.includes('word') || fileName.endsWith('.docx') || fileName.endsWith('.doc')) return '📝';
  if (mimeType?.includes('sheet') || mimeType?.includes('excel') || fileName.endsWith('.xlsx') || fileName.endsWith('.csv')) return '📊';
  return '📁';
}

function AttachmentCard({
  att,
  taskId,
}: {
  att: Attachment;
  taskId: string;
}) {
  const { t } = useTranslation();
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [loadingUrl, setLoadingUrl] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Ref holding confirmation timer ID to prevent leaks and race conditions
  const deleteTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const deleteMutation = useDeleteAttachment(taskId);
  const isImage = att.mime_type?.startsWith('image/');

  useEffect(() => {
    let isMounted = true;
    getSignedUrl(att.storage_path)
      .then((url) => {
        if (isMounted) setSignedUrl(url);
      })
      .catch((err) => {
        console.error('Failed to get signed URL', err);
      })
      .finally(() => {
        if (isMounted) setLoadingUrl(false);
      });

    return () => {
      isMounted = false;
      // Clear timeout on unmount
      if (deleteTimeoutRef.current) {
        clearTimeout(deleteTimeoutRef.current);
        deleteTimeoutRef.current = null;
      }
    };
  }, [att.storage_path]);

  const handleDownload = async () => {
    try {
      setDownloading(true);
      const targetUrl = signedUrl;

      // 1. Attempt download with cached signed URL
      if (targetUrl) {
        try {
          await forceDownload(targetUrl, att.file_name);
          return;
        } catch (initialErr) {
          console.warn('Initial download failed with cached URL; fetching fresh signed URL...', initialErr);
        }
      }

      // 2. Fetch fresh signed URL if missing or expired, then retry download
      const freshUrl = await getSignedUrl(att.storage_path);
      setSignedUrl(freshUrl);
      await forceDownload(freshUrl, att.file_name);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : t('attachment.err_download_failed', 'Không thể tải file'));
    } finally {
      setDownloading(false);
    }
  };

  const handleDelete = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      // Clear previous timer before setting a new one
      if (deleteTimeoutRef.current) {
        clearTimeout(deleteTimeoutRef.current);
      }
      deleteTimeoutRef.current = setTimeout(() => {
        setConfirmDelete(false);
        deleteTimeoutRef.current = null;
      }, 3000);
      return;
    }

    // User confirmed deletion: clear timer immediately
    if (deleteTimeoutRef.current) {
      clearTimeout(deleteTimeoutRef.current);
      deleteTimeoutRef.current = null;
    }
    setConfirmDelete(false);

    try {
      await deleteMutation.mutateAsync({
        attachmentId: att.id,
        storagePath: att.storage_path,
      });
      toast.success(t('attachment.delete_success'));
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : t('attachment.err_delete_failed'));
    }
  };

  // Automatically refresh signed URL if <img> fails to load (e.g. expired preview token)
  const handleImageError = async () => {
    try {
      const freshUrl = await getSignedUrl(att.storage_path);
      setSignedUrl(freshUrl);
    } catch (err) {
      console.error('Failed to refresh signed URL for attachment image:', err);
    }
  };

  return (
    <div className={styles.card}>
      {isImage ? (
        signedUrl ? (
          <img
            src={signedUrl}
            alt={att.file_name}
            className={styles.imgPreview}
            loading="lazy"
            onError={handleImageError}
          />
        ) : (
          <div className={styles.fileIcon}>
            <span className={styles.fileIconEmoji}>🖼️</span>
            <span className={styles.fileIconName}>
              {loadingUrl ? '...' : att.file_name}
            </span>
          </div>
        )
      ) : (
        <div className={styles.fileIcon}>
          <span className={styles.fileIconEmoji}>
            {getFileEmoji(att.mime_type, att.file_name)}
          </span>
          <span className={styles.fileIconName} title={att.file_name}>
            {att.file_name}
          </span>
        </div>
      )}

      <div className={styles.cardFooter}>
        <span className={styles.fileName} title={att.file_name}>
          {att.file_name}
        </span>
        <span className={styles.fileSize}>{formatBytes(att.file_size)}</span>

        <div className={styles.cardActions}>
          <button
            type="button"
            className={`${styles.actionBtn} ${styles.downloadBtn}`}
            onClick={handleDownload}
            disabled={downloading}
            title={t('attachment.download')}
            aria-label={t('attachment.download')}
          >
            {downloading ? (
              <span className={styles.btnSpinner} />
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
            )}
          </button>

          <button
            type="button"
            className={`${styles.actionBtn} ${styles.deleteBtn} ${confirmDelete ? styles.deleteBtnConfirm : ''}`}
            onClick={handleDelete}
            disabled={deleteMutation.isPending}
            title={confirmDelete ? t('attachment.confirm_delete') : t('attachment.delete')}
            aria-label={confirmDelete ? t('attachment.confirm_delete') : t('attachment.delete')}
          >
            {deleteMutation.isPending ? (
              <span className={styles.btnSpinner} />
            ) : confirmDelete ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 6h18" />
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
                <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                <line x1="10" y1="11" x2="10" y2="17" />
                <line x1="14" y1="11" x2="14" y2="17" />
              </svg>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AttachmentList({ taskId, hideHeading = false }: AttachmentListProps) {
  const { t } = useTranslation();
  const { data: attachments = [], isLoading, isError, error, refetch } = useAttachments(taskId);

  if (isLoading) {
    return (
      <div style={{ display: 'flex', gap: '8px', padding: '12px 0' }}>
        <div className="spinner" style={{ width: 18, height: 18 }} />
        <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
          {t('common.saving', 'Đang tải...')}
        </span>
      </div>
    );
  }

  if (isError) {
    return (
      <div className={styles.empty} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
        <p style={{ color: 'var(--color-overdue)', margin: 0, fontWeight: 500 }}>
          {t('attachment.err_fetch_failed', 'Không thể tải danh sách tệp đính kèm')}
        </p>
        {error instanceof Error && (
          <p style={{ fontSize: '11px', color: 'var(--color-text-muted)', margin: 0, wordBreak: 'break-word', maxWidth: '100%' }}>
            {error.message}
          </p>
        )}
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ fontSize: '12px', padding: '2px 8px', marginTop: '4px' }}
          onClick={() => refetch()}
        >
          🔄 {t('common.retry', 'Thử lại')}
        </button>
      </div>
    );
  }

  if (attachments.length === 0) {
    return (
      <div className={styles.empty}>
        <p>{t('attachment.no_attachments')}</p>
      </div>
    );
  }

  return (
    <div className={styles.section}>
      {!hideHeading && (
        <div className={styles.sectionHeader}>
          <span className={styles.sectionTitle}>
            📎 {t('attachment.section_title')}
            <span className={styles.badge}>{attachments.length}</span>
          </span>
        </div>
      )}
      <div className={styles.grid}>
        {attachments.map((att) => (
          <AttachmentCard key={att.id} att={att} taskId={taskId} />
        ))}
      </div>
    </div>
  );
}
