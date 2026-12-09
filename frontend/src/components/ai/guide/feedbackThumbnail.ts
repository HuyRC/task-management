import { detectImageType, readImageDimensions } from '../../../lib/imageSignature';

export interface FeedbackAttachment {
  file: File;
  thumbnail: Blob;
}

const THUMBNAIL_SIZE = 128;

export async function createFeedbackThumbnail(file: File, signal: AbortSignal): Promise<Blob> {
  if (file.size > 3_000_000) throw new Error('Image exceeds 3 MB');
  const buffer = await file.arrayBuffer();
  signal.throwIfAborted();

  const type = detectImageType(new Uint8Array(buffer));
  const dimensions = readImageDimensions(buffer);
  if (!type || type !== file.type || !dimensions?.width || !dimensions.height ||
      dimensions.width > 16384 || dimensions.height > 16384 ||
      dimensions.width * dimensions.height > 16_000_000) {
    throw new Error('Invalid image format or dimensions');
  }

  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    signal.throwIfAborted();

    const canvas = document.createElement('canvas');
    canvas.width = THUMBNAIL_SIZE;
    canvas.height = THUMBNAIL_SIZE;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Cannot render thumbnail');
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2,
      side, side, 0, 0, THUMBNAIL_SIZE, THUMBNAIL_SIZE);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => {
        if (blob) resolve(blob);
        else reject(new Error('Cannot encode thumbnail'));
      }, 'image/png');
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
