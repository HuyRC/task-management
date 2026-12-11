import { memo, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTasks } from '../../hooks/useTasks';
import { useTwoStepConfirm } from '../../hooks/useTwoStepConfirm';
import { toast } from '../../store/toastStore';
import {
  fetchStorageUsage,
  fetchUserAttachments,
  deleteUserAttachment,
  exportAccountBackup,
  restoreAccountBackup,
  type AccountBackupPayload,
} from '../../api/account';
import {
  createBackupZipBlob,
  restoreFromBackupZip,
  BackupPasswordRequiredError,
} from '../../utils/backupZip';
import Modal from '../common/Modal';
import styles from '../../pages/AccountPage.module.css';

function formatBytesToMB(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(1);
}

function formatFileSize(bytes: number | null): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function downloadFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const AccountDataSection = memo(function AccountDataSection() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language?.startsWith('en') ? 'en-US' : 'vi-VN';
  const queryClient = useQueryClient();
  const { data: tasks = [] } = useTasks();

  const { completedTasksCount, inProgressTasksCount, overdueTasksCount, totalTasksCount } = useMemo(() => {
    let completed = 0;
    let inProgress = 0;
    let overdue = 0;
    for (const task of tasks) {
      if (task.status === 'completed') completed += 1;
      else if (task.status === 'overdue') overdue += 1;
      else if (task.status === 'todo' || task.status === 'in_progress') inProgress += 1;
    }
    return {
      completedTasksCount: completed,
      inProgressTasksCount: inProgress,
      overdueTasksCount: overdue,
      totalTasksCount: tasks.length,
    };
  }, [tasks]);

  const [exportFormat, setExportFormat] = useState<'csv' | 'json'>('csv');
  const [backupPassword, setBackupPassword] = useState('');
  const [pendingZipFile, setPendingZipFile] = useState<File | null>(null);
  const [decryptPassword, setDecryptPassword] = useState('');
  const [isExportingBackup, setIsExportingBackup] = useState(false);
  const [isRestoringBackup, setIsRestoringBackup] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const [filesModalOpen, setFilesModalOpen] = useState(false);
  const { confirmKey: confirmDeleteId, requestConfirm, resetConfirm } = useTwoStepConfirm();
  const [deletingFileId, setDeletingFileId] = useState<string | null>(null);

  const {
    data: storageUsage,
    isError: storageError,
    refetch: refetchStorage,
  } = useQuery({
    queryKey: ['account-storage'],
    queryFn: fetchStorageUsage,
    staleTime: 60_000,
  });

  const {
    data: attachments = [],
    isLoading: loadingAttachments,
    isError: attachmentsError,
    refetch: refetchAttachments,
  } = useQuery({
    queryKey: ['account-attachments'],
    queryFn: fetchUserAttachments,
    enabled: filesModalOpen,
    staleTime: 15_000,
  });

  const usedBytes = storageUsage?.used_bytes ?? 0;
  const quotaBytes = storageUsage?.quota_bytes ?? 50 * 1024 * 1024;
  const fileCount = storageUsage?.file_count ?? 0;
  const storagePercent = Math.min(100, Math.round((usedBytes / quotaBytes) * 100));
  const storageBarColor =
    storagePercent >= 90
      ? 'linear-gradient(90deg, #ef4444, #dc2626)'
      : storagePercent >= 75
        ? 'linear-gradient(90deg, #f59e0b, #d97706)'
        : undefined;

  const handleDeleteAttachment = async (attachmentId: string) => {
    if (!requestConfirm(attachmentId)) return;
    setDeletingFileId(attachmentId);

    try {
      await deleteUserAttachment(attachmentId);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['account-storage'] }),
        queryClient.invalidateQueries({ queryKey: ['account-attachments'] }),
        queryClient.invalidateQueries({ queryKey: ['attachments'] }),
        queryClient.invalidateQueries({ queryKey: ['tasks'] }),
      ]);
      toast.success(t('account.toast_file_deleted'));
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : t('account.err_delete_file'));
    } finally {
      setDeletingFileId(null);
    }
  };

  const handleExport = () => {
    if (tasks.length === 0) return toast.error(t('account.toast_no_tasks_export'));
    const date = new Date().toISOString().slice(0, 10);
    if (exportFormat === 'json') {
      downloadFile(
        new Blob([JSON.stringify(tasks, null, 2)], { type: 'application/json' }),
        `tasks_${date}.json`
      );
    } else {
      const headers = ['id', 'title', 'description', 'status', 'priority', 'start_date', 'due_date', 'created_at'];
      const rows = tasks.map((task) =>
        headers.map((header) => {
          const value = (task as unknown as Record<string, unknown>)[header] ?? '';
          return `"${String(value).replace(/"/g, '""')}"`;
        }).join(',')
      );
      const csv = [headers.join(','), ...rows].join('\n');
      downloadFile(
        new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }),
        `tasks_${date}.csv`
      );
    }
    toast.success(
      t('account.toast_export_success', {
        count: tasks.length,
        format: exportFormat.toUpperCase(),
      })
    );
  };

  const handleFullBackup = async () => {
    setIsExportingBackup(true);
    try {
      const backup = await exportAccountBackup();
      const { blob, attachmentsSkipped } = await createBackupZipBlob(backup, backupPassword);
      const date = new Date().toISOString().slice(0, 10);
      downloadFile(blob, `taskflow_backup_${date}.zip`);
      setBackupPassword('');
      toast.success(t('account.toast_backup_success'));
      if (attachmentsSkipped > 0) {
        toast.warning(t('account.toast_backup_skipped_files', { count: attachmentsSkipped }));
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : t('account.toast_restore_invalid'));
    } finally {
      setIsExportingBackup(false);
    }
  };

  const runRestore = async (file: File, password?: string) => {
    setIsRestoringBackup(true);
    try {
      const isZip =
        file.name.toLowerCase().endsWith('.zip') ||
        file.type === 'application/zip' ||
        file.type === 'application/x-zip-compressed';

      const result = isZip
        ? await restoreFromBackupZip(file, password)
        : await restoreAccountBackup(JSON.parse(await file.text()) as AccountBackupPayload);

      setPendingZipFile(null);
      setDecryptPassword('');

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['tasks'] }),
        queryClient.invalidateQueries({ queryKey: ['projects'] }),
        queryClient.invalidateQueries({ queryKey: ['tags'] }),
        queryClient.invalidateQueries({ queryKey: ['recurring-tasks'] }),
        queryClient.invalidateQueries({ queryKey: ['notifications'] }),
        queryClient.invalidateQueries({ queryKey: ['account-storage'] }),
        queryClient.invalidateQueries({ queryKey: ['account-attachments'] }),
        queryClient.invalidateQueries({ queryKey: ['attachments'] }),
      ]);
      toast.success(
        t('account.toast_restore_success', {
          tasks: result.tasks_restored,
          projects: result.projects_restored,
          tags: result.tags_restored,
          recurring: result.recurring_restored,
          attachments: result.attachments_restored ?? 0,
        })
      );
      if ((result.attachments_failed ?? 0) > 0) {
        toast.warning(
          t('account.toast_restore_failed_files', { count: result.attachments_failed })
        );
      }
    } catch (err: unknown) {
      if (err instanceof BackupPasswordRequiredError) {
        setPendingZipFile(file);
        return;
      }
      if (err instanceof SyntaxError) {
        toast.error(t('account.toast_restore_invalid'));
      } else {
        toast.error(err instanceof Error ? err.message : t('account.toast_restore_invalid'));
      }
    } finally {
      setIsRestoringBackup(false);
    }
  };

  const handleRestoreFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await runRestore(file);
  };

  return (
    <div className={styles.section}>
      <div className={styles.sectionHeader}>
        <div className={`${styles.sectionIconBadge} ${styles.badgeData}`}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <ellipse cx="12" cy="5" rx="9" ry="3" />
            <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
            <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
          </svg>
        </div>
        <div>
          <h2 className={styles.sectionTitle}>{t('account.data_title')}</h2>
          <p className={styles.sectionSub}>{t('account.data_subtitle')}</p>
        </div>
      </div>

      <div className={styles.dataStats}>
        <div className={styles.dataStat}>
          <span className={styles.dataStatValue}>{totalTasksCount}</span>
          <span className={styles.dataStatLabel}>{t('account.total_tasks')}</span>
        </div>
        <div className={styles.dataStat}>
          <span className={styles.dataStatValue}>{inProgressTasksCount}</span>
          <span className={styles.dataStatLabel}>{t('account.in_progress_tasks')}</span>
        </div>
        <div className={styles.dataStat}>
          <span className={styles.dataStatValue}>{completedTasksCount}</span>
          <span className={styles.dataStatLabel}>{t('account.completed_tasks')}</span>
        </div>
        <div className={styles.dataStat}>
          <span className={styles.dataStatValue} style={{ color: '#ef4444' }}>
            {overdueTasksCount}
          </span>
          <span className={styles.dataStatLabel}>{t('account.overdue_tasks')}</span>
        </div>
      </div>

      <div className={styles.storageBox}>
        <div className={styles.storageHeader}>
          <span className={styles.storageTitle}>{t('account.info_storage_label')}</span>
          <div className={styles.storageRightGroup}>
            {storageError ? (
              <span className={styles.storageMeta} role="alert">
                {t('account.err_storage_load')}{' '}
                <button type="button" className={styles.manageFilesBtn} onClick={() => refetchStorage()}>
                  {t('account.retry_load')}
                </button>
              </span>
            ) : (
              <span className={styles.storageMeta}>
                {formatBytesToMB(usedBytes)} MB / {formatBytesToMB(quotaBytes)} MB ({storagePercent}%) · {t('account.info_storage_files', { count: fileCount })}
              </span>
            )}
            <button
              type="button"
              className={styles.manageFilesBtn}
              onClick={() => setFilesModalOpen(true)}
            >
              {t('account.manage_files')}
            </button>
          </div>
        </div>
        {!storageError && (
          <div className={styles.storageBarTrack}>
            <div
              className={styles.storageBarFill}
              style={{
                width: `${storagePercent}%`,
                ...(storageBarColor ? { background: storageBarColor } : {}),
              }}
            />
          </div>
        )}
      </div>

      <div className={styles.exportCard}>
        <p className={styles.fieldLabel}>{t('account.export_tasks_title')}</p>
        <p className={styles.fieldHint} style={{ marginBottom: 16 }}>
          {t('account.export_tasks_desc', { count: tasks.length })}
        </p>
        <div className={styles.exportFormatRow}>
          {(['csv', 'json'] as const).map((fmt) => (
            <label
              key={fmt}
              className={`${styles.exportOption} ${
                exportFormat === fmt ? styles.exportOptionActive : ''
              }`}
            >
              <input
                type="radio"
                name="export-format"
                value={fmt}
                checked={exportFormat === fmt}
                onChange={() => setExportFormat(fmt)}
                style={{ display: 'none' }}
              />
              <span className={styles.exportFmt}>{fmt.toUpperCase()}</span>
              <span className={styles.exportFmtDesc}>
                {fmt === 'csv' ? t('account.export_csv_desc') : t('account.export_json_desc')}
              </span>
            </label>
          ))}
        </div>
        <button
          type="button"
          className={styles.btnPrimary}
          onClick={handleExport}
          disabled={tasks.length === 0}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          <span>{t('account.download_btn', { format: exportFormat.toUpperCase() })}</span>
        </button>
      </div>

      <div className={styles.exportCard} style={{ marginTop: 16 }}>
        <p className={styles.fieldLabel}>{t('account.full_backup_title')}</p>
        <p className={styles.fieldHint} style={{ marginBottom: 16 }}>
          {t('account.full_backup_desc')}
        </p>
        <input
          type="password"
          className={styles.input}
          value={backupPassword}
          onChange={(e) => setBackupPassword(e.target.value)}
          placeholder={t('account.backup_password_placeholder')}
          autoComplete="new-password"
          style={{ marginBottom: 12 }}
        />
        <input
          ref={restoreInputRef}
          type="file"
          accept=".zip,.json,application/zip,application/json"
          style={{ display: 'none' }}
          onChange={handleRestoreFileChange}
        />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button
            type="button"
            className={styles.btnPrimary}
            onClick={handleFullBackup}
            disabled={isExportingBackup || isRestoringBackup}
          >
            <span>
              {isExportingBackup ? t('account.backup_downloading') : t('account.backup_download_btn')}
            </span>
          </button>
          <button
            type="button"
            className={styles.manageFilesBtn}
            onClick={() => restoreInputRef.current?.click()}
            disabled={isExportingBackup || isRestoringBackup}
          >
            {isRestoringBackup ? t('account.backup_restoring') : t('account.backup_restore_btn')}
          </button>
        </div>
      </div>

      <Modal
        isOpen={filesModalOpen}
        onClose={() => {
          setFilesModalOpen(false);
          resetConfirm();
        }}
        title={t('account.manage_files_title')}
        maxWidth="560px"
      >
        {loadingAttachments ? (
          <p className={styles.sessionEmpty}>{t('account.manage_files_loading')}</p>
        ) : attachmentsError ? (
          <div className={styles.sessionEmpty} role="alert">
            <p>{t('account.err_attachments_load')}</p>
            <button type="button" className={styles.manageFilesBtn} onClick={() => refetchAttachments()}>
              {t('account.retry_load')}
            </button>
          </div>
        ) : attachments.length === 0 ? (
          <p className={styles.sessionEmpty}>{t('account.manage_files_empty')}</p>
        ) : (
          <div className={styles.attachModalList}>
            {attachments.map((item) => (
              <div key={item.id} className={styles.attachModalRow}>
                <div className={styles.attachModalInfo}>
                  <span className={styles.attachModalName} title={item.file_name}>
                    {item.file_name}
                  </span>
                  <span className={styles.attachModalMeta}>
                    {item.task_title ?? t('account.manage_files_unknown_task')} ·{' '}
                    {formatFileSize(item.file_size)} ·{' '}
                    {new Date(item.uploaded_at).toLocaleDateString(locale)}
                  </span>
                </div>
                <button
                  type="button"
                  className={`${styles.avatarRemoveBtn} ${
                    confirmDeleteId === item.id ? styles.avatarRemoveBtnConfirm : ''
                  }`}
                  onClick={() => handleDeleteAttachment(item.id)}
                  disabled={deletingFileId === item.id}
                >
                  {confirmDeleteId === item.id
                    ? t('account.cancel_confirm')
                    : t('account.delete_file')}
                </button>
              </div>
            ))}
          </div>
        )}
      </Modal>

      <Modal
        isOpen={pendingZipFile !== null}
        onClose={() => {
          setPendingZipFile(null);
          setDecryptPassword('');
        }}
        title={t('account.backup_decrypt_title')}
        maxWidth="420px"
      >
        <p className={styles.fieldHint} style={{ marginBottom: 14 }}>
          {t('account.backup_decrypt_desc')}
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (pendingZipFile && decryptPassword.trim()) {
              void runRestore(pendingZipFile, decryptPassword);
            }
          }}
        >
          <input
            type="password"
            className={styles.input}
            value={decryptPassword}
            onChange={(e) => setDecryptPassword(e.target.value)}
            placeholder={t('account.backup_password_placeholder')}
            autoFocus
            style={{ marginBottom: 14 }}
          />
          <button
            type="submit"
            className={styles.btnPrimary}
            disabled={isRestoringBackup || !decryptPassword.trim()}
          >
            {isRestoringBackup ? t('account.backup_restoring') : t('account.backup_decrypt_submit')}
          </button>
        </form>
      </Modal>
    </div>
  );
});
