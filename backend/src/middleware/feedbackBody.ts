import { json, type Request, type Response, type NextFunction } from 'express';
import multer from 'multer';

const MAX_IMAGE_BYTES = 3_000_000;
const parseJson = json({ limit: '12mb', inflate: false });
const parseMultipart = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES + 1, files: 3, fields: 6, fieldSize: 16_384, fieldNameSize: 32, parts: 10 },
}).array('images', 3);

export function parseFeedbackBody(req: Request, res: Response, next: NextFunction): void {
  if (!req.is('multipart/form-data')) {
    parseJson(req, res, next);
    return;
  }

  parseMultipart(req, res, (error: unknown) => {
    if (error) {
      const tooLarge = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE';
      res.status(tooLarge ? 413 : 400).json({
        error: tooLarge ? 'Mỗi ảnh chỉ được tối đa 3 MB.' : 'Dữ liệu đính kèm không hợp lệ.',
      });
      return;
    }
    const files = Array.isArray(req.files) ? req.files : [];
    if (files.some(file => file.size > MAX_IMAGE_BYTES)) {
      res.status(413).json({ error: 'Mỗi ảnh chỉ được tối đa 3 MB.' });
      return;
    }
    req.body.images = files.map(file => ({ type: file.mimetype, content: file.buffer }));
    next();
  });
}
