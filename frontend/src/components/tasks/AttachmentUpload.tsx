import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useUploadAttachment } from '../../hooks/useTasks';
import { toast } from '../../store/toastStore';
import { ALLOWED_MIME_TYPES, MAX_FILE_SIZE } from '../../api/attachments';
import styles from './AttachmentUpload.module.css';

interface AttachmentUploadProps {
  taskId: string;
  onSuccess?: () => void;
}

export default function AttachmentUpload({ taskId, onSuccess }: AttachmentUploadProps) {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  const uploadMutation = useUploadAttachment(taskId);

  const processFile = async (file: File) => {
    // Validate size
    if (file.size > MAX_FILE_SIZE) {
      toast.error(t('attachment.err_too_large'));
      return;
    }

    // Validate type
    if (file.type && !ALLOWED_MIME_TYPES.includes(file.type)) {
      toast.error(t('attachment.err_invalid_type'));
      return;
    }

    try {
      setUploadProgress(0);
      await uploadMutation.mutateAsync({
        file,
        onProgress: (pct) => setUploadProgress(pct),
      });
      toast.success(t('attachment.upload_success'));
      onSuccess?.();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : t('attachment.err_upload_failed'));
    } finally {
      setUploadProgress(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  return (
    <div className={styles.uploadContainer}>
      <input
        ref={fileInputRef}
        type="file"
        className={styles.hiddenInput}
        onChange={handleFileChange}
        accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv"
      />

      <div
        className={`${styles.dropZone} ${isDragOver ? styles.dropZoneActive : ''}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
      >
        <div className={styles.uploadIconWrapper}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </svg>
        </div>
        <p className={styles.dropZoneText}>
          {t('attachment.drop_hint')}{' '}
          <span className={styles.dropZoneLink}>{t('attachment.click_to_select')}</span>
        </p>
        <p className={styles.dropZoneHint}>{t('attachment.allowed_types')}</p>
      </div>

      {uploadProgress !== null && (
        <div className={styles.progressContainer}>
          <div className={styles.progressBar}>
            <div
              className={styles.progressFill}
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
          <div className={styles.progressText}>
            <span>{t('attachment.uploading')}</span>
            <span>{uploadProgress}%</span>
          </div>
        </div>
      )}
    </div>
  );
}
