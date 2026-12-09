import { Router } from 'express';
import { validateUuidParam } from '../middleware/validate.js';
import {
  getNotifications,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  clearAllNotifications,
} from '../controllers/notification.controller.js';
import type { AuthRequest } from '../types/index.js';
import type { Request, Response, NextFunction } from 'express';

const router = Router();

type AuthHandler = (req: AuthRequest, res: Response, next: NextFunction) => Promise<void>;
const h = (fn: AuthHandler) => (req: Request, res: Response, next: NextFunction) =>
  fn(req as AuthRequest, res, next);

router.get('/', h(getNotifications));
router.patch('/:id/read', validateUuidParam('id'), h(markAsRead));
router.post('/read-all', h(markAllAsRead));
router.delete('/:id', validateUuidParam('id'), h(deleteNotification));
router.delete('/', h(clearAllNotifications));

export { router as notificationsRouter };
