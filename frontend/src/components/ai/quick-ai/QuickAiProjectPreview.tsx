import MaterialIcon from '../../common/MaterialIcon';
import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ParsedQuickProject } from '../../../api/ai';
import DatePicker from '../../common/pickers/DatePicker';
import {
  CheckIcon,
  FolderIcon,
  SpinnerIcon,
  TrashIcon,
} from './QuickAiIcons';
import { EditablePreviewTitle } from './QuickAiPortalPopover';
import styles from './QuickAiTaskBar.module.css';

const PROJECT_COLORS = ['#7c5ff5', '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#ec4899'];

interface QuickAiProjectPreviewProps {
  isEn: boolean;
  isSaving: boolean;
  previewProjects: ParsedQuickProject[];
  hasPreviewTasks: boolean;
  editingProjectIndex: number | null;
  setEditingProjectIndex: (val: number | null) => void;
  updateProjectDraft: (index: number, updates: Partial<ParsedQuickProject>) => void;
  removeProjectDraft: (index: number) => void;
  onCancel: () => void;
  onConfirmSaveAll: () => void;
}

export const QuickAiProjectPreview = memo(function QuickAiProjectPreview({
  isEn,
  isSaving,
  previewProjects,
  hasPreviewTasks,
  editingProjectIndex,
  setEditingProjectIndex,
  updateProjectDraft,
  removeProjectDraft,
  onCancel,
  onConfirmSaveAll,
}: QuickAiProjectPreviewProps) {
  const { t } = useTranslation();
  const [projectNameDraft, setProjectNameDraft] = useState('');

  if (previewProjects.length === 0) return null;

  return (
    <div className={styles.previewCard} style={{ marginBottom: hasPreviewTasks ? '10px' : undefined }}>
      <div className={styles.multiHeader}>
        <div className={styles.previewTitleGroup}>
          <div className={styles.targetIcon}>
            <FolderIcon size={15} />
          </div>
          <span className={styles.multiCountText}>
            {isEn
              ? `AI identified ${previewProjects.length} new project(s)`
              : `AI đã nhận diện ${previewProjects.length} dự án mới`}
          </span>
        </div>

        {!hasPreviewTasks && (
          <div className={styles.previewActions}>
            <button type="button" className={styles.cancelBtn} onClick={onCancel} disabled={isSaving}>
              {t('common.cancel')}
            </button>
            <button
              type="button"
              className={styles.confirmBtn}
              onClick={onConfirmSaveAll}
              disabled={isSaving}
            >
              {isSaving ? <SpinnerIcon size={13} /> : <CheckIcon size={13} />}
              {isSaving
                ? t('common.saving')
                : isEn
                  ? `Create project${previewProjects.length > 1 ? 's' : ''}`
                  : 'Tạo dự án'}
            </button>
          </div>
        )}
      </div>

      <div className={styles.cardsList}>
        {previewProjects.map((proj, pIdx) => (
          <div key={pIdx} className={styles.taskItemCard}>
            <div className={styles.taskItemTop}>
              <div className={styles.previewTitleGroup}>
                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: '50%',
                    background: proj.color || '#7c5ff5',
                    flexShrink: 0,
                  }}
                />
                <EditablePreviewTitle
                  title={proj.name}
                  isEditing={editingProjectIndex === pIdx}
                  draft={projectNameDraft}
                  setDraft={setProjectNameDraft}
                  onStartEdit={() => setEditingProjectIndex(pIdx)}
                  onCommit={(trimmed) => updateProjectDraft(pIdx, { name: trimmed })}
                  onStopEdit={() => setEditingProjectIndex(null)}
                  editButtonTitle={isEn ? 'Edit project name' : 'Sửa tên dự án'}
                />
              </div>

              <button
                type="button"
                className={styles.deleteItemBtn}
                onClick={() => removeProjectDraft(pIdx)}
                title={isEn ? 'Remove project' : 'Xóa dự án'}
              >
                <TrashIcon size={13} />
              </button>
            </div>

            <div className={styles.previewBadges} style={{ alignItems: 'center' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                {PROJECT_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => updateProjectDraft(pIdx, { color: c })}
                    style={{
                      width: 16,
                      height: 16,
                      borderRadius: '50%',
                      background: c,
                      border:
                        (proj.color || '#7c5ff5') === c
                          ? '2px solid var(--color-text)'
                          : '1px solid transparent',
                      cursor: 'pointer',
                      padding: 0,
                    }}
                    title={c}
                  />
                ))}
              </div>

              <div style={{ width: 148 }}>
                <DatePicker
                  value={proj.due_date || ''}
                  onChange={(val) => updateProjectDraft(pIdx, { due_date: val || null })}
                  placeholder={isEn ? 'Due date' : 'Hạn chót'}
                />
              </div>

              {Array.isArray(proj.tasks) && proj.tasks.length > 0 && (
                <span
                  className={styles.interactiveBadge}
                  style={{
                    background: 'rgba(124, 95, 245, 0.1)',
                    borderColor: 'rgba(124, 95, 245, 0.3)',
                    color: 'var(--color-accent)',
                    cursor: 'default',
                  }}
                >
                  {isEn
                    ? `+ ${proj.tasks.length} subtask(s)`
                    : `+ ${proj.tasks.length} công việc con`}
                </span>
              )}
            </div>

            {Array.isArray(proj.tasks) && proj.tasks.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                {proj.tasks.map((ct, ctIdx) => (
                  <span
                    key={ctIdx}
                    style={{
                      fontSize: 11.5,
                      padding: '2px 8px',
                      borderRadius: 6,
                      background: 'var(--color-surface-2)',
                      border: '1px solid var(--color-border)',
                      color: 'var(--color-text-muted)',
                    }}
                  >
                    {ct.recurrence ? <MaterialIcon icon="Repeat" size={14} /> : '• '}
                    {ct.title}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
});
