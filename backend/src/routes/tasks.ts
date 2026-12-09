import { Router } from 'express';
import { validate, validateUuidParam } from '../middleware/validate.js';
import { createTaskSchema, createTasksBatchSchema, updateTaskSchema } from '../schemas/task.schema.js';
import {
  getTasks,
  getTaskById,
  createTask,
  createTasksBatch,
  updateTask,
  deleteTask,
  getAnalytics,
} from '../controllers/task.controller.js';
import type { AuthRequest } from '../types/index.js';
import type { Request, Response, NextFunction } from 'express';

const router = Router();

// Helper to cast handler to match Express signature with AuthRequest
type AuthHandler = (req: AuthRequest, res: Response, next: NextFunction) => Promise<void>;
const h = (fn: AuthHandler) => (req: Request, res: Response, next: NextFunction) =>
  fn(req as AuthRequest, res, next);

router.get('/analytics', h(getAnalytics));
router.get('/',       h(getTasks));
router.post('/batch', validate(createTasksBatchSchema), h(createTasksBatch));
router.get('/:id',    validateUuidParam('id'), h(getTaskById));
router.post('/',      validate(createTaskSchema), h(createTask));
router.patch('/:id',  validateUuidParam('id'), validate(updateTaskSchema), h(updateTask));
router.delete('/:id', validateUuidParam('id'), h(deleteTask));

export { router as tasksRouter };
