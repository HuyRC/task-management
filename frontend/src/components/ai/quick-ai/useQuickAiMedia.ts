import { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '../../../store/toastStore';
import { compressImage, type AttachedAudio, type AttachedImage } from './quickAiUtils';

interface SpeechRecognitionResultEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

const MAX_RECORDING_SECONDS = 180;

interface UseQuickAiMediaOptions {
  isEn: boolean;
  loading: boolean;
  isSaving: boolean;
  text: string;
  setText: (value: string) => void;
}

/**
 * Manages image attachments and voice recording for Quick AI.
 */
export function useQuickAiMedia({
  isEn,
  loading,
  isSaving,
  text,
  setText,
}: UseQuickAiMediaOptions) {
  const { t } = useTranslation();

  const [attachedImage, setAttachedImage] = useState<AttachedImage | null>(null);
  const [attachedAudio, setAttachedAudio] = useState<AttachedAudio | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isPreparingAudio, setIsPreparingAudio] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isStartingRecordingRef = useRef(false);
  const isMountedRef = useRef(true);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      isStartingRecordingRef.current = false;
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
        recordingTimerRef.current = null;
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore stop errors if recognition already ended
        }
        recognitionRef.current = null;
      }
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
      }
    };
  }, []);

  useEffect(() => {
    const url = attachedImage?.previewUrl;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [attachedImage?.previewUrl]);

  useEffect(() => {
    const url = attachedAudio?.previewUrl;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [attachedAudio?.previewUrl]);

  const processImageFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast.error(t('quick_ai.toasts.invalid_image'));
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      toast.error(t('quick_ai.toasts.image_too_large'));
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setAttachedImage({
      file,
      previewUrl,
      data: '',
      mime_type: file.type || 'image/jpeg',
      isCompressing: true,
    });

    try {
      const result = await compressImage(file, 1280, 0.82);
      setAttachedImage({
        file,
        previewUrl,
        data: result.data,
        mime_type: result.mime_type,
        isCompressing: false,
        compressedSize: result.compressedSize,
      });
    } catch {
      const reader = new FileReader();
      reader.onload = () => {
        setAttachedImage({
          file,
          previewUrl,
          data: reader.result as string,
          mime_type: file.type || 'image/jpeg',
          isCompressing: false,
          compressedSize: file.size,
        });
      };
      reader.onerror = () => {
        toast.error(t('quick_ai.toasts.image_read_error'));
        setAttachedImage(null);
      };
      reader.readAsDataURL(file);
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          processImageFile(file);
          break;
        }
      }
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = e.dataTransfer?.files;
    if (files && files.length > 0 && files[0].type.startsWith('image/')) {
      processImageFile(files[0]);
    }
  };

  const stopRecording = () => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors if recognition already ended
      }
      recognitionRef.current = null;
    }

    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      setIsPreparingAudio(true);
      try {
        recorder.stop();
      } catch {
        setIsPreparingAudio(false);
        toast.error(t('quick_ai.toasts.audio_read_error'));
        mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
      }
    }

    setIsRecording(false);
  };

  const startRecording = async () => {
    if (loading || isSaving || isRecording || isPreparingAudio || isStartingRecordingRef.current) return;
    isStartingRecordingRef.current = true;

    setAttachedAudio(null);
    audioChunksRef.current = [];
    if (isPlayingAudio) {
      audioPlayerRef.current?.pause();
      setIsPlayingAudio(false);
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!isMountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      mediaStreamRef.current = stream;

      let mimeType = 'audio/webm';
      if (typeof MediaRecorder !== 'undefined') {
        if (!MediaRecorder.isTypeSupported('audio/webm')) {
          if (MediaRecorder.isTypeSupported('audio/mp4')) mimeType = 'audio/mp4';
          else if (MediaRecorder.isTypeSupported('audio/ogg')) mimeType = 'audio/ogg';
          else mimeType = '';
        }
      }

      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      let seconds = 0;
      setRecordingSeconds(0);
      setIsRecording(true);

      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
        recordingTimerRef.current = null;
      }

      recordingTimerRef.current = setInterval(() => {
        if (!isMountedRef.current) {
          if (recordingTimerRef.current) {
            clearInterval(recordingTimerRef.current);
            recordingTimerRef.current = null;
          }
          return;
        }
        seconds++;
        setRecordingSeconds(seconds);
        if (seconds >= MAX_RECORDING_SECONDS) {
          if (recordingTimerRef.current) {
            clearInterval(recordingTimerRef.current);
            recordingTimerRef.current = null;
          }
          toast.warning(
            isEn
              ? `Recording limit reached (${MAX_RECORDING_SECONDS / 60} minutes). Stopping automatically.`
              : `Đã đạt giới hạn ghi âm (${MAX_RECORDING_SECONDS / 60} phút). Tự động dừng.`
          );
          stopRecording();
        }
      }, 1000);

      recorder.onstop = () => {
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((track) => track.stop());
          mediaStreamRef.current = null;
        }

        if (!isMountedRef.current) return;
        mediaRecorderRef.current = null;
        stopRecording();
        const cleanType = (audioChunksRef.current[0]?.type || recorder.mimeType || mimeType || 'audio/webm')
          .split(';')[0].trim().toLowerCase();
        const audioBlob = new Blob(audioChunksRef.current, { type: cleanType });
        if (audioBlob.size > 1500) {
          setIsPreparingAudio(true);
          const reader = new FileReader();
          reader.onload = () => {
            if (!isMountedRef.current) return;
            setAttachedAudio({
              blob: audioBlob,
              previewUrl: URL.createObjectURL(audioBlob),
              data: reader.result as string,
              mime_type: cleanType,
              duration: seconds,
            });
          };
          reader.onerror = () => {
            if (isMountedRef.current) toast.error(t('quick_ai.toasts.audio_read_error'));
          };
          reader.onloadend = () => {
            if (isMountedRef.current) setIsPreparingAudio(false);
          };
          reader.readAsDataURL(audioBlob);
        } else {
          setIsPreparingAudio(false);
          toast.error(t('quick_ai.toasts.audio_read_error'));
        }
      };

      recorder.start(250);

      const win = typeof window !== 'undefined'
        ? (window as Window & {
            SpeechRecognition?: SpeechRecognitionConstructor;
            webkitSpeechRecognition?: SpeechRecognitionConstructor;
          })
        : null;
      const SpeechRecognitionClass = win?.SpeechRecognition || win?.webkitSpeechRecognition || null;

      if (SpeechRecognitionClass) {
        try {
          const recognition = new SpeechRecognitionClass();
          recognitionRef.current = recognition;
          recognition.lang = isEn ? 'en-US' : 'vi-VN';
          recognition.continuous = true;
          recognition.interimResults = true;

          const baseInitialText = text.trim();

          recognition.onresult = (event: SpeechRecognitionResultEvent) => {
            let fullSpoken = '';
            for (let i = 0; i < event.results.length; ++i) {
              fullSpoken += event.results[i][0].transcript + ' ';
            }
            const spoken = fullSpoken.trim();
            if (spoken) {
              setText(baseInitialText ? `${baseInitialText} ${spoken}` : spoken);
            }
          };

          recognition.onerror = () => {};
          recognition.start();
        } catch {
          // SpeechRecognition is optional enhancement
        }
      }
    } catch {
      toast.error(t('quick_ai.toasts.mic_permission_error'));
      setIsRecording(false);
    } finally {
      isStartingRecordingRef.current = false;
    }
  };

  const togglePlayAudio = () => {
    if (!attachedAudio) return;
    if (isPlayingAudio) {
      audioPlayerRef.current?.pause();
      setIsPlayingAudio(false);
    } else {
      if (!audioPlayerRef.current) {
        audioPlayerRef.current = new Audio(attachedAudio.previewUrl);
        audioPlayerRef.current.onended = () => setIsPlayingAudio(false);
      } else {
        audioPlayerRef.current.src = attachedAudio.previewUrl;
      }
      audioPlayerRef.current.play().catch(() => {});
      setIsPlayingAudio(true);
    }
  };

  const clearAudio = () => {
    if (isPlayingAudio) {
      audioPlayerRef.current?.pause();
      setIsPlayingAudio(false);
    }
    setAttachedAudio(null);
  };

  const resetMedia = () => {
    setAttachedImage(null);
    clearAudio();
    if (isRecording) {
      stopRecording();
    }
  };

  return {
    attachedImage,
    setAttachedImage,
    attachedAudio,
    setAttachedAudio,
    isDragging,
    setIsDragging,
    isRecording,
    isPreparingAudio,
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
  };
}
