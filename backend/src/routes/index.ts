import express, { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { aiHourlyLimiter, aiMinuteLimiter } from '../middleware/rateLimit.js';
import { tasksRouter } from './tasks.js';
import { tagsRouter } from './tags.js';
import { notificationsRouter } from './notifications.js';
import { attachmentsRouter } from './attachments.js';
import { projectsRouter } from './projects.js';
import { aiRouter } from './ai.js';
import { recurringRouter } from './recurring.js';
import { accountRouter, feedbackRouter } from './account.js';

export const router = Router();

// --- Global Middleware ---
// Enforce Supabase auth token verification across all /api endpoints
router.use(authenticate);
router.use('/account', feedbackRouter);

const json1mb = express.json({ limit: '1mb' });
const json10mb = express.json({ limit: '10mb' });

router.use((req, res, next) => {
  if (
    req.method === 'POST' &&
    (req.path === '/ai/quick-task' || req.path === '/account/restore')
  ) {
    return json10mb(req, res, next);
  }
  return json1mb(req, res, next);
});
router.use(express.urlencoded({ extended: true, limit: '1mb' }));

// --- Sub-routers ---
router.use('/tasks', tasksRouter);
router.use('/tags', tagsRouter);
router.use('/notifications', notificationsRouter);
router.use('/attachments', attachmentsRouter);
router.use('/projects', projectsRouter);
router.use('/ai', aiMinuteLimiter, aiHourlyLimiter, aiRouter);
router.use('/recurring-tasks', recurringRouter);
router.use('/account', accountRouter);


