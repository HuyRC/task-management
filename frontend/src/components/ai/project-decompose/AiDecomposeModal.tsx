import MaterialIcon from '../../common/MaterialIcon';
import { PriorityIcon } from '../../common/Icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { decomposeProjectAI, type AiDecomposedTask } from '../../../api/ai';
import { useCreateTasksBatch } from '../../../hooks/useTasks';
import { toast } from '../../../store/toastStore';
import type { Project } from '../../../types';
import styles from './AiDecomposeModal.module.css';

const PRIORITY_COLORS: Record<string, string> = {
  high: '#ef4444',
  medium: '#f59e0b',
  low: '#10b981',
};

interface Props {
  project: Project;
  onClose: () => void;
}

type Step = 'input' | 'preview';

export default function AiDecomposeModal({ project, onClose }: Props) {
  const { i18n } = useTranslation();
  const isEn = Boolean(i18n.language?.startsWith('en'));
  const createTasksBatch = useCreateTasksBatch();

  const priorityLabel: Record<string, string> = {
    high: isEn ? 'High' : 'Cao',
    medium: isEn ? 'Medium' : 'Trung bình',
    low: isEn ? 'Low' : 'Thấp',
  };

  const [step, setStep] = useState<Step>('input');
  const [description, setDescription] = useState(project.description ?? '');
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [tasks, setTasks] = useState<AiDecomposedTask[]>([]);
  const [error, setError] = useState<string | null>(null);

  // --- Step 1: AI Task Generation ---
  const handleGenerate = async () => {
    setError(null);
    setLoading(true);
    try {
      const result = await decomposeProjectAI({
        project_name: project.name,
        project_description: description.trim() || undefined,
        language: isEn ? 'en' : 'vi',
      });
      setTasks(result);
      setStep('preview');
    } catch (err) {
      const raw = err instanceof Error ? err.message : (isEn ? 'An error occurred' : 'Đã xảy ra lỗi');
      // Normalize error into a clean single-line user-friendly message
      if (raw.includes('429') || raw.toLowerCase().includes('quota') || raw.toLowerCase().includes('rate limit')) {
        setError(
          isEn
            ? 'AI service has reached its rate limit. Please try again later.'
            : 'Hệ thống AI đang tạm vượt giới hạn lượt gọi, vui lòng thử lại sau.'
        );
      } else if (raw.includes('503') || raw.toLowerCase().includes('demand') || raw.toLowerCase().includes('busy')) {
        setError(
          isEn
            ? 'AI service is currently busy. Please try again in a moment.'
            : 'Hệ thống AI đang bận xử lý, vui lòng thử lại sau giây lát.'
        );
      } else if (raw.includes('Failed to fetch') || raw.includes('NetworkError')) {
        setError(
          isEn
            ? 'Cannot connect to server. Please check your network.'
            : 'Không thể kết nối đến máy chủ, vui lòng kiểm tra mạng.'
        );
      } else {
        const firstLine = raw.split('\n')[0].replace(/https?:\/\/\S+/g, '').replace(/\[.*?\]/g, '').trim();
        setError(
          firstLine ||
            (isEn
              ? 'Could not analyze project right now. Please try again later.'
              : 'Không thể phân tích dự án lúc này, vui lòng thử lại sau.')
        );
      }
    } finally {
      setLoading(false);
    }
  };

  // --- Task Selection Handlers ---
  const toggleTask = (index: number) => {
    setTasks((prev) =>
      prev.map((t, i) => (i === index ? { ...t, selected: !t.selected } : t))
    );
  };

  const toggleAll = () => {
    const allSelected = tasks.every((t) => t.selected);
    setTasks((prev) => prev.map((t) => ({ ...t, selected: !allSelected })));
  };

  // --- Step 2: Batch Task Creation ---
  const handleCreate = async () => {
    const selected = tasks.filter((t) => t.selected);
    if (selected.length === 0) {
      toast.error(isEn ? 'Please select at least 1 task' : 'Hãy chọn ít nhất 1 công việc');
      return;
    }
    setCreating(true);
    try {
      const today = new Date().toISOString().split('T')[0];
      await createTasksBatch.mutateAsync(
        selected.map((task) => ({
          title: task.title,
          description: task.description || undefined,
          priority: task.priority,
          status: 'todo' as const,
          project_id: project.id,
          start_date: today,
        }))
      );
      toast.success(
        isEn
          ? `✅ Created ${selected.length} task(s) in "${project.name}"`
          : `✅ Đã tạo ${selected.length} công việc vào dự án "${project.name}"`
      );
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : (isEn ? 'Could not create tasks' : 'Không tạo được công việc'));
    } finally {
      setCreating(false);
    }
  };

  const selectedCount = tasks.filter((t) => t.selected).length;

  return (
    <div className={styles.overlay} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={styles.modal}>
        {/* --- Header --- */}
        <div className={styles.header}>
          <div className={styles.headerLeft}>
            <span className={styles.aiIcon}><MaterialIcon icon="AutoAwesome" size={22} /></span>
            <div>
              <h2 className={styles.title}>
                {isEn ? 'AI Project Decomposer' : 'Trợ lý phân tích dự án AI'}
              </h2>
              <p className={styles.subtitle}>
                {step === 'input'
                  ? (isEn
                      ? `Break down "${project.name}" into actionable tasks`
                      : `Phân tích dự án "${project.name}" thành các công việc cụ thể`)
                  : (isEn
                      ? 'Select tasks to add to your project'
                      : 'Chọn công việc muốn thêm vào dự án')}
              </p>
            </div>
          </div>
          <button className={styles.closeBtn} onClick={onClose} title={isEn ? 'Close' : 'Đóng'}><MaterialIcon icon="Close" size={18} /></button>
        </div>

        {/* --- Step Indicator --- */}
        <div className={styles.stepBar}>
          <div className={`${styles.stepItem} ${step === 'input' ? styles.stepActive : styles.stepDone}`}>
            <span className={styles.stepNum}>{step === 'preview' ? <MaterialIcon icon="Check" size={14} /> : '1'}</span>
            <span>{isEn ? 'Project description' : 'Mô tả dự án'}</span>
          </div>
          <div className={styles.stepLine} />
          <div className={`${styles.stepItem} ${step === 'preview' ? styles.stepActive : ''}`}>
            <span className={styles.stepNum}>2</span>
            <span>{isEn ? 'Review & confirm' : 'Xem & xác nhận'}</span>
          </div>
        </div>

        {/* --- Body --- */}
        <div className={styles.body}>
          {/* Step 1: Description Input */}
          {step === 'input' && (
            <div className={styles.inputStep}>
              <div className={styles.projectTag}>
                <span
                  className={styles.projectDot}
                  style={{ background: project.color ?? '#7c5ff5' }}
                />
                <span>{project.name}</span>
              </div>

              <label className={styles.label}>
                {isEn
                  ? 'Additional context for AI (optional)'
                  : 'Mô tả thêm để AI hiểu rõ hơn (tuỳ chọn)'}
              </label>
              <textarea
                className={styles.textarea}
                placeholder={
                  isEn
                    ? 'E.g.: E-commerce clothing store with online checkout, inventory management...'
                    : 'Ví dụ: Website thương mại điện tử bán quần áo, có thanh toán online, quản lý kho hàng...'
                }
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={5}
                maxLength={1000}
                autoFocus
              />
              <span className={styles.charCount}>{description.length}/1000</span>

              {error && (
                <div className={styles.errorBox} title={error}>
                  <span className={styles.errorIcon}><MaterialIcon icon="WarningAmber" size={18} /></span>
                  <span className={styles.errorText}>{error}</span>
                </div>
              )}

              <div className={styles.hint}>
                <MaterialIcon icon="LightbulbOutlined" size={18} />
                <span>
                  {isEn
                    ? 'AI will generate 5–15 tailored tasks for your project, including title, description, priority, and estimated days.'
                    : 'AI sẽ tạo 5–15 công việc phù hợp với dự án của bạn, bao gồm tên, mô tả, mức độ ưu tiên và thời gian ước tính.'}
                </span>
              </div>
            </div>
          )}

          {/* STEP 2: Preview */}
          {step === 'preview' && (
            <div className={styles.previewStep}>
              <div className={styles.previewHeader}>
                <span className={styles.previewCount}>
                  {isEn
                    ? `${tasks.length} suggested tasks`
                    : `${tasks.length} công việc được đề xuất`}
                </span>
                <button
                  type="button"
                  className={styles.toggleAllBtn}
                  onClick={toggleAll}
                >
                  {tasks.every((t) => t.selected)
                    ? (isEn ? 'Deselect all' : 'Bỏ chọn tất cả')
                    : (isEn ? 'Select all' : 'Chọn tất cả')}
                </button>
              </div>

              <div className={styles.taskList}>
                {tasks.map((task, index) => (
                  <div
                    key={index}
                    className={`${styles.taskCard} ${task.selected ? styles.taskCardSelected : ''}`}
                    onClick={() => toggleTask(index)}
                  >
                    <div className={styles.taskCheckbox}>
                      <div className={`${styles.checkbox} ${task.selected ? styles.checkboxChecked : ''}`}>
                        {task.selected && <MaterialIcon icon="Check" size={14} />}
                      </div>
                    </div>
                    <div className={styles.taskContent}>
                      <div className={styles.taskTop}>
                        <span className={styles.taskTitle}>{task.title}</span>
                        <span
                          className={styles.priorityBadge}
                          style={{ color: PRIORITY_COLORS[task.priority], borderColor: PRIORITY_COLORS[task.priority] + '44', background: PRIORITY_COLORS[task.priority] + '14' }}
                        >
                          <PriorityIcon priority={task.priority} /> {priorityLabel[task.priority]}
                        </span>
                      </div>
                      {task.description && (
                        <p className={styles.taskDesc}>{task.description}</p>
                      )}
                      <span className={styles.taskMeta}>
                        <MaterialIcon icon="TimerOutlined" size={13} /> {isEn ? `~${task.estimated_days} day(s)` : `~${task.estimated_days} ngày`}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* --- Footer Controls --- */}
        <div className={styles.footer}>
          {step === 'input' ? (
            <>
              <button className={styles.cancelBtn} onClick={onClose}>
                {isEn ? 'Cancel' : 'Huỷ'}
              </button>
              <button
                className={styles.generateBtn}
                onClick={handleGenerate}
                disabled={loading}
              >
                {loading ? (
                  <><span className={styles.spinner} /> {isEn ? 'Analyzing...' : 'Đang phân tích...'}</>
                ) : (
                  <><MaterialIcon icon="AutoAwesome" size={16} /> {isEn ? 'Analyze with AI' : 'Phân tích với AI'}</>
                )}
              </button>
            </>
          ) : (
            <>
              <button
                className={styles.cancelBtn}
                onClick={() => setStep('input')}
                disabled={creating}
              >
                <MaterialIcon icon="ArrowBack" size={16} /> {isEn ? 'Back' : 'Quay lại'}
              </button>
              <button
                className={styles.createBtn}
                onClick={handleCreate}
                disabled={creating || selectedCount === 0}
              >
                {creating ? (
                  <><span className={styles.spinner} /> {isEn ? 'Creating...' : 'Đang tạo...'}</>
                ) : (
                  <><MaterialIcon icon="Check" size={16} /> {isEn ? `Create ${selectedCount} task(s)` : `Tạo ${selectedCount} công việc`}</>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
