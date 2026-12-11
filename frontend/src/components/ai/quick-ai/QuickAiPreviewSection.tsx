import { useState, useEffect, memo } from 'react';
import { useTranslation } from 'react-i18next';
import type { ParsedQuickProject, ParsedQuickTask } from '../../../api/ai';
import type { Project, Tag } from '../../../types';
import { formatRecurrenceSummary } from '../../../utils/recurrenceLabel';
import TimePicker from '../../common/pickers/TimePicker';
import DatePicker from '../../common/pickers/DatePicker';
import {
  CalendarIcon,
  CheckIcon,
  ChevronDownIcon,
  ClockIcon,
  CloseIcon,
  FolderIcon,
  PlusIcon,
  PriorityHighIcon,
  PriorityLowIcon,
  PriorityMediumIcon,
  TagIcon,
  TargetIcon,
  TrashIcon,
} from './QuickAiIcons';
import { QuickAiPortalPopover, EditablePreviewTitle } from './QuickAiPortalPopover';
import { QuickAiDetailModal } from './QuickAiDetailModal';
import { QuickAiProjectPreview } from './QuickAiProjectPreview';
import { formatDateDisplay, getLocalDateString } from './quickAiUtils';
import styles from './QuickAiTaskBar.module.css';

export type PopoverField = 'priority' | 'time' | 'project' | 'tags';

export interface ActivePopoverState {
  index: number;
  field: PopoverField;
  rect: DOMRect;
}

interface QuickAiPreviewSectionProps {
  isEn: boolean;
  isMobile: boolean;
  isSaving: boolean;
  projects: Project[];
  activeProjects: Project[];
  tags: Tag[];
  previewTasks: ParsedQuickTask[];
  previewProjects: ParsedQuickProject[];
  activePopover: ActivePopoverState | null;
  setActivePopover: (val: ActivePopoverState | null) => void;
  editingTitleIndex: number | null;
  setEditingTitleIndex: (val: number | null) => void;
  editingProjectIndex: number | null;
  setEditingProjectIndex: (val: number | null) => void;
  updateTask: (index: number, updates: Partial<ParsedQuickTask>) => void;
  removeTask: (index: number) => void;
  updateProjectDraft: (index: number, updates: Partial<ParsedQuickProject>) => void;
  removeProjectDraft: (index: number) => void;
  onCancel: () => void;
  onConfirmSaveAll: () => void;
}

export default memo(function QuickAiPreviewSection({
  isEn,
  isMobile,
  isSaving,
  projects,
  activeProjects,
  tags,
  previewTasks,
  previewProjects,
  activePopover,
  setActivePopover,
  editingTitleIndex,
  setEditingTitleIndex,
  editingProjectIndex,
  setEditingProjectIndex,
  updateTask,
  removeTask,
  updateProjectDraft,
  removeProjectDraft,
  onCancel,
  onConfirmSaveAll,
}: QuickAiPreviewSectionProps) {
  const { t } = useTranslation();
  const [titleDraft, setTitleDraft] = useState('');
  const [detailEditingIndex, setDetailEditingIndex] = useState<number | null>(null);

  useEffect(() => {
    if (detailEditingIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const hasOpenPicker = document.querySelector('[data-picker-dropdown="true"]');
        if (!hasOpenPicker) {
          e.stopPropagation();
          setDetailEditingIndex(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [detailEditingIndex]);

  const togglePopover = (index: number, field: PopoverField, e: React.MouseEvent<HTMLElement>) => {
    e.stopPropagation();
    if (activePopover?.index === index && activePopover?.field === field) {
      setActivePopover(null);
      return;
    }
    setActivePopover({ index, field, rect: e.currentTarget.getBoundingClientRect() });
  };

  const setQuickDate = (index: number, daysFromNow: number) => {
    const d = new Date();
    d.setDate(d.getDate() + daysFromNow);
    const dateStr = getLocalDateString(d);
    updateTask(index, {
      due_date: dateStr,
      start_date: dateStr,
      start_time: previewTasks[index]?.start_time || null,
    });
  };

  const toggleTag = (taskIndex: number, tagId: string) => {
    const current = previewTasks[taskIndex]?.tag_ids || [];
    const updated = current.includes(tagId)
      ? current.filter((id) => id !== tagId)
      : [...current, tagId];
    updateTask(taskIndex, { tag_ids: updated });
  };

  const renderBadgeRow = (task: ParsedQuickTask, index: number) => {
    const matchedProject = projects.find((p) => p.id === task.project_id);
    const isPopoverOpen = (field: PopoverField) =>
      activePopover?.index === index && activePopover?.field === field;

    return (
      <div className={styles.previewBadges}>
        {/* 0. Recurrence Badge */}
        {task.recurrence && (
          <div className={styles.badgeContainer}>
            <span
              className={styles.interactiveBadge}
              style={{
                background: 'rgba(124, 95, 245, 0.12)',
                borderColor: 'rgba(124, 95, 245, 0.35)',
                color: 'var(--color-accent)',
                fontWeight: 600,
              }}
              onClick={() => setDetailEditingIndex(index)}
              title={isEn ? 'Click to edit recurring schedule' : 'Nhấn để chỉnh lịch lặp'}
            >
              <span>🔁</span>
              <span>
                {formatRecurrenceSummary(
                  {
                    recurrence_type: task.recurrence.recurrence_type,
                    interval_value: task.recurrence.interval_value,
                    days_of_week: task.recurrence.days_of_week,
                    day_of_month: task.recurrence.day_of_month,
                    month_of_year: task.recurrence.month_of_year,
                    start_time: task.start_time,
                    start_date: task.start_date,
                    end_date: task.recurrence.end_date,
                    max_occurrences: task.recurrence.max_occurrences,
                  },
                  isEn
                )}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  updateTask(index, { recurrence: null });
                }}
                title={isEn ? 'Remove repeat' : 'Bỏ lặp'}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: '0 2px',
                  marginLeft: '2px',
                  cursor: 'pointer',
                  color: 'inherit',
                  fontSize: '11px',
                  lineHeight: 1,
                }}
              >
                ✕
              </button>
            </span>
          </div>
        )}

        {/* 1. Time / Due Date Badge */}
        <div className={styles.badgeContainer}>
          {task.due_date || task.start_time ? (
            <button
              type="button"
              className={`${styles.interactiveBadge} ${styles.badgeTime}`}
              onClick={(e) => togglePopover(index, 'time', e)}
              title={t('quick_ai.date_popover.change_time_title')}
            >
              <CalendarIcon size={12} />
              <span>{formatDateDisplay(task.due_date, task.start_time, task.start_date, isEn)}</span>
              <span className={styles.badgeChevron}><ChevronDownIcon /></span>
            </button>
          ) : (
            <button
              type="button"
              className={`${styles.interactiveBadge} ${styles.badgeEmpty}`}
              onClick={(e) => togglePopover(index, 'time', e)}
              title={t('quick_ai.date_popover.add_time_title')}
            >
              <ClockIcon size={12} />
              <span>{t('quick_ai.date_popover.add_time_btn')}</span>
            </button>
          )}

          {isPopoverOpen('time') && activePopover && (
            <QuickAiPortalPopover
              triggerRect={activePopover.rect}
              onClose={() => setActivePopover(null)}
              className={`${styles.popover} ${styles.timePopover}`}
            >
              <div className={styles.formLabel}>{t('quick_ai.date_popover.title_quick_date')}</div>
              <div className={styles.quickDateRow}>
                <button type="button" className={styles.quickDateBtn} onClick={() => setQuickDate(index, 0)}>{t('quick_ai.date_popover.today')}</button>
                <button type="button" className={styles.quickDateBtn} onClick={() => setQuickDate(index, 1)}>{t('quick_ai.date_popover.tomorrow')}</button>
                <button type="button" className={styles.quickDateBtn} onClick={() => setQuickDate(index, 7)}>{t('quick_ai.date_popover.next_week')}</button>
              </div>

              <div className={styles.quickTimeGroup}>
                <div className={styles.formLabel}>{t('quick_ai.date_popover.title_quick_time')}</div>
                <div className={styles.quickTimeRow}>
                  {[
                    { time: '09:00', label: t('quick_ai.date_popover.morning') },
                    { time: '14:00', label: t('quick_ai.date_popover.afternoon') },
                    { time: '19:00', label: t('quick_ai.date_popover.evening') },
                    { time: '21:30', label: t('quick_ai.date_popover.night') },
                  ].map((slot) => (
                    <button
                      key={slot.time}
                      type="button"
                      className={styles.quickTimeBtn}
                      onClick={() =>
                        updateTask(index, {
                          due_date: task.due_date || getLocalDateString(),
                          start_time: slot.time,
                        })
                      }
                    >
                      <ClockIcon size={11} /> {slot.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.popoverDivider} />

              <div className={styles.formRow}>
                <label className={styles.formLabel}>{t('quick_ai.date_popover.exact_date')}</label>
                <DatePicker
                  value={task.due_date || ''}
                  onChange={(val) =>
                    updateTask(index, {
                      due_date: val || null,
                      ...(val && (task.recurrence || (task.start_date && task.start_date > val))
                        ? { start_date: val }
                        : {}),
                    })
                  }
                  placeholder="YYYY-MM-DD"
                />
              </div>

              <div className={styles.formRow}>
                <label className={styles.formLabel}>{t('quick_ai.date_popover.exact_time')}</label>
                <TimePicker
                  value={task.start_time || ''}
                  onChange={(val) => updateTask(index, { start_time: val || null })}
                  placeholder="--:--"
                />
              </div>
            </QuickAiPortalPopover>
          )}
        </div>

        {/* 2. Priority Badge */}
        <div className={styles.badgeContainer}>
          <button
            type="button"
            className={`${styles.interactiveBadge} ${
              task.priority === 'high'
                ? styles.badgeHigh
                : task.priority === 'low'
                  ? styles.badgeLow
                  : styles.badgeMedium
            }`}
            onClick={(e) => togglePopover(index, 'priority', e)}
            title={t('quick_ai.priority_popover.change_priority_title')}
          >
            {task.priority === 'high' && <PriorityHighIcon size={12} />}
            {task.priority === 'medium' && <PriorityMediumIcon size={12} />}
            {task.priority === 'low' && <PriorityLowIcon size={12} />}
            <span>{t(`quick_ai.priority_popover.${task.priority}`)}</span>
            <span className={styles.badgeChevron}><ChevronDownIcon /></span>
          </button>

          {isPopoverOpen('priority') && activePopover && (
            <QuickAiPortalPopover
              triggerRect={activePopover.rect}
              onClose={() => setActivePopover(null)}
              className={styles.popover}
            >
              {(['high', 'medium', 'low'] as const).map((level) => (
                <button
                  key={level}
                  type="button"
                  className={`${styles.popoverItem} ${task.priority === level ? styles.popoverItemActive : ''}`}
                  onClick={() => {
                    updateTask(index, { priority: level });
                    setActivePopover(null);
                  }}
                >
                  {level === 'high' && <PriorityHighIcon size={13} />}
                  {level === 'medium' && <PriorityMediumIcon size={13} />}
                  {level === 'low' && <PriorityLowIcon size={13} />}
                  <span>{t(`quick_ai.priority_popover.${level}`)}</span>
                </button>
              ))}
            </QuickAiPortalPopover>
          )}
        </div>

        {/* 3. Project Badge */}
        <div className={styles.badgeContainer}>
          {matchedProject ? (
            <button
              type="button"
              className={`${styles.interactiveBadge} ${styles.badgeProject}`}
              onClick={(e) => togglePopover(index, 'project', e)}
              title={t('quick_ai.project_popover.change_project_title')}
            >
              <FolderIcon size={12} />
              <span>{matchedProject.name}</span>
              <span className={styles.badgeChevron}><ChevronDownIcon /></span>
            </button>
          ) : (
            <button
              type="button"
              className={`${styles.interactiveBadge} ${styles.badgeEmpty}`}
              onClick={(e) => togglePopover(index, 'project', e)}
              title={t('quick_ai.project_popover.assign_project_title')}
            >
              <PlusIcon size={11} />
              <span>{t('quick_ai.project_popover.add_project_btn')}</span>
            </button>
          )}

          {isPopoverOpen('project') && activePopover && (
            <QuickAiPortalPopover
              triggerRect={activePopover.rect}
              onClose={() => setActivePopover(null)}
              className={styles.popover}
            >
              <button
                type="button"
                className={`${styles.popoverItem} ${!task.project_id ? styles.popoverItemActive : ''}`}
                onClick={() => {
                  updateTask(index, { project_id: null });
                  setActivePopover(null);
                }}
              >
                <span>{t('quick_ai.project_popover.no_project')}</span>
              </button>
              <div className={styles.popoverDivider} />
              {activeProjects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`${styles.popoverItem} ${task.project_id === p.id ? styles.popoverItemActive : ''}`}
                  onClick={() => {
                    updateTask(index, { project_id: p.id });
                    setActivePopover(null);
                  }}
                >
                  <FolderIcon size={13} />
                  <span>{p.name}</span>
                </button>
              ))}
            </QuickAiPortalPopover>
          )}
        </div>

        {/* 4. Tag Badge */}
        <div className={styles.badgeContainer}>
          {task.tag_ids && task.tag_ids.length > 0 ? (
            <button
              type="button"
              className={`${styles.interactiveBadge} ${styles.badgeTag}`}
              onClick={(e) => togglePopover(index, 'tags', e)}
              title={t('quick_ai.tag_popover.change_tags_title')}
            >
              <TagIcon size={12} />
              <span>{t('quick_ai.tag_popover.tags_count', { count: task.tag_ids.length })}</span>
              <span className={styles.badgeChevron}><ChevronDownIcon /></span>
            </button>
          ) : (
            <button
              type="button"
              className={`${styles.interactiveBadge} ${styles.badgeEmpty}`}
              onClick={(e) => togglePopover(index, 'tags', e)}
              title={t('quick_ai.tag_popover.add_tags_title')}
            >
              <PlusIcon size={11} />
              <span>{t('quick_ai.tag_popover.add_tag_btn')}</span>
            </button>
          )}

          {isPopoverOpen('tags') && activePopover && (
            <QuickAiPortalPopover
              triggerRect={activePopover.rect}
              onClose={() => setActivePopover(null)}
              className={styles.popover}
            >
              {tags.length === 0 ? (
                <div style={{ padding: '6px 8px', fontSize: '12px', color: '#94a3b8' }}>
                  {t('quick_ai.tag_popover.empty_tags')}
                </div>
              ) : (
                tags.map((tag) => {
                  const isSelected = task.tag_ids?.includes(tag.id);
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      className={`${styles.popoverItem} ${isSelected ? styles.popoverItemActive : ''}`}
                      onClick={() => toggleTag(index, tag.id)}
                    >
                      <input
                        type="checkbox"
                        checked={!!isSelected}
                        readOnly
                        style={{ cursor: 'pointer', accentColor: '#8b5cf6' }}
                      />
                      <span style={{ color: tag.color || 'inherit' }}>●</span>
                      <span>{tag.name}</span>
                    </button>
                  );
                })
              )}
            </QuickAiPortalPopover>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <QuickAiProjectPreview
        isEn={isEn}
        isSaving={isSaving}
        previewProjects={previewProjects}
        hasPreviewTasks={previewTasks.length > 0}
        editingProjectIndex={editingProjectIndex}
        setEditingProjectIndex={setEditingProjectIndex}
        updateProjectDraft={updateProjectDraft}
        removeProjectDraft={removeProjectDraft}
        onCancel={onCancel}
        onConfirmSaveAll={onConfirmSaveAll}
      />

      {/* Single-Task Preview Layout */}
      {previewTasks.length === 1 && (
        <div className={styles.previewCard}>
          <div className={styles.previewHeader}>
            <div className={styles.previewTitleGroup}>
              <div className={styles.targetIcon}>
                <TargetIcon size={15} />
              </div>
              <EditablePreviewTitle
                title={previewTasks[0].title}
                isEditing={editingTitleIndex === 0}
                draft={titleDraft}
                setDraft={setTitleDraft}
                onStartEdit={() => setEditingTitleIndex(0)}
                onCommit={(trimmed) => updateTask(0, { title: trimmed })}
                onStopEdit={() => setEditingTitleIndex(null)}
                editButtonTitle={t('quick_ai.btn_edit_title')}
              />
            </div>

            <div className={styles.previewActions}>
              <button type="button" className={styles.cancelBtn} onClick={() => setDetailEditingIndex(0)} disabled={isSaving}>
                {t('quick_ai.btn_details')}
              </button>
              <button type="button" className={styles.cancelBtn} onClick={onCancel} disabled={isSaving}>
                <CloseIcon size={13} />
                {t('quick_ai.btn_cancel')}
              </button>
              <button type="button" className={styles.confirmBtn} onClick={onConfirmSaveAll} disabled={isSaving}>
                <CheckIcon size={14} />
                {isSaving ? t('quick_ai.btn_saving') : t(isMobile ? 'common.create_task' : 'quick_ai.btn_save_task')}
              </button>
            </div>
          </div>

          {renderBadgeRow(previewTasks[0], 0)}
        </div>
      )}

      {/* Multi-Task Preview Layout */}
      {previewTasks.length > 1 && (
        <div className={styles.previewCard}>
          <div className={styles.previewHeader}>
            <div className={styles.previewTitleGroup}>
              {!isMobile && (
                <div className={styles.targetIcon}>
                  <TargetIcon size={15} />
                </div>
              )}
              <h4 className={styles.previewTitle}>
                {t('quick_ai.identified_tasks', { count: previewTasks.length })}
              </h4>
              {!isMobile && (
                <span className={styles.countBadge}>{t('quick_ai.task_count_badge', { count: previewTasks.length })}</span>
              )}
            </div>

            <div className={styles.previewActions}>
              <button type="button" className={styles.cancelBtn} onClick={onCancel} disabled={isSaving}>
                <CloseIcon size={13} />
                {t('quick_ai.btn_cancel')}
              </button>
              <button type="button" className={styles.confirmBtn} onClick={onConfirmSaveAll} disabled={isSaving}>
                <CheckIcon size={14} />
                {isSaving ? t('quick_ai.btn_saving') : t('quick_ai.btn_save_all', { count: previewTasks.length })}
              </button>
            </div>
          </div>

          <div className={styles.cardsList}>
            {previewTasks.map((task, index) => {
              const isCardActive = activePopover?.index === index;
              return (
                <div
                  key={index}
                  className={`${styles.taskItemCard} ${isCardActive ? styles.taskItemCardActive : ''}`}
                >
                  <div className={styles.taskItemTop}>
                    <div className={styles.previewTitleGroup}>
                      <span className={styles.taskIndexBadge}>#{index + 1}</span>
                      <EditablePreviewTitle
                        title={task.title}
                        isEditing={editingTitleIndex === index}
                        draft={titleDraft}
                        setDraft={setTitleDraft}
                        onStartEdit={() => setEditingTitleIndex(index)}
                        onCommit={(trimmed) => updateTask(index, { title: trimmed })}
                        onStopEdit={() => setEditingTitleIndex(null)}
                        editButtonTitle={t('quick_ai.btn_edit_title')}
                      />
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <button
                        type="button"
                        className={styles.cancelBtn}
                        style={{ padding: '3px 8px', fontSize: '11.5px' }}
                        onClick={() => setDetailEditingIndex(index)}
                      >
                        {t('quick_ai.btn_details')}
                      </button>
                      <button
                        type="button"
                        className={styles.deleteItemBtn}
                        onClick={() => removeTask(index)}
                        title={t('quick_ai.btn_delete_task')}
                      >
                        <TrashIcon size={13} />
                      </button>
                    </div>
                  </div>

                  {renderBadgeRow(task, index)}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {detailEditingIndex !== null && previewTasks[detailEditingIndex] && (
        <QuickAiDetailModal
          taskDraft={previewTasks[detailEditingIndex]}
          onClose={() => setDetailEditingIndex(null)}
          onSaveDraft={(updatedDraft) => {
            updateTask(detailEditingIndex, updatedDraft);
            setDetailEditingIndex(null);
          }}
        />
      )}
    </>
  );
});
