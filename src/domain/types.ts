// Pure domain types. No I/O, no Prisma, no React, no clock.

export type DateStr = string; // YYYY-MM-DD
export type MonthStr = string; // YYYY-MM

export type DayStatus =
  | 'WORKING'
  | 'WEEKLY_OFF'
  | 'PUBLIC_HOLIDAY'
  | 'LEAVE'
  | 'COMP_OFF'
  | 'UNAVAILABLE'
  | 'NON_OPERATING';

export type Origin = 'INPUT_LOCKED' | 'GENERATED' | 'MANUAL';
export type CoverOrigin = 'GENERATED' | 'MANUAL';
export type WeeklyOffPolicy = 'FIXED_DAYS' | 'FLEXIBLE';
export type HolidayBehaviour = 'OPERATES' | 'CLOSED';
export type OverrideScope = 'DATE' | 'WEEKDAY';
export type AvailabilityStatus = 'REQUESTED' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export const CONFLICT_CODES = [
  'NO_COVERAGE',
  'BELOW_MINIMUM',
  'UNSTAFFED_PROCESS',
  'INFEASIBLE_REQUIREMENT',
  'OVERLAPPING_ASSIGNMENT',
  'WEEKLY_OFF_QUOTA_VIOLATION',
  'CROSS_BRAND_GAP',
  'COVER_NOT_REQUIRED',
  'PREFERENCE_VIOLATED',
  'SINGLE_POINT_OF_FAILURE',
] as const;
export type ConflictCode = (typeof CONFLICT_CODES)[number];

export type Severity = 'ERROR' | 'WARNING' | 'INFO';

export type CoverageStatus = 'NOT_REQUIRED' | 'GAP' | 'AT_MINIMUM' | 'COVERED';

export const SUGGESTION_TYPES = [
  'BACKUP_COVER',
  'SHIFT_WEEKLY_OFF',
  'ADD_ASSIGNMENT',
  'MANUAL_ESCALATION',
] as const;
export type SuggestionType = (typeof SUGGESTION_TYPES)[number];

export type GenerationMode = 'FULL' | 'PRESERVE_MANUAL' | 'REPAIR_WINDOW';

export type ResourceModel = 'UNSTAFFED' | 'SINGLE_RESOURCE' | 'MULTI_RESOURCE';

export type ImpactVerdict = 'MAINTAINED' | 'DEGRADED' | 'BREACHED';

export type CauseType =
  'WEEKLY_OFF' | 'LEAVE' | 'COMP_OFF' | 'UNAVAILABLE' | 'NOT_ASSIGNED' | 'NON_OPERATING';

export interface Settings {
  weekStartsOn: number;
  timezone: string;
  defaultWeeklyOffsPerWeek: number;
  nonOperatingWeekdaysCountTowardWeeklyOff: boolean;
  generatorUsesBackupCover: boolean;
  defaultCoverAllocationPercent: number;
  maxRepairIterations: number;
  suggestionsPerConflict: number;
  autoRepairOnInputChange: boolean;
}

export interface Employee {
  id: string;
  fullName: string;
  employeeCode: string;
  podId: string | null;
  isActive: boolean;
  weeklyOffPolicy: WeeklyOffPolicy;
  fixedWeeklyOffWeekdays: number[];
  weeklyOffsPerWeek: number | null;
  preferredWeeklyOffWeekdays: number[];
}

export interface Pod {
  id: string;
  name: string;
  leadEmployeeId: string | null;
  isActive: boolean;
}

export interface ProcessType {
  id: string;
  name: string;
  isActive: boolean;
}

export interface Brand {
  id: string;
  name: string;
  isActive: boolean;
  notes?: string | null;
}

export interface CalendarProfileDay {
  weekday: number;
  operates: boolean;
}

export interface CalendarProfile {
  id: string;
  name: string;
  holidayBehaviour: HolidayBehaviour;
  days: CalendarProfileDay[];
}

export interface Process {
  id: string;
  brandId: string;
  processTypeId: string;
  name: string;
  calendarProfileId: string;
  minStaffDefault: number;
  shiftStart: string | null;
  shiftEnd: string | null;
  isActive: boolean;
}

export interface RequirementOverride {
  id: string;
  processId: string;
  scope: OverrideScope;
  date: DateStr | null;
  weekday: number | null;
  operates: boolean | null;
  minStaff: number | null;
  reason?: string | null;
}

export interface Assignment {
  id: string;
  employeeId: string;
  processId: string;
  allocationPercent: number;
  isBackupOnly: boolean;
}

export interface Holiday {
  date: DateStr;
  name: string;
}

export interface Leave {
  id: string;
  employeeId: string;
  startDate: DateStr;
  endDate: DateStr;
  status: AvailabilityStatus;
  reason?: string | null;
}

export interface CompOff {
  id: string;
  employeeId: string;
  date: DateStr;
  status: AvailabilityStatus;
  reason?: string | null;
}

export interface Unavailability {
  id: string;
  employeeId: string;
  date: DateStr;
  reason?: string | null;
}

export interface EngineConfig {
  settings: Settings;
  employees: Employee[];
  pods: Pod[];
  processTypes: ProcessType[];
  brands: Brand[];
  processes: Process[];
  calendarProfiles: CalendarProfile[];
  overrides: RequirementOverride[];
  assignments: Assignment[];
  holidays: Holiday[];
}

export interface EngineInputs {
  leaves: Leave[];
  compOffs: CompOff[];
  unavailability: Unavailability[];
}

export interface EffectiveRequirement {
  processId: string;
  brandId: string;
  date: DateStr;
  operates: boolean;
  requiredStaff: number;
}

export interface LockedEntry {
  employeeId: string;
  date: DateStr;
  status: DayStatus;
  origin: 'INPUT_LOCKED';
}

export interface RosterEntry {
  employeeId: string;
  date: DateStr;
  status: DayStatus;
  origin: Origin;
}

export interface CoverAssignment {
  id?: string;
  processId: string;
  employeeId: string;
  date: DateStr;
  allocationPercent: number;
  origin: CoverOrigin;
}

export interface RosterState {
  month: MonthStr;
  entries: RosterEntry[];
  covers: CoverAssignment[];
}

export interface CoverageCell {
  processId: string;
  brandId: string;
  date: DateStr;
  required: number;
  available: number;
  status: CoverageStatus;
  availableEmployeeIds: string[];
}

export interface BrandDay {
  brandId: string;
  date: DateStr;
  status: CoverageStatus;
}

export interface CoverageMatrix {
  cells: CoverageCell[];
  brandDays: BrandDay[];
}

export interface ConflictScope {
  date?: DateStr;
  processId?: string;
  brandId?: string;
  employeeId?: string;
  podId?: string;
  brandIds?: string[];
}

export interface Cause {
  type: CauseType;
  employeeId?: string;
}

export interface SuggestionRequest {
  method: 'POST' | 'PATCH' | 'DELETE';
  path: string;
  body?: Record<string, unknown>;
}

export interface SuggestionDelta {
  added: { errors: number; warnings: number };
  removed: { errors: number; warnings: number };
  unchanged: number;
}

export interface Suggestion {
  type: SuggestionType;
  summaryKey: string;
  summaryParams: Record<string, string | number>;
  request: SuggestionRequest | null;
  delta?: SuggestionDelta;
}

export interface Conflict {
  id: string;
  code: ConflictCode;
  severity: Severity;
  isRollup: boolean;
  scope: ConflictScope;
  requirementRef: string;
  causes: Cause[];
  explanationKey: string;
  explanationParams: Record<string, string | number>;
  explanation: string;
  suggestions: Suggestion[];
}

export interface ValidationScope {
  dates?: DateStr[];
  employeeIds?: string[];
  processIds?: string[];
}

export interface GenerateWindow {
  from: DateStr;
  to: DateStr;
  employeeIds?: string[];
}

export interface GenerateOptions {
  month: MonthStr;
  mode: GenerationMode;
  window?: GenerateWindow;
  existing?: RosterState;
}

export interface GenerationSummary {
  entries: number;
  covers: number;
  errors: number;
  warnings: number;
  info: number;
  iterations: number;
  mode: string;
}

export interface GenerationResult {
  roster: RosterState;
  conflicts: Conflict[];
  coverage: CoverageMatrix;
  summary: GenerationSummary;
}

export interface ImpactReason {
  processId: string;
  date: DateStr;
  before: CoverageStatus;
  after: CoverageStatus;
}

export interface BrandVerdict {
  brandId: string;
  brandName: string;
  verdict: ImpactVerdict;
  reasons: ImpactReason[];
}

export interface CrossBrandImpact {
  date: DateStr;
  employeeId: string;
  brandIds: string[];
}

export interface ImpactReport {
  added: Conflict[];
  removed: Conflict[];
  unchangedCount: number;
  perBrandVerdicts: BrandVerdict[];
  crossBrand: CrossBrandImpact[];
}

export interface ResourceModelResult {
  brandId: string;
  model: ResourceModel;
  regularEmployeeIds: string[];
}
