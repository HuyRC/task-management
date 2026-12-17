import MaterialIcon from '../common/MaterialIcon';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ProjectStatus } from '../../types';
import DatePicker from '../common/pickers/DatePicker';
import {
  DEFAULT_PROJECT_COLOR,
  PROJECT_COLORS,
  type ProjectFormState,
} from './projectUtils';
import styles from '../../pages/ProjectsPage.module.css';

export type { ProjectFormState };

export default function ProjectFormModal({
  initial,
  onSubmit,
  onCancel,
  isPending,
  title,
}: {
  initial?: Partial<ProjectFormState>;
  onSubmit: (data: ProjectFormState) => void;
  onCancel: () => void;
  isPending?: boolean;
  title: string;
}) {
  const { t } = useTranslation();
  const dueDateId = useId();
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [color, setColor] = useState(initial?.color ?? DEFAULT_PROJECT_COLOR);
  const [status, setStatus] = useState<ProjectStatus>(initial?.status ?? 'active');
  const [dueDate, setDueDate] = useState(
    initial?.due_date ? initial.due_date.split('T')[0] : ''
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSubmit({
      name: name.trim(),
      description: description.trim(),
      color,
      status,
      due_date: dueDate ? `${dueDate}T23:59:59.000Z` : '',
    });
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className={styles.formGroup}>
        <label className={styles.formLabel}>{t('project.name_label', 'Tên dự án *')}</label>
        <input
          className="form-input"
          placeholder={t('project.name_placeholder', 'VD: Website Redesign, Mobile App...')}
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
          maxLength={100}
        />
      </div>

      <div className={styles.formGroup}>
        <label className={styles.formLabel}>{t('project.desc_label', 'Mô tả (tuỳ chọn)')}</label>
        <textarea
          className="form-textarea"
          placeholder={t('project.desc_placeholder', 'Mô tả mục tiêu của dự án...')}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          maxLength={500}
          style={{ resize: 'vertical' }}
        />
      </div>

      <div className={styles.formGroup}>
        <label className={styles.formLabel}>{t('project.status_label', 'Trạng thái')}</label>
        <div className={styles.statusSelector}>
          <button
            type="button"
            className={`${styles.statusOption} ${status === 'active' ? styles.statusOptionActive : ''}`}
            onClick={() => setStatus('active')}
          >
            <MaterialIcon icon="Timelapse" size={14} /> {t('project.status_active', 'Đang thực hiện')}
          </button>
          <button
            type="button"
            className={`${styles.statusOption} ${status === 'on_hold' ? styles.statusOptionActive : ''}`}
            onClick={() => setStatus('on_hold')}
          >
            <MaterialIcon icon="Pause" size={14} /> {t('project.status_on_hold', 'Tạm dừng')}
          </button>
          <button
            type="button"
            className={`${styles.statusOption} ${status === 'completed' ? styles.statusOptionActive : ''}`}
            onClick={() => setStatus('completed')}
          >
            <MaterialIcon icon="CheckCircle" size={14} /> {t('project.status_completed', 'Đã hoàn thành')}
          </button>
        </div>
      </div>

      <div className={styles.formGroup}>
        <label htmlFor={dueDateId} className={styles.formLabel}>
          {t('project.due_date_label', 'Hạn chót dự án (tuỳ chọn)')}
        </label>
        <DatePicker
          id={dueDateId}
          value={dueDate}
          onChange={setDueDate}
          placeholder={t('project.due_date_placeholder', 'Chọn hạn chót...')}
        />
      </div>

      <div className={styles.formGroup}>
        <label className={styles.formLabel}>{t('project.color_label', 'Màu đại diện')}</label>
        <div className={styles.colorPalette}>
          {PROJECT_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className={`${styles.colorSwatch} ${color === c ? styles.colorSwatchActive : ''}`}
              style={{ background: c }}
              onClick={() => setColor(c)}
              title={c}
            />
          ))}
        </div>
      </div>

      <div className={styles.modalActions}>
        <button type="button" className="btn btn-secondary" onClick={onCancel}>
          {t('project.cancel', 'Huỷ')}
        </button>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={!name.trim() || isPending}
        >
          {isPending ? <><div className="spinner" /> {t('project.saving_btn', 'Đang lưu...')}</> : title}
        </button>
      </div>
    </form>
  );
}
