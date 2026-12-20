import { z } from 'zod';
import { AllocationSchema, DateSchema, IdSchema, MonthSchema, strictObject } from './common';

export const GenerationModeSchema = z.enum(['FULL', 'PRESERVE_MANUAL', 'REPAIR_WINDOW']);
export const EntryEditStatusSchema = z.enum(['WORKING', 'WEEKLY_OFF']);
export const SeveritySchema = z.enum(['ERROR', 'WARNING', 'INFO']);

export const GenerateWindowSchema = strictObject({
  from: DateSchema,
  to: DateSchema,
  employeeIds: z.array(IdSchema).max(500).optional(),
});

export const GenerateSchema = strictObject({
  month: MonthSchema,
  mode: GenerationModeSchema,
  window: GenerateWindowSchema.optional(),
  expectedRevision: z.number().int().min(1).optional(),
});

export const ExpectedRevisionSchema = z.object({
  expectedRevision: z.number().int().min(1),
});

export const EntryChangeSchema = strictObject({
  employeeId: IdSchema,
  date: DateSchema,
  status: EntryEditStatusSchema,
});

export const EntriesPatchSchema = strictObject({
  expectedRevision: z.number().int().min(1),
  changes: z.array(EntryChangeSchema).min(1).max(500),
});

export const CoverCreateSchema = strictObject({
  expectedRevision: z.number().int().min(1),
  processId: IdSchema,
  employeeId: IdSchema,
  date: DateSchema,
  allocationPercent: AllocationSchema.optional(),
});

export const EmptyObjectSchema = strictObject({});

export const IMPACT_CHANGE_TYPES = [
  'LEAVE_ADD',
  'LEAVE_UPDATE',
  'LEAVE_REMOVE',
  'COMP_OFF_ADD',
  'COMP_OFF_UPDATE',
  'COMP_OFF_REMOVE',
  'UNAVAILABILITY_ADD',
  'UNAVAILABILITY_REMOVE',
  'EMPLOYEE_DEACTIVATE',
  'ASSIGNMENT_ADD',
  'ASSIGNMENT_UPDATE',
  'ASSIGNMENT_REMOVE',
  'REQUIREMENT_OVERRIDE_ADD',
  'REQUIREMENT_OVERRIDE_REMOVE',
  'CALENDAR_PROFILE_UPDATE',
  'HOLIDAY_ADD',
  'HOLIDAY_REMOVE',
] as const;

export type ImpactChangeType = (typeof IMPACT_CHANGE_TYPES)[number];

export const ImpactChangeTypeSchema = z.enum(IMPACT_CHANGE_TYPES);

export const ImpactPreviewSchema = strictObject({
  month: MonthSchema,
  change: strictObject({
    type: ImpactChangeTypeSchema,
    payload: z.record(z.string(), z.unknown()),
  }),
});

export const ExportQuerySchema = strictObject({
  type: z.enum(['roster', 'conflicts']),
  format: z.literal('csv'),
});

export const DemoResetSchema = strictObject({
  dataset: z.string().min(1).max(64).optional(),
});
