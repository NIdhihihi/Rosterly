import type { z } from 'zod';
import { AppError } from './errors';

/** Parse input with a Zod schema and throw the standard 400 validation error. */
export function parseInput<T extends z.ZodType>(schema: T, value: unknown): z.infer<T> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new AppError('VALIDATION_ERROR', 'Invalid input.', {
      details: result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
  }
  return result.data as z.infer<T>;
}

/** Throw 400 when a path id does not match the safe id pattern. */
export function parseIdParam(id: string, label = 'id'): string {
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(id)) {
    throw new AppError('VALIDATION_ERROR', `${label} must be a safe id or a UUID.`);
  }
  return id;
}
