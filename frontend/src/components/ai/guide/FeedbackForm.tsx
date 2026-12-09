import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { submitFeedback, type FeedbackCategory, type FeedbackPayload } from '../../../api/account';
import { toast } from '../../../store/toastStore';
import { createFeedbackThumbnail, type FeedbackAttachment } from './feedbackThumbnail';
import styles from './GuideChatbotWidget.module.css';
import uploadStyles from '../../tasks/AttachmentUpload.module.css';

export function FeedbackIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-7" />
      <path d="m17 3 4 4-10 10-5 1 1-5z" />
    </svg>
  );
}

function FeedbackImage({ attachment, index, disabled, onRemove }: {
  attachment: FeedbackAttachment;
  index: number;
  disabled: boolean;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const { file, thumbnail } = attachment;
  const dialog = useRef<HTMLDialogElement>(null);
  const thumbnailRef = useRef<HTMLImageElement>(null);
  const previewRef = useRef<HTMLImageElement>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  useEffect(() => {
    const localUrl = URL.createObjectURL(thumbnail);
    if (thumbnailRef.current) thumbnailRef.current.src = localUrl;
    return () => URL.revokeObjectURL(localUrl);
  }, [thumbnail]);
  useEffect(() => {
    if (!previewOpen || !previewRef.current) return;
    const localUrl = URL.createObjectURL(file);
    previewRef.current.src = localUrl;
    return () => URL.revokeObjectURL(localUrl);
  }, [file, previewOpen]);

  const label = t('chatbot.preview_image', { number: index + 1, name: file.name });
  return (
    <div className={styles.imageTile}>
      <button type="button" className={styles.thumbnail} aria-label={label} title={label}
        onClick={() => {
          dialog.current?.showModal();
          setPreviewOpen(true);
        }}>
        <img ref={thumbnailRef} alt={file.name} />
      </button>
      <button type="button" className={styles.removeImage} disabled={disabled}
        aria-label={t('chatbot.remove_image', { name: `${index + 1} · ${file.name}` })}
        onClick={onRemove}>×</button>
      <dialog ref={dialog} onClose={() => setPreviewOpen(false)} className={styles.imageDialog} aria-label={label}>
        <header><span>{file.name}</span>
          <button type="button" className={styles.iconBtn} aria-label={t('chatbot.close')}
            onClick={() => dialog.current?.close()}>×</button>
        </header>
        {previewOpen && <img ref={previewRef} alt={file.name} />}
      </dialog>
    </div>
  );
}

export default function FeedbackForm({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const lang = i18n.language.startsWith('en') ? 'en' : 'vi';
  const [fbImages, setFbImages] = useState<FeedbackAttachment[]>([]);
  const [fbCategory, setFbCategory] = useState<FeedbackCategory>('bug');
  const [fbSubject, setFbSubject] = useState('');
  const [fbMessage, setFbMessage] = useState('');
  const [isSendingFeedback, setIsSendingFeedback] = useState(false);

  const [isCheckingImages, setIsCheckingImages] = useState(false);
  const imageCheck = useRef<AbortController | null>(null);
  const feedbackRequest = useRef<AbortController | null>(null);
  const pendingFeedback = useRef<{ payload: FeedbackPayload; files: FeedbackAttachment[]; startedAt: number } | null>(null);

  const imageInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => {
    imageCheck.current?.abort();
    feedbackRequest.current?.abort();
  }, []);

  const addImages = async (selection: FileList | null) => {
    if (!selection?.length || feedbackRequest.current || imageCheck.current) return;
    const candidates = Array.from(selection);
    const controller = new AbortController();
    imageCheck.current = controller;
    setIsCheckingImages(true);
    const accepted: FeedbackAttachment[] = [];
    const rejected: string[] = [];

    try {
      for (const file of candidates) {
        if (fbImages.length + accepted.length >= 3) {
          toast.error(t('chatbot.image_hint'));
          break;
        }
        try {
          const thumbnail = await createFeedbackThumbnail(file, controller.signal);
          if (controller.signal.aborted) return;
          accepted.push({ file, thumbnail });
        } catch {
          rejected.push(file.name);
        }
        if (controller.signal.aborted) return;
      }
      if (accepted.length) setFbImages([...fbImages, ...accepted]);
      if (rejected.length) toast.error(t('chatbot.rejected_images', { names: rejected.join(', ') }));
    } finally {
      imageCheck.current = null;
      if (!controller.signal.aborted) setIsCheckingImages(false);
    }
  };

  const handleSubmitFeedback = async (e: FormEvent) => {
    e.preventDefault();
    if (feedbackRequest.current || imageCheck.current) return;

    const cleanSubject = fbSubject.trim();
    const cleanMessage = fbMessage.trim();
    if (cleanSubject.length < 3) {
      toast.error(t('chatbot.feedback_err_subject'));
      return;
    }
    if (cleanMessage.length < 10) {
      toast.error(t('chatbot.feedback_err_message'));
      return;
    }

    const controller = new AbortController();
    feedbackRequest.current = controller;
    setIsSendingFeedback(true);
    try {
      let attempt = pendingFeedback.current;
      if (!attempt || attempt.files !== fbImages || attempt.payload.subject !== cleanSubject ||
          attempt.payload.message !== cleanMessage || attempt.payload.category !== fbCategory) {
        attempt = {
          startedAt: Date.now(),
          files: fbImages,
          payload: {
            submissionId: crypto.randomUUID(),
            category: fbCategory,
            subject: cleanSubject,
            message: cleanMessage,
            images: fbImages.map(({ file }) => file),
            current_route: location.pathname,
            language: lang,
          },
        };
        pendingFeedback.current = attempt;
      }
      if (Date.now() - attempt.startedAt >= 24 * 60 * 60 * 1000) {
        toast.error(t('chatbot.retry_expired'));
        return;
      }
      await submitFeedback(attempt.payload, controller.signal);
      if (controller.signal.aborted) return;
      pendingFeedback.current = null;
      toast.success(t('chatbot.feedback_success'));
      setFbImages([]);
      setFbSubject('');
      setFbMessage('');
      onClose();
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      toast.error(err instanceof Error && err.message ? err.message : t('chatbot.error_generic'));
    } finally {
      feedbackRequest.current = null;
      if (!controller.signal.aborted) setIsSendingFeedback(false);
    }
  };

  if (!open) return null;

  return (
    <section className={`${styles.panel} ${styles.feedbackPanel}`} aria-label={t('chatbot.feedback_title')}>
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <div className={styles.botBadge}><FeedbackIcon size={17} /></div>
          <div className={styles.headerTitles}>
            <div className={styles.title}>{t('chatbot.feedback_title')}</div>
            <div className={styles.subtitle}>{t('chatbot.feedback_subtitle')}</div>
          </div>
        </div>
        <button type="button" className={styles.iconBtn} onClick={onClose}
          title={t('chatbot.close')} aria-label={t('chatbot.close')}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
          </svg>
        </button>
      </header>
      <form className={styles.feedbackForm} onSubmit={(e) => void handleSubmitFeedback(e)}>
        <div className={styles.feedbackFields}>
          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel} htmlFor="fb-category">
              {t('chatbot.feedback_category')}
            </label>
            <select
              id="fb-category"
              className={styles.selectInput}
              value={fbCategory}
              onChange={(e) => setFbCategory(e.target.value as FeedbackCategory)}
              disabled={isSendingFeedback}
            >
              <option value="bug">{t('chatbot.feedback_cat_bug')}</option>
              <option value="feature">{t('chatbot.feedback_cat_feature')}</option>
              <option value="question">{t('chatbot.feedback_cat_question')}</option>
              <option value="other">{t('chatbot.feedback_cat_other')}</option>
            </select>
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel} htmlFor="fb-subject">
              {t('chatbot.feedback_subject')}
            </label>
            <input
              id="fb-subject"
              type="text"
              className={styles.textInput}
              value={fbSubject}
              onChange={(e) => setFbSubject(e.target.value)}
              placeholder={t('chatbot.feedback_subject_ph')}
              maxLength={100}
              disabled={isSendingFeedback}
            />
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.fieldLabel} htmlFor="fb-message">
              {t('chatbot.feedback_message')}
            </label>
            <textarea
              id="fb-message"
              className={styles.textareaInput}
              value={fbMessage}
              onChange={(e) => setFbMessage(e.target.value)}
              placeholder={t('chatbot.feedback_message_ph')}
              maxLength={3000}
              disabled={isSendingFeedback}
            />
          </div>

          <div className={styles.fieldGroup}>
            <span className={styles.fieldLabel}>{t('chatbot.images')}</span>
            <input ref={imageInputRef} hidden type="file" accept="image/png,image/jpeg,image/webp" multiple
              disabled={isSendingFeedback || isCheckingImages || fbImages.length >= 3}
              aria-describedby="fb-image-hint"
              onChange={e => {
                void addImages(e.target.files);
                e.target.value = '';
              }}
            />
            <button type="button" className={`${uploadStyles.dropZone} ${styles.imagePicker}`}
              disabled={isSendingFeedback || isCheckingImages || fbImages.length >= 3}
              aria-describedby="fb-image-hint"
              onClick={() => imageInputRef.current?.click()}
              onDragOver={e => e.preventDefault()}
              onDrop={e => { e.preventDefault(); void addImages(e.dataTransfer.files); }}>
              <svg className={uploadStyles.uploadIconWrapper} width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 16V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
              </svg>
              <span className={uploadStyles.dropZoneText}>
                {t(isCheckingImages ? 'chatbot.checking_images' : 'chatbot.choose_images')}
              </span>
              <small className={uploadStyles.dropZoneHint} id="fb-image-hint">{t('chatbot.image_hint')}</small>
            </button>
            {fbImages.length > 0 && <div className={styles.imageRow}>
              {fbImages.map((attachment, index) => (
                <FeedbackImage key={index} attachment={attachment} index={index} disabled={isSendingFeedback || isCheckingImages}
                  onRemove={() => setFbImages(files => files.filter((_, i) => i !== index))} />
              ))}
            </div>}
          </div>

        </div>
        <div className={styles.feedbackActions}>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={onClose}
            disabled={isSendingFeedback}
          >
            {t('chatbot.close')}
          </button>
          <button
            type="submit"
            className={styles.sendBtn}
            disabled={isSendingFeedback || isCheckingImages}
          >
            {isSendingFeedback ? t('chatbot.feedback_sending') : t('chatbot.feedback_submit')}
          </button>
        </div>
      </form>
    </section>
  );
}
