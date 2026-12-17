import MaterialIcon from '../common/MaterialIcon';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useRecurringTasks } from '../../hooks/useRecurringTasks';
import { useProjects } from '../../hooks/useProjects';
import { RepeatIcon } from '../common/Icons';
import {
  RecurringEditForm,
  RecurringRuleCard,
} from './RecurringRulesManager';
import { useRecurringRuleActions } from '../../hooks/useRecurringRuleActions';
import styles from './RecurringTasksModal.module.css';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onCreateNew: () => void;
}

export default function RecurringTasksModal({ isOpen, onClose, onCreateNew }: Props) {
  const { i18n } = useTranslation();
  const isEn = i18n.language.startsWith('en');

  const { data: rules = [], isLoading } = useRecurringTasks();
  const { data: projects = [] } = useProjects();
  const actions = useRecurringRuleActions(isEn);
  const { setEditingRule, setConfirmDeleteId } = actions;

  useEffect(() => {
    if (!isOpen) {
      setEditingRule(null);
      setConfirmDeleteId(null);
    }
  }, [isOpen, setEditingRule, setConfirmDeleteId]);

  if (!isOpen) return null;

  return createPortal(
    <div
      className={styles.backdrop}
      onClick={(e) => {
        const target = e.target as HTMLElement | null;
        if (target?.closest('[data-picker-dropdown="true"]')) return;
        if (e.target === e.currentTarget && !actions.editingRule) onClose();
      }}
    >
      <div className={styles.modal} role="dialog" aria-modal="true">
        <div className={styles.header}>
          <div className={styles.headerLeft}>
            <div className={styles.iconBadge} style={{ color: 'var(--color-accent)' }}>
              <RepeatIcon size={20} />
            </div>
            <div>
              <h2 className={styles.title}>
                {actions.editingRule
                  ? (isEn ? 'Edit Recurring Schedule' : 'Chỉnh sửa lịch định kỳ')
                  : (isEn ? 'Recurring Schedules' : 'Lịch công việc định kỳ')}
              </h2>
              <p className={styles.subtitle}>
                {actions.editingRule
                  ? (isEn
                      ? `Editing "${actions.editingRule.title}"`
                      : `Cập nhật thông tin và chu kỳ lặp cho "${actions.editingRule.title}"`)
                  : (isEn
                      ? 'Automatically generates tasks on your chosen schedule'
                      : 'Tự động sinh công việc mới theo chu kỳ bạn đã thiết lập')}
              </p>
            </div>
          </div>

          <div className={styles.headerRight}>
            {!actions.editingRule && (
              <button
                type="button"
                className={styles.createBtn}
                onClick={() => {
                  onClose();
                  onCreateNew();
                }}
              >
                <MaterialIcon icon="Add" size={16} /> {isEn ? 'New schedule' : 'Tạo lịch mới'}
              </button>
            )}
            <button
              type="button"
              className={styles.closeBtn}
              onClick={() => (actions.editingRule ? actions.setEditingRule(null) : onClose())}
              aria-label="Close"
            >
              <MaterialIcon icon="Close" size={16} />
            </button>
          </div>
        </div>

        <div className={styles.body}>
          {actions.editingRule ? (
            <RecurringEditForm
              isEn={isEn}
              projects={projects}
              styles={styles}
              actions={actions}
              cancelLabel={isEn ? 'Back' : '← Quay lại'}
            />
          ) : isLoading ? (
            <div className={styles.emptyState}>
              <div className="spinner" style={{ width: 28, height: 28 }} />
            </div>
          ) : rules.length === 0 ? (
            <div className={styles.emptyState}>
              <div className={styles.iconBadge} style={{ width: 52, height: 52, color: 'var(--color-accent)' }}>
                <RepeatIcon size={26} />
              </div>
              <h3>{isEn ? 'No recurring schedules yet' : 'Chưa có lịch định kỳ nào'}</h3>
              <p>
                {isEn
                  ? 'Create a task and choose Repeat to automate your daily, weekly, or monthly routines.'
                  : 'Khi tạo task mới, hãy chọn "Lặp lại định kỳ" để hệ thống tự động tạo việc cho bạn.'}
              </p>
              <button
                type="button"
                className={styles.createBtn}
                onClick={() => {
                  onClose();
                  onCreateNew();
                }}
              >
                <MaterialIcon icon="Add" size={16} /> {isEn ? 'Create your first schedule' : 'Tạo lịch định kỳ đầu tiên'}
              </button>
            </div>
          ) : (
            <div className={styles.list}>
              {rules.map((rule) => (
                <RecurringRuleCard
                  key={rule.id}
                  rule={rule}
                  isEn={isEn}
                  variant="modal"
                  styles={styles}
                  actions={actions}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
