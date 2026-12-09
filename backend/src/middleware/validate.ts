import type { Request, Response, NextFunction } from 'express';
import { z, type ZodSchema } from 'zod';

export const uuidSchema = z.string().uuid();

export function validate(schema: ZodSchema) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      res.status(400).json({
        error: 'Validation failed',
        details: result.error.flatten().fieldErrors,
      });
      return;
    }

    req.body = result.data;
    next();
  };
}

/**
 * Validates `req.query` against a Zod schema before entering the controller.
 */
export function validateQuery(schema: ZodSchema) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.query);

    if (!result.success) {
      res.status(400).json({
        error: 'Invalid query parameters',
        code: 'INVALID_QUERY',
        details: result.error.flatten().fieldErrors,
      });
      return;
    }

    next();
  };
}

/**
 * Validates that a route parameter (e.g. `:id`) is a valid UUID before hitting the database.
 */
export function validateUuidParam(
  paramName = 'id',
  options?: { allowValues?: string[] }
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const value = req.params[paramName];
    if (typeof value === 'string' && options?.allowValues?.includes(value)) {
      next();
      return;
    }

    const result = uuidSchema.safeParse(value);

    if (!result.success) {
      res.status(400).json({
        error: `Invalid ${paramName} format`,
        code: 'INVALID_UUID',
      });
      return;
    }

    next();
  };
}
