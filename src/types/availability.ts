import { z } from 'zod';
import { AvailabilityStatusSchema } from './config';
import { DateSchema, IdSchema, ReasonSchema, strictObject } from './common';

export const AVAILABILITY_RESOURCES = ['leaves', 'comp-offs', 'unavailability'] as const;

export type AvailabilityResource = (typeof AVAILABILITY_RESOURCES)[number];

export function isAvailabilityResource(value: string): value is AvailabilityResource {
  return (AVAILABILITY_RESOURCES as readonly string[]).includes(value);
}

function hasOneKey(value: object): boolean {
  return Object.keys(value).length > 0;
}

export { AvailabilityStatusSchema };

// ---------------------------------------------------------------------------
// Leaves
// ---------------------------------------------------------------------------

export const LeaveCreateSchema = strictObject({
  employeeId: IdSchema,
  startDate: DateSchema,
  endDate: DateSchema,
  status: AvailabilityStatusSchema.optional(),
  reason: ReasonSchema.nullable().optional(),
}).refine((value) => value.endDate >= value.startDate, 'endDate must be on or after startDate');

export const LeaveUpdateSchema = strictObject({
  employeeId: IdSchema.optional(),
  startDate: DateSchema.optional(),
  endDate: DateSchema.optional(),
  status: AvailabilityStatusSchema.optional(),
  reason: ReasonSchema.nullable().optional(),
}).refine(hasOneKey, 'at least one field is required');

// ---------------------------------------------------------------------------
// Comp-offs
// ---------------------------------------------------------------------------

export const CompOffCreateSchema = strictObject({
  employeeId: IdSchema,
  date: DateSchema,
  status: AvailabilityStatusSchema.optional(),
  reason: ReasonSchema.nullable().optional(),
});

export const CompOffUpdateSchema = strictObject({
  employeeId: IdSchema.optional(),
  date: DateSchema.optional(),
  status: AvailabilityStatusSchema.optional(),
  reason: ReasonSchema.nullable().optional(),
}).refine(hasOneKey, 'at least one field is required');

// ---------------------------------------------------------------------------
// Unavailability
// ---------------------------------------------------------------------------

export const UnavailabilityCreateSchema = strictObject({
  employeeId: IdSchema,
  date: DateSchema,
  reason: ReasonSchema.nullable().optional(),
});

export const UnavailabilityUpdateSchema = strictObject({
  employeeId: IdSchema.optional(),
  date: DateSchema.optional(),
  reason: ReasonSchema.nullable().optional(),
}).refine(hasOneKey, 'at least one field is required');

export const AvailabilityResourceSchema = z.enum(AVAILABILITY_RESOURCES);
