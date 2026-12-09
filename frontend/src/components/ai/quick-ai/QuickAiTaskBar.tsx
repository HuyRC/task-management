import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { parseQuickTaskAI, type ParsedQuickTask, type ParsedQuickProject } from '../../../api/ai';
import { toast } from '../../../store/toastStore';
import type { Project, Tag } from '../../../types';
import {
  CloseIcon,
  ImageIcon,
  MicIcon,
  PauseIcon,
  PlayIcon,
  SparkleIcon,
  SpinnerIcon,
  StopIcon,
} from './QuickAiIcons';
import {
  formatAudioTime,
  getLocalDateString,
  getLocalTimeString,
} from './quickAiUtils';
import { useQuickAiMedia } from './useQuickAiMedia';
import { useQuickAiSave } from './useQuickAiSave';
import QuickAiPreviewSection, { type ActivePopoverState } from './QuickAiPreviewSection';
import styles from './QuickAiTaskBar.module.css';

interface Props {
  projects?: Project[];
  tags?: Tag[];
  onEditDetail?: (taskData: ParsedQuickTask) => void;
  isModal?: boolean;
  onSuccess?: () => void;
  onClose?: () => void;
}

export default function QuickAiTaskBar({
  projects = [],
  tags = [],
  isModal = false,
  onSuccess,
  onClose,
}: Props) {
  const { t, i18n } = useTranslation();
  const isEn = i18n.language.startsWith('en');

  const activeProjects = useMemo(
    () => projects.filter((p) => !p.is_archived && p.status !== 'completed'),
    [projects]
  );

  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [previewTasks, setPreviewTasks] = useState<ParsedQuickTask[]>([]);
  const [previewProjects, setPreviewProjects] = useState<ParsedQuickProject[]>([]);
  const [editingProjectIndex, setEditingProjectIndex] = useState<number | null>(null);
  const [editingTitleIndex, setEditingTitleIndex] = useState<number | null>(null);
  const [activePopover, setActivePopover] = useState<ActivePopoverState | null>(null);
  const [isFlashActive, setIsFlashActive] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const lastAnalysisRef = useRef<{
    signature: string;
    result: { tasks: ParsedQuickTask[]; projects: ParsedQuickProject[] };
  } | null>(null);

  const location = useLocation();
  const navigate = useNavigate();

  const mediaResetRef = useRef<() => void>(() => {});

  const handleSaveComplete = useCallback(() => {
    lastAnalysisRef.current = null;
    setText('');
    mediaResetRef.current();
    setPreviewTasks([]);
    setPreviewProjects([]);
    setActivePopover(null);
    onSuccess?.();
  }, [onSuccess]);

  const { isSaving, handleConfirmSaveAll } = useQuickAiSave({
    isEn,
    previewTasks,
    previewProjects,
    setPreviewTasks,
    setPreviewProjects,
    onSaveComplete: handleSaveComplete,
  });

  const {
    attachedImage,
    setAttachedImage,
    attachedAudio,
    isDragging,
    setIsDragging,
    isRecording,
    recordingSeconds,
    isPlayingAudio,
    fileInputRef,
    processImageFile,
    handlePaste,
    handleDrop,
    startRecording,
    stopRecording,
    togglePlayAudio,
    clearAudio,
    resetMedia,
  } = useQuickAiMedia({ isEn, loading, isSaving, text, setText });

  useEffect(() => {
    mediaResetRef.current = resetMedia;
  }, [resetMedia]);

  const triggerFocus = useCallback(() => {
    if (inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
      containerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      setIsFlashActive(true);
      setTimeout(() => setIsFlashActive(false), 800);
    }
  }, []);

  useEffect(() => {
    if (isModal) {
      const timer = setTimeout(() => inputRef.current?.focus(), 80);
      return () => clearTimeout(timer);
    }
  }, [isModal]);

  useEffect(() => {
    const handleFocusCustomEvent = () => triggerFocus();
    window.addEventListener('quickai:focus', handleFocusCustomEvent);
    return () => window.removeEventListener('quickai:focus', handleFocusCustomEvent);
  }, [triggerFocus]);

  useEffect(() => {
    if (location.search.includes('quickai=focus')) {
      const timer = setTimeout(() => {
        triggerFocus();
        navigate('/tasks', { replace: true });
      }, 120);
      return () => clearTimeout(timer);
    }
  }, [location.search, navigate, triggerFocus]);

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const isK = e.code === 'KeyK' || e.key?.toLowerCase() === 'k';

      if (isK) {
        if (document.querySelector('[role="dialog"], [data-modal="true"]')) return;
        e.preventDefault();
        e.stopPropagation();
        triggerFocus();
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown, true);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown, true);
  }, [triggerFocus]);

  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!loading) return;
    const timer = setInterval(() => setLoadingStep((prev) => prev + 1), 1600);
    return () => {
      clearInterval(timer);
      setLoadingStep(0);
    };
  }, [loading]);

  const getLoadingMessage = () => {
    const rawImageStages = t('quick_ai.loading_stages.image', { returnObjects: true }) as string[];
    const rawAudioStages = t('quick_ai.loading_stages.audio', { returnObjects: true }) as string[];
    const rawTextStages = t('quick_ai.loading_stages.text', { returnObjects: true }) as string[];

    const stages = attachedImage
      ? (Array.isArray(rawImageStages) ? rawImageStages : [
          isEn ? 'Reading info from image...' : 'Đang đọc thông tin trong ảnh...',
          isEn ? 'Finding schedule & timeline...' : 'Đang tìm lịch trình & thời gian...',
          isEn ? 'Structuring task list...' : 'Đang lên danh sách công việc...',
          isEn ? 'Almost ready...' : 'Sắp hoàn tất rồi...',
        ])
      : attachedAudio
        ? (Array.isArray(rawAudioStages) ? rawAudioStages : [
            isEn ? 'Listening to your voice...' : 'Đang nghe nội dung bạn nói...',
            isEn ? 'Detecting timeline & details...' : 'Đang ghi nhận các mốc thời gian...',
            isEn ? 'Organizing tasks...' : 'Đang sắp xếp công việc...',
            isEn ? 'Almost ready...' : 'Sắp hoàn tất rồi...',
          ])
        : (Array.isArray(rawTextStages) ? rawTextStages : [
            isEn ? 'Reading your request...' : 'Đang đọc yêu cầu của bạn...',
            isEn ? 'Analyzing time & tasks...' : 'Đang phân tích thời gian & công việc...',
            isEn ? 'Preparing task list...' : 'Đang chuẩn bị danh sách công việc...',
            isEn ? 'Almost ready...' : 'Sắp hoàn tất rồi...',
          ]);

    return stages[Math.min(loadingStep, stages.length - 1)];
  };

  const handleParse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isRecording) {
      await stopRecording();
      await new Promise((r) => setTimeout(r, 200));
    }
    if ((!text.trim() && !attachedImage && !attachedAudio) || loading) return;
    if (attachedImage?.isCompressing) {
      toast.info(t('quick_ai.toasts.image_compressing'));
      return;
    }

    const rawTrimmed = text.trim();
    const imageSig = attachedImage?.data
      ? `${attachedImage.data.length}_${attachedImage.data.slice(0, 80)}`
      : 'no_img';
    const audioSig = attachedAudio?.data
      ? `${attachedAudio.data.length}_${attachedAudio.data.slice(0, 80)}`
      : 'no_aud';
    const currentSignature = `${rawTrimmed}###${imageSig}###${audioSig}###${isEn ? 'en' : 'vi'}`;

    if (
      lastAnalysisRef.current &&
      lastAnalysisRef.current.signature === currentSignature &&
      (lastAnalysisRef.current.result.tasks.length > 0 || lastAnalysisRef.current.result.projects.length > 0)
    ) {
      setLoading(true);
      await new Promise((r) => setTimeout(r, 180));
      setPreviewTasks(lastAnalysisRef.current.result.tasks);
      setPreviewProjects(lastAnalysisRef.current.result.projects);
      setEditingTitleIndex(null);
      setEditingProjectIndex(null);
      setActivePopover(null);
      const cachedTotal =
        lastAnalysisRef.current.result.tasks.length + lastAnalysisRef.current.result.projects.length;
      toast.success(t('quick_ai.toasts.identified_success', { count: cachedTotal }));
      setLoading(false);
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLoading(true);
    try {
      const parsed = await parseQuickTaskAI(
        {
          text: rawTrimmed,
          current_date: getLocalDateString(),
          current_time: getLocalTimeString(),
          projects: activeProjects.map((p) => ({ id: p.id, name: p.name })),
          tags: tags.map((tg) => ({ id: tg.id, name: tg.name })),
          language: isEn ? 'en' : 'vi',
          image: attachedImage?.data
            ? { data: attachedImage.data, mime_type: attachedImage.mime_type }
            : undefined,
          audio: attachedAudio
            ? { data: attachedAudio.data, mime_type: attachedAudio.mime_type }
            : undefined,
        },
        controller.signal
      );

      lastAnalysisRef.current = { signature: currentSignature, result: parsed };
      setPreviewTasks(parsed.tasks);
      setPreviewProjects(parsed.projects);
      setEditingTitleIndex(null);
      setEditingProjectIndex(null);
      setActivePopover(null);

      const totalIdentified = parsed.tasks.length + parsed.projects.length;
      if (totalIdentified > 0) {
        toast.success(t('quick_ai.toasts.identified_success', { count: totalIdentified }));
      }
    } catch (err: unknown) {
      if ((err instanceof Error && err.name === 'AbortError') || controller.signal.aborted) return;
      const rawMsg = err instanceof Error ? err.message : String(err || '');
      if (rawMsg.includes('503') || rawMsg.includes('high demand')) {
        toast.error(t('quick_ai.toasts.ai_overload_503'));
      } else if (rawMsg.includes('429') || rawMsg.includes('quota') || rawMsg.includes('rate limit')) {
        toast.error(t('quick_ai.toasts.ai_limit_429'));
      } else if (rawMsg.includes('GoogleGenerativeAI') || rawMsg.includes('https://')) {
        toast.error(t('quick_ai.toasts.ai_busy'));
      } else {
        toast.error(rawMsg || t('quick_ai.toasts.ai_fail'));
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false);
      if (abortControllerRef.current === controller) abortControllerRef.current = null;
    }
  };

  const updateTask = useCallback((index: number, updates: Partial<ParsedQuickTask>) => {
    setPreviewTasks((prev) => prev.map((task, i) => (i === index ? { ...task, ...updates } : task)));
  }, []);

  const removeTask = useCallback((index: number) => {
    setPreviewTasks((prev) => prev.filter((_, i) => i !== index));
    setActivePopover((prev) => (prev?.index === index ? null : prev));
  }, []);

  const updateProjectDraft = useCallback((index: number, updates: Partial<ParsedQuickProject>) => {
    setPreviewProjects((prev) => prev.map((p, i) => (i === index ? { ...p, ...updates } : p)));
  }, []);

  const removeProjectDraft = useCallback((index: number) => {
    setPreviewProjects((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const handleCancel = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    lastAnalysisRef.current = null;
    setPreviewTasks([]);
    setPreviewProjects([]);
    setActivePopover(null);
    setText('');
    resetMedia();
    onClose?.();
  }, [onClose, resetMedia]);

  return (
    <div
      className={`${styles.container} ${isModal ? styles.containerModal : ''} ${activePopover ? styles.containerActive : ''}`}
      ref={containerRef}
    >
      <form
        onSubmit={handleParse}
        className={`${styles.inputWrapper} ${isDragging ? styles.inputWrapperDragging : ''} ${loading ? styles.inputWrapperLoading : ''} ${isFlashActive ? styles.inputWrapperFocusedFlash : ''}`}
        onPaste={handlePaste}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
        {!isModal && (
          <div className={styles.aiIconWrapper}>
            <SparkleIcon size={16} />
          </div>
        )}

        {attachedImage && (
          <div className={styles.imagePreviewPill}>
            <img src={attachedImage.previewUrl} alt={isEn ? 'Attachment' : 'Đính kèm'} className={styles.imageThumb} />
            <span className={styles.imageName} title={attachedImage.file.name}>
              {attachedImage.file.name}
            </span>
            {attachedImage.isCompressing ? (
              <span className={styles.imageCompressingBadge}>{isEn ? 'Optimizing...' : 'Tối ưu...'}</span>
            ) : attachedImage.compressedSize ? (
              <span
                className={styles.imageOptimizedBadge}
                title={t('quick_ai.image_optimized', {
                  compressed: (attachedImage.compressedSize / 1024).toFixed(0),
                  original: (attachedImage.file.size / (1024 * 1024)).toFixed(1),
                })}
              >
                ⚡ {(attachedImage.compressedSize / 1024).toFixed(0)}KB
              </span>
            ) : null}
            <button
              type="button"
              className={styles.imageRemoveBtn}
              onClick={() => setAttachedImage(null)}
              title={t('quick_ai.btn_remove_image')}
            >
              <CloseIcon size={11} />
            </button>
          </div>
        )}

        {attachedAudio && (
          <div className={styles.audioPreviewPill}>
            <button
              type="button"
              className={styles.audioPlayBtn}
              onClick={togglePlayAudio}
              title={isPlayingAudio ? t('quick_ai.btn_pause') : t('quick_ai.btn_listen')}
            >
              {isPlayingAudio ? <PauseIcon size={9} /> : <PlayIcon size={9} />}
            </button>
            <span>🎙️ {formatAudioTime(attachedAudio.duration || recordingSeconds)}</span>
            <button
              type="button"
              className={styles.imageRemoveBtn}
              onClick={clearAudio}
              title={t('quick_ai.btn_remove_audio')}
            >
              <CloseIcon size={11} />
            </button>
          </div>
        )}

        {isRecording && (
          <div className={styles.recordingBadge}>
            <span className={styles.recordingDot} />
            <span>{isEn ? 'Listening' : 'Đang nghe'} ({formatAudioTime(recordingSeconds)})</span>
          </div>
        )}

        <input
          ref={inputRef}
          type="text"
          className={styles.input}
          placeholder={
            isModal
              ? ''
              : isRecording
                ? (isEn ? 'Listening to your voice... Speak your schedule...' : 'Đang lắng nghe giọng nói của bạn... Hãy nói nội dung cần lên lịch...')
                : attachedAudio
                  ? (isEn ? 'Voice recorded. Type extra notes (optional) or click AI Analyze...' : 'Đã ghi âm giọng nói. Nhập thêm ghi chú (tuỳ chọn) hoặc nhấn Phân tích AI...')
                  : attachedImage
                    ? (isEn ? 'Type extra notes/time (optional) or click AI Analyze...' : 'Nhập thêm ghi chú/mốc giờ (tuỳ chọn) hoặc nhấn Phân tích AI...')
                    : t('quick_ai.placeholder')
          }
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={loading || isSaving}
        />

        {!isModal && !text && !attachedImage && !attachedAudio && !isRecording && (
          <kbd className={styles.shortcutKbd} title="Phím tắt: Ctrl + Q hoặc Ctrl + K (Cmd trên macOS)">
            Ctrl Q / K
          </kbd>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              processImageFile(file);
              e.target.value = '';
            }
          }}
        />

        <div className={styles.actionsGroup}>
          <button
            type="button"
            className={`${styles.micBtn} ${isRecording ? styles.micBtnRecording : ''}`}
            onClick={isRecording ? stopRecording : startRecording}
            title={isRecording ? t('quick_ai.mic_stop_title') : t('quick_ai.mic_record_title')}
            disabled={loading || isSaving}
          >
            {isRecording ? <StopIcon size={13} /> : <MicIcon size={15} />}
          </button>

          <button
            type="button"
            className={styles.imageUploadBtn}
            onClick={() => fileInputRef.current?.click()}
            title={t('quick_ai.image_upload_title')}
            disabled={loading || isSaving}
          >
            <ImageIcon size={15} />
          </button>

          <button
            type="submit"
            className={`${styles.submitBtn} ${loading ? styles.submitBtnLoading : ''}`}
            disabled={
              (!text.trim() && !attachedImage && !attachedAudio) ||
              loading ||
              isSaving ||
              Boolean(attachedImage?.isCompressing)
            }
          >
            {loading ? <SpinnerIcon size={14} /> : <SparkleIcon size={14} />}
            {loading
              ? getLoadingMessage()
              : attachedImage?.isCompressing
                ? t('quick_ai.btn_compressing')
                : t('quick_ai.btn_analyze')}
          </button>
        </div>
      </form>

      <QuickAiPreviewSection
        isEn={isEn}
        isSaving={isSaving}
        projects={projects}
        activeProjects={activeProjects}
        tags={tags}
        previewTasks={previewTasks}
        previewProjects={previewProjects}
        activePopover={activePopover}
        setActivePopover={setActivePopover}
        editingTitleIndex={editingTitleIndex}
        setEditingTitleIndex={setEditingTitleIndex}
        editingProjectIndex={editingProjectIndex}
        setEditingProjectIndex={setEditingProjectIndex}
        updateTask={updateTask}
        removeTask={removeTask}
        updateProjectDraft={updateProjectDraft}
        removeProjectDraft={removeProjectDraft}
        onCancel={handleCancel}
        onConfirmSaveAll={handleConfirmSaveAll}
      />
    </div>
  );
}
