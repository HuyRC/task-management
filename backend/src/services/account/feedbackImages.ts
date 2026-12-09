import sharp from 'sharp';
import { AppError } from '../../middleware/errorHandler.js';
import type { FeedbackInput } from '../../schemas/feedback.schema.js';

const MAX_PIXELS = 16_000_000;
const MAX_CONCURRENT_BATCHES = 2;
let activeBatches = 0;

export async function prepareFeedbackImages(images: FeedbackInput['images']) {
  if (!images?.length) return undefined;
  if (activeBatches >= MAX_CONCURRENT_BATCHES) {
    throw new AppError('Máy chủ đang xử lý ảnh. Vui lòng thử lại sau.', 503);
  }
  activeBatches++;
  try {
    const attachments = [];
    for (const image of images) {
      const pipeline = sharp(image.content, {
        limitInputPixels: MAX_PIXELS, failOn: 'warning', pages: 1,
      });
      const meta = await pipeline.metadata();
      if (meta.width * meta.height > MAX_PIXELS) {
        throw new AppError('Ảnh vượt quá 16 megapixel. Vui lòng chọn ảnh nhỏ hơn.', 400);
      }
      if (image.type !== `image/${meta.format}` || meta.width > 16384 || meta.height > 16384) {
        throw new AppError('Định dạng hoặc kích thước ảnh không được hỗ trợ.', 400);
      }
      // Sharp strips metadata by default. Apply orientation before stripping EXIF.
      const output = await pipeline.autoOrient().resize({
        width: 2560, height: 2560, fit: 'inside', withoutEnlargement: true,
      }).webp({ quality: 85, effort: 3 }).timeout({ seconds: 8 }).toBuffer();
      if (output.length > 3_000_000) throw new AppError('Ảnh sau xử lý vượt quá 3 MB.', 400);
      attachments.push({ filename: `feedback-${attachments.length + 1}.webp`, content: output.toString('base64') });
    }
    return attachments;
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error instanceof Error && error.message.includes('exceeds pixel limit')) {
      throw new AppError('Ảnh vượt quá 16 megapixel. Vui lòng chọn ảnh nhỏ hơn.', 400);
    }
    throw new AppError('Không thể xử lý ảnh. Vui lòng chọn ảnh hợp lệ.', 400);
  } finally {
    activeBatches--;
  }
}
