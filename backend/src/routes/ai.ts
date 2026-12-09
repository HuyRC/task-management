import { Router } from 'express';
import {
  chatGuide,
  decomposeProject,
  parseQuickTask,
  suggestTimeSlot,
  warmupAiModels,
} from '../controllers/ai.controller.js';
import { validate } from '../middleware/validate.js';
import {
  chatGuideSchema,
  decomposeProjectSchema,
  quickTaskSchema,
  suggestTimeSlotSchema,
} from '../schemas/ai.schema.js';
import type { AuthRequest } from '../types/index.js';
import type { Request, Response, NextFunction } from 'express';

const router = Router();

type AuthHandler = (req: AuthRequest, res: Response, next: NextFunction) => Promise<void>;
const h = (fn: AuthHandler) => (req: Request, res: Response, next: NextFunction) =>
  fn(req as AuthRequest, res, next);

// GET /api/ai/warmup
router.get('/warmup', h(warmupAiModels));

// POST /api/ai/decompose
router.post('/decompose', validate(decomposeProjectSchema), h(decomposeProject));

// POST /api/ai/quick-task
router.post('/quick-task', validate(quickTaskSchema), h(parseQuickTask));

// POST /api/ai/suggest-time-slot
router.post('/suggest-time-slot', validate(suggestTimeSlotSchema), h(suggestTimeSlot));

// POST /api/ai/chat
router.post('/chat', validate(chatGuideSchema), h(chatGuide));

export { router as aiRouter };
