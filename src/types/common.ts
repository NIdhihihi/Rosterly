import { z } from 'zod';

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Month range 2020-01 … 2035-12 (A-21). */
const MONTH_MIN = '2020-01';
const MONTH_MAX = '2035-12';

function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parts = value.split('-');
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return false;
  const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export const UuidSchema = z.string().uuid();

/**
 * Safe resource id: accepts readable seed ids (for example `brand-novaskin`)
 * and UUID strings. Rejects empty values, spaces and path separators.
 */
export const IdSchema = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/, 'id must be a safe id or a UUID');

export const MonthSchema = z
  .string()
  .regex(MONTH_PATTERN, 'month must be YYYY-MM')
  .refine((value) => value >= MONTH_MIN && value <= MONTH_MAX, 'month out of range');

export const DateSchema = z.string().refine(isRealDate, 'date must be a valid YYYY-MM-DD');

export const WeekdaySchema = z.number().int().min(1).max(7);

export const AllocationSchema = z.number().int().min(1).max(100);

export const MinStaffSchema = z.number().int().min(0).max(100);

export const QuotaSchema = z.number().int().min(0).max(7);

export const NameSchema = z.string().trim().min(1).max(120);

export const CodeSchema = z.string().trim().min(1).max(30);

export const ReasonSchema = z.string().max(500);

export const NotesSchema = z.string().max(2000);

export const TimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'time must be HH:MM');

export const CursorSchema = z.string().min(1).max(512);

export const SortSchema = z.string().min(1).max(64);

export const UuidParamSchema = z.object({ id: UuidSchema }).strict();

export const IdParamSchema = z.object({ id: IdSchema }).strict();

export const MonthParamSchema = z.object({ month: MonthSchema }).strict();

/** Strict object schema; unknown keys are rejected. */
export function strictObject<T extends z.ZodRawShape>(shape: T) {
  return z.object(shape).strict();
}

export type Month = z.infer<typeof MonthSchema>;
export type DateStr = z.infer<typeof DateSchema>;
export type Uuid = z.infer<typeof UuidSchema>;
export type Id = z.infer<typeof IdSchema>;
