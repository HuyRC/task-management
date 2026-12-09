import express, { Router } from 'express';
import type { Request, Response, NextFunction } from 'express';
import { parseFeedbackBody } from '../middleware/feedbackBody.js';
import {
  accountSensitiveLimiter,
  backupExportLimiter,
  backupRestoreLimiter,
  feedbackLimiter,
} from '../middleware/rateLimit.js';
import { validate, validateUuidParam } from '../middleware/validate.js';
import { backupPayloadSchema } from '../schemas/backup.schema.js';
import { feedbackSchema } from '../schemas/feedback.schema.js';
import type { AuthRequest } from '../types/index.js';
import {
  uploadAvatar,
  deleteAvatar,
  cleanupAvatars,
  discardAvatarUpload,
  getStorageUsage,
  getUserAttachments,
  getSessions,
  revokeSession,
  revokeAllSessions,
  exportBackup,
  importBackup,
  submitFeedback,
} from '../controllers/account.controller.js';

type AuthHandler = (req: AuthRequest, res: Response, next: NextFunction) => Promise<void>;
const h = (fn: AuthHandler) => (req: Request, res: Response, next: NextFunction) =>
  fn(req as AuthRequest, res, next);

export const accountRouter = Router();

accountRouter.get('/storage', h(getStorageUsage));
accountRouter.get('/attachments', h(getUserAttachments));
accountRouter.get('/backup', backupExportLimiter, h(exportBackup));
accountRouter.post('/restore', backupRestoreLimiter, validate(backupPayloadSchema), h(importBackup));
export const feedbackRouter = Router();
feedbackRouter.post('/feedback', feedbackLimiter, parseFeedbackBody, validate(feedbackSchema), h(submitFeedback));
accountRouter.get('/sessions', h(getSessions));
accountRouter.delete(
  '/sessions/:id',
  validateUuidParam('id', { allowValues: ['current'] }),
  accountSensitiveLimiter,
  h(revokeSession)
);
accountRouter.delete('/sessions', accountSensitiveLimiter, h(revokeAllSessions));

accountRouter.post(
  '/avatar',
  accountSensitiveLimiter,
  express.raw({
    type: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
    limit: '5mb',
  }),
  h(uploadAvatar)
);

accountRouter.delete('/avatar', accountSensitiveLimiter, h(deleteAvatar));
accountRouter.post('/avatar/cleanup', express.json(), h(cleanupAvatars));
accountRouter.delete('/avatar/upload', express.json(), h(discardAvatarUpload));
