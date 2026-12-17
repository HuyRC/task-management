import MaterialIcon from '../common/MaterialIcon';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Modal from '../common/Modal';
import styles from './AvatarCropModal.module.css';

const CROP_SIZE = 240;
const OUTPUT_SIZE = 512;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;

interface AvatarCropModalProps {
  file: File | null;
  previewUrl: string | null;
  isOpen: boolean;
  isUploading: boolean;
  onClose: () => void;
  onConfirm: (croppedFile: File) => Promise<void> | void;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function AvatarCropModal({
  file,
  previewUrl,
  isOpen,
  isUploading,
  onClose,
  onConfirm,
}: AvatarCropModalProps) {
  const { t } = useTranslation();
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  const [naturalSizeState, setNaturalSizeState] = useState<{
    file: File;
    size: { w: number; h: number };
  } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const imageUrl = file && isOpen ? previewUrl : null;
  const naturalSize = file && naturalSizeState?.file === file ? naturalSizeState.size : null;

  const baseScale = useMemo(() => {
    if (!naturalSize) return 1;
    return CROP_SIZE / Math.min(naturalSize.w, naturalSize.h);
  }, [naturalSize]);

  const dispW = naturalSize ? naturalSize.w * baseScale * zoom : 0;
  const dispH = naturalSize ? naturalSize.h * baseScale * zoom : 0;

  const clampOffset = useCallback(
    (x: number, y: number, w: number, h: number) => {
      const maxX = Math.max(0, (w - CROP_SIZE) / 2);
      const maxY = Math.max(0, (h - CROP_SIZE) / 2);
      return {
        x: clamp(x, -maxX, maxX),
        y: clamp(y, -maxY, maxY),
      };
    },
    []
  );

  const handleZoomChange = (nextZoom: number) => {
    const clampedZoom = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);
    setZoom(clampedZoom);
    if (naturalSize) {
      const nextW = naturalSize.w * baseScale * clampedZoom;
      const nextH = naturalSize.h * baseScale * clampedZoom;
      setOffset((prev) => clampOffset(prev.x, prev.y, nextW, nextH));
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!naturalSize || isUploading) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: offset.x,
      originY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setOffset(
      clampOffset(dragRef.current.originX + dx, dragRef.current.originY + dy, dispW, dispH)
    );
  };

  const handlePointerUp = () => {
    dragRef.current = null;
    setIsDragging(false);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.12 : -0.12;
    handleZoomChange(zoom + delta);
  };

  const handleReset = () => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const handleApply = async () => {
    const img = imgRef.current;
    if (!img || !naturalSize || !file) return;

    const canvas = document.createElement('canvas');
    canvas.width = OUTPUT_SIZE;
    canvas.height = OUTPUT_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const outRatio = OUTPUT_SIZE / CROP_SIZE;
    const imgLeftInCrop = (CROP_SIZE - dispW) / 2 + offset.x;
    const imgTopInCrop = (CROP_SIZE - dispH) / 2 + offset.y;

    ctx.drawImage(
      img,
      imgLeftInCrop * outRatio,
      imgTopInCrop * outRatio,
      dispW * outRatio,
      dispH * outRatio
    );

    const outputMime = file.type === 'image/png' ? 'image/png' : 'image/webp';
    const outputExt = outputMime === 'image/png' ? 'png' : 'webp';

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, outputMime, 0.9)
    );
    if (!blob) return;

    const croppedFile = new File([blob], `avatar.${outputExt}`, { type: outputMime });
    await onConfirm(croppedFile);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!isUploading) onClose();
      }}
      title={t('account.avatar_crop_title')}
      maxWidth="440px"
    >
      <div className={styles.cropWrapper}>
        <div
          className={`${styles.cropStage} ${isDragging ? styles.cropStageDragging : ''}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
        >
          {imageUrl && (
            <img
              ref={imgRef}
              src={imageUrl}
              alt="Crop preview"
              className={styles.cropImage}
              onLoad={(e) => {
                const target = e.currentTarget;
                if (file) {
                  setNaturalSizeState({
                    file,
                    size: { w: target.naturalWidth, h: target.naturalHeight },
                  });
                }
              }}
              style={
                naturalSize
                  ? {
                      width: `${dispW}px`,
                      height: `${dispH}px`,
                      transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                    }
                  : { opacity: 0 }
              }
            />
          )}
          <div
            className={styles.cropMask}
            style={{ width: `${CROP_SIZE}px`, height: `${CROP_SIZE}px` }}
          />
        </div>

        <p className={styles.cropHint}>{t('account.avatar_crop_hint')}</p>

        <div className={styles.zoomRow}>
          <button
            type="button"
            className={styles.zoomBtn}
            onClick={() => handleZoomChange(zoom - 0.15)}
            disabled={zoom <= MIN_ZOOM || isUploading}
            aria-label="Zoom out"
          >
            <MaterialIcon icon="ZoomOut" size={16} />
          </button>
          <input
            type="range"
            className={styles.zoomSlider}
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            onChange={(e) => handleZoomChange(Number(e.target.value))}
            disabled={isUploading}
          />
          <button
            type="button"
            className={styles.zoomBtn}
            onClick={() => handleZoomChange(zoom + 0.15)}
            disabled={zoom >= MAX_ZOOM || isUploading}
            aria-label="Zoom in"
          >
            <MaterialIcon icon="ZoomIn" size={16} />
          </button>
          <span className={styles.zoomValue}>{zoom.toFixed(1)}×</span>
        </div>

        <div className={styles.modalActions}>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={handleReset}
            disabled={isUploading || (zoom === 1 && offset.x === 0 && offset.y === 0)}
          >
            {t('account.avatar_crop_reset')}
          </button>
          <div className={styles.modalActionsRight}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={isUploading}
            >
              {t('account.avatar_crop_cancel')}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleApply}
              disabled={!naturalSize || isUploading}
            >
              {isUploading ? t('account.avatar_uploading') : t('account.avatar_crop_apply')}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
