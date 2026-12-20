import { z } from 'zod';
import {
  AllocationSchema,
  CodeSchema,
  DateSchema,
  IdSchema,
  MinStaffSchema,
  NameSchema,
  NotesSchema,
  QuotaSchema,
  ReasonSchema,
  TimeSchema,
  WeekdaySchema,
  strictObject,
} from './common';

export const CONFIG_RESOURCES = [
  'pods',
  'employees',
  'brands',
  'process-types',
  'processes',
  'calendars',
  'requirement-overrides',
  'assignments',
  'holidays',
  'settings',
] as const;

export type ConfigResource = (typeof CONFIG_RESOURCES)[number];

export function isConfigResource(value: string): value is ConfigResource {
  return (CONFIG_RESOURCES as readonly string[]).includes(value);
}

export const WeeklyOffPolicySchema = z.enum(['FIXED_DAYS', 'FLEXIBLE']);
export const HolidayBehaviourSchema = z.enum(['OPERATES', 'CLOSED']);
export const OverrideScopeSchema = z.enum(['DATE', 'WEEKDAY']);
export const AvailabilityStatusSchema = z.enum(['REQUESTED', 'APPROVED', 'REJECTED', 'CANCELLED']);

const WeekdayListSchema = z
  .array(WeekdaySchema)
  .max(7)
  .refine((list) => new Set(list).size === list.length, 'weekdays must be unique');

function hasOneKey(value: object): boolean {
  return Object.keys(value).length > 0;
}

// ---------------------------------------------------------------------------
// Pods
// ---------------------------------------------------------------------------

export const PodCreateSchema = strictObject({
  name: NameSchema,
  leadEmployeeId: IdSchema.nullable().optional(),
  isActive: z.boolean().optional(),
});

export const PodUpdateSchema = strictObject({
  name: NameSchema.optional(),
  leadEmployeeId: IdSchema.nullable().optional(),
  isActive: z.boolean().optional(),
}).refine(hasOneKey, 'at least one field is required');

// ---------------------------------------------------------------------------
// Employees
// ---------------------------------------------------------------------------

export const EmployeeCreateSchema = strictObject({
  fullName: NameSchema,
  employeeCode: CodeSchema,
  podId: IdSchema.nullable().optional(),
  isActive: z.boolean().optional(),
  weeklyOffPolicy: WeeklyOffPolicySchema,
  fixedWeeklyOffWeekdays: WeekdayListSchema,
  weeklyOffsPerWeek: QuotaSchema.nullable().optional(),
  preferredWeeklyOffWeekdays: WeekdayListSchema,
}).refine(
  (value) => value.weeklyOffPolicy !== 'FIXED_DAYS' || value.fixedWeeklyOffWeekdays.length > 0,
  'fixedWeeklyOffWeekdays is required for FIXED_DAYS policy',
);

export const EmployeeUpdateSchema = strictObject({
  fullName: NameSchema.optional(),
  employeeCode: CodeSchema.optional(),
  podId: IdSchema.nullable().optional(),
  isActive: z.boolean().optional(),
  weeklyOffPolicy: WeeklyOffPolicySchema.optional(),
  fixedWeeklyOffWeekdays: WeekdayListSchema.optional(),
  weeklyOffsPerWeek: QuotaSchema.nullable().optional(),
  preferredWeeklyOffWeekdays: WeekdayListSchema.optional(),
}).refine(hasOneKey, 'at least one field is required');

// ---------------------------------------------------------------------------
// Brands and process types
// ---------------------------------------------------------------------------

export const BrandCreateSchema = strictObject({
  name: NameSchema,
  isActive: z.boolean().optional(),
  notes: NotesSchema.nullable().optional(),
});

export const BrandUpdateSchema = strictObject({
  name: NameSchema.optional(),
  isActive: z.boolean().optional(),
  notes: NotesSchema.nullable().optional(),
}).refine(hasOneKey, 'at least one field is required');

export const ProcessTypeCreateSchema = strictObject({
  name: NameSchema,
  isActive: z.boolean().optional(),
});

export const ProcessTypeUpdateSchema = strictObject({
  name: NameSchema.optional(),
  isActive: z.boolean().optional(),
}).refine(hasOneKey, 'at least one field is required');

// ---------------------------------------------------------------------------
// Processes
// ---------------------------------------------------------------------------

export const ProcessCreateSchema = strictObject({
  brandId: IdSchema,
  processTypeId: IdSchema,
  name: NameSchema,
  calendarProfileId: IdSchema,
  minStaffDefault: MinStaffSchema,
  shiftStart: TimeSchema.nullable().optional(),
  shiftEnd: TimeSchema.nullable().optional(),
  isActive: z.boolean().optional(),
}).refine((value) => {
  const start = value.shiftStart ?? null;
  const end = value.shiftEnd ?? null;
  if (start === null && end === null) return true;
  if (start === null || end === null) return false;
  return end > start;
}, 'shift times must be both empty or same-day with end after start');

export const ProcessUpdateSchema = strictObject({
  brandId: IdSchema.optional(),
  processTypeId: IdSchema.optional(),
  name: NameSchema.optional(),
  calendarProfileId: IdSchema.optional(),
  minStaffDefault: MinStaffSchema.optional(),
  shiftStart: TimeSchema.nullable().optional(),
  shiftEnd: TimeSchema.nullable().optional(),
  isActive: z.boolean().optional(),
}).refine(hasOneKey, 'at least one field is required');

// ---------------------------------------------------------------------------
// Calendars
// ---------------------------------------------------------------------------

export const CalendarDaySchema = strictObject({
  weekday: WeekdaySchema,
  operates: z.boolean(),
});

export const CalendarDaysSchema = z
  .array(CalendarDaySchema)
  .length(7, 'calendar must have exactly 7 days')
  .refine(
    (days) => new Set(days.map((day) => day.weekday)).size === 7,
    'calendar must cover weekdays 1..7 once each',
  );

export const CalendarCreateSchema = strictObject({
  name: NameSchema,
  holidayBehaviour: HolidayBehaviourSchema,
  days: CalendarDaysSchema,
});

export const CalendarUpdateSchema = strictObject({
  name: NameSchema.optional(),
  holidayBehaviour: HolidayBehaviourSchema.optional(),
  days: CalendarDaysSchema.optional(),
}).refine(hasOneKey, 'at least one field is required');

// ---------------------------------------------------------------------------
// Requirement overrides
// ---------------------------------------------------------------------------

export const RequirementOverrideCreateSchema = strictObject({
  processId: IdSchema,
  scope: OverrideScopeSchema,
  date: DateSchema.nullable().optional(),
  weekday: WeekdaySchema.nullable().optional(),
  operates: z.boolean().nullable().optional(),
  minStaff: MinStaffSchema.nullable().optional(),
  reason: ReasonSchema.nullable().optional(),
})
  .refine(
    (value) =>
      value.scope === 'DATE'
        ? value.date !== null && value.date !== undefined && value.weekday == null
        : value.weekday !== null && value.weekday !== undefined && value.date == null,
    'DATE overrides need date only; WEEKDAY overrides need weekday only',
  )
  .refine(
    (value) =>
      value.operates !== null && value.operates !== undefined
        ? true
        : value.minStaff !== null && value.minStaff !== undefined,
    'at least one of operates or minStaff is required',
  );

export const RequirementOverrideUpdateSchema = strictObject({
  processId: IdSchema.optional(),
  scope: OverrideScopeSchema.optional(),
  date: DateSchema.nullable().optional(),
  weekday: WeekdaySchema.nullable().optional(),
  operates: z.boolean().nullable().optional(),
  minStaff: MinStaffSchema.nullable().optional(),
  reason: ReasonSchema.nullable().optional(),
}).refine(hasOneKey, 'at least one field is required');

// ---------------------------------------------------------------------------
// Assignments and holidays
// ---------------------------------------------------------------------------

export const AssignmentCreateSchema = strictObject({
  employeeId: IdSchema,
  processId: IdSchema,
  allocationPercent: AllocationSchema,
  isBackupOnly: z.boolean().optional(),
});

export const AssignmentUpdateSchema = strictObject({
  employeeId: IdSchema.optional(),
  processId: IdSchema.optional(),
  allocationPercent: AllocationSchema.optional(),
  isBackupOnly: z.boolean().optional(),
}).refine(hasOneKey, 'at least one field is required');

export const HolidayCreateSchema = strictObject({
  date: DateSchema,
  name: NameSchema,
});

export const HolidayUpdateSchema = strictObject({
  name: NameSchema,
}).refine(hasOneKey, 'at least one field is required');

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export const SettingsSchema = strictObject({
  weekStartsOn: WeekdaySchema,
  timezone: z.string().trim().min(1).max(64),
  defaultWeeklyOffsPerWeek: QuotaSchema,
  nonOperatingWeekdaysCountTowardWeeklyOff: z.boolean(),
  generatorUsesBackupCover: z.boolean(),
  defaultCoverAllocationPercent: AllocationSchema,
  maxRepairIterations: z.number().int().min(0).max(1000),
  suggestionsPerConflict: z.number().int().min(0).max(20),
  autoRepairOnInputChange: z.boolean(),
});

export const SettingsPutSchema = SettingsSchema.partial()
  .strict()
  .refine(hasOneKey, 'at least one setting is required');

export const SETTING_KEYS = Object.keys(SettingsSchema.shape) as Array<
  keyof z.infer<typeof SettingsSchema>
>;

/** Settings that do not affect scheduling. All other settings touch every roster. */
export const NON_SCHEDULING_SETTINGS = ['timezone', 'suggestionsPerConflict'] as const;
