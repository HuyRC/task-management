import { Router } from 'express';
import { validate, validateUuidParam } from '../middleware/validate.js';
import { createRecurringSchema, createRecurringBatchSchema, updateRecurringSchema } from '../schemas/recurring.schema.js';
import {
  getRecurringTasks,
  getRecurringTaskById,
  createRecurringTask,
  createRecurringTasksBatch,
  updateRecurringTask,
  toggleRecurringTask,
  triggerRecurringTaskNow,
  deleteRecurringTask,
  simulateRecurringCron,
} from '../controllers/recurring.controller.js';
import type { AuthRequest } from '../types/index.js';
import type { Request, Response, NextFunction } from 'express';

const router = Router();

type AuthHandler = (req: AuthRequest, res: Response, next: NextFunction) => Promise<void>;
const h = (fn: AuthHandler) => (req: Request, res: Response, next: NextFunction) =>
  fn(req as AuthRequest, res, next);

router.get('/', h(getRecurringTasks));
router.post('/simulate', h(simulateRecurringCron));
router.post('/batch', validate(createRecurringBatchSchema), h(createRecurringTasksBatch));
router.get('/:id', validateUuidParam('id'), h(getRecurringTaskById));
router.post('/', validate(createRecurringSchema), h(createRecurringTask));
router.patch('/:id', validateUuidParam('id'), validate(updateRecurringSchema), h(updateRecurringTask));
router.patch('/:id/toggle', validateUuidParam('id'), h(toggleRecurringTask));
router.post('/:id/trigger', validateUuidParam('id'), h(triggerRecurringTaskNow));
router.delete('/:id', validateUuidParam('id'), h(deleteRecurringTask));

export { router as recurringRouter };
