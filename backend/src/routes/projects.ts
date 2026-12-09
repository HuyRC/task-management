import { Router } from 'express';
import { validate, validateUuidParam } from '../middleware/validate.js';
import { createProjectSchema, updateProjectSchema } from '../schemas/project.schema.js';
import {
  getProjects,
  getProjectById,
  createProject,
  updateProject,
  deleteProject,
} from '../controllers/project.controller.js';
import type { AuthRequest } from '../types/index.js';
import type { Request, Response, NextFunction } from 'express';

const router = Router();

type AuthHandler = (req: AuthRequest, res: Response, next: NextFunction) => Promise<void>;
const h = (fn: AuthHandler) => (req: Request, res: Response, next: NextFunction) =>
  fn(req as AuthRequest, res, next);

router.get('/',        h(getProjects));
router.get('/:id',     validateUuidParam('id'), h(getProjectById));
router.post('/',       validate(createProjectSchema), h(createProject));
router.patch('/:id',   validateUuidParam('id'), validate(updateProjectSchema), h(updateProject));
router.delete('/:id',  validateUuidParam('id'), h(deleteProject));

export { router as projectsRouter };
