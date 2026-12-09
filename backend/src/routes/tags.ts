import { Router } from 'express';
import type { Request, Response, NextFunction } from 'express';
import type { AuthRequest } from '../types/index.js';
import { validateUuidParam } from '../middleware/validate.js';
import { getTags, createTag, updateTag, deleteTag } from '../controllers/tag.controller.js';

type AuthHandler = (req: AuthRequest, res: Response, next: NextFunction) => Promise<void>;
const h = (fn: AuthHandler) => (req: Request, res: Response, next: NextFunction) =>
  fn(req as AuthRequest, res, next);

export const tagsRouter = Router();

tagsRouter.get('/',     h(getTags));
tagsRouter.post('/',    h(createTag));
tagsRouter.patch('/:id',  validateUuidParam('id'), h(updateTag));
tagsRouter.delete('/:id', validateUuidParam('id'), h(deleteTag));
