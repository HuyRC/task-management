import { Router } from 'express';
import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import type { AuthRequest } from '../types/index.js';
import { uuidSchema, validate, validateQuery, validateUuidParam } from '../middleware/validate.js';
import {
  getAttachments,
  checkAttachmentLimit,
  createAttachment,
  deleteAttachment,
} from '../controllers/attachment.controller.js';

const getAttachmentsQuerySchema = z.object({
  task_id: uuidSchema,
});

const checkAttachmentQuerySchema = z.object({
  task_id: uuidSchema,
  size: z.coerce.number().finite().min(0).optional().default(0),
});

const createAttachmentBodySchema = z.object({
  task_id: uuidSchema,
  storage_path: z.string().min(1),
  file_name: z.string().min(1),
  file_size: z.number().finite().min(0).optional(),
  mime_type: z.string().min(1).optional(),
});

type AuthHandler = (req: AuthRequest, res: Response, next: NextFunction) => Promise<void>;
const h = (fn: AuthHandler) => (req: Request, res: Response, next: NextFunction) =>
  fn(req as AuthRequest, res, next);

export const attachmentsRouter = Router();

attachmentsRouter.get('/',       validateQuery(getAttachmentsQuerySchema), h(getAttachments));
attachmentsRouter.get('/check',  validateQuery(checkAttachmentQuerySchema), h(checkAttachmentLimit));
attachmentsRouter.post('/',      validate(createAttachmentBodySchema), h(createAttachment));
attachmentsRouter.delete('/:id', validateUuidParam('id'), h(deleteAttachment));
