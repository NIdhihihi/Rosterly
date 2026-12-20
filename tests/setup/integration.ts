import { describe, expect } from 'vitest';
import { resetEnvCache } from '@/lib/env';
import { getPrisma } from '@/repositories/prisma';
import { resetDemoData } from '@/services/demoResetService';
import { baseSettings } from '../fixtures/mini';
import { assertTestDatabase } from './db';

const testUrl = process.env.TEST_DATABASE_URL?.trim();

// Keep the limiter off for every integration test, even without a test database.
// `getEnv()` still fails closed when APP_ENV=test and TEST_DATABASE_URL is missing.
process.env.APP_ENV = 'test';

/** Connection string for the test DB that differs from TEST_DATABASE_URL, as env.ts requires. */
function appConnectionUrl(url: string): string {
  const parsed = new URL(url);
  parsed.searchParams.set('application_name', `rosterly_integration_${process.pid}`);
  return parsed.toString();
}

let enabled = false;
if (testUrl) {
  assertTestDatabase(testUrl, process.env.DATABASE_URL);
  enabled = true;
  const appUrl = appConnectionUrl(testUrl);
  process.env.TEST_DATABASE_URL = testUrl;
  process.env.DATABASE_URL = appUrl;
  process.env.DIRECT_DATABASE_URL = appUrl;
  process.env.NEXT_PUBLIC_APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
  process.env.LOG_LEVEL = 'error';
  process.env.SEED_DATASET = 'seed-dataset';
  process.env.DEMO_RESET_ENABLED = 'false';
  delete process.env.DEMO_RESET_TOKEN;
}
resetEnvCache();

/** True when TEST_DATABASE_URL is set and passes the guard in tests/setup/db.ts. */
export const dbTestsEnabled = enabled;

/** Suite wrapper: DB-backed tests skip cleanly when no test database is configured. */
export const describeDb = describe.skipIf(!dbTestsEnabled);

export const BASE_URL = 'http://localhost';
export const JSON_HEADERS = { 'content-type': 'application/json' };

/** Test-only Prisma client pointed at TEST_DATABASE_URL (never at DATABASE_URL). */
export function testPrisma() {
  if (!enabled) {
    throw new Error('No test database is configured');
  }
  return getPrisma();
}

const CLEAR_TABLES_SQL =
  'TRUNCATE TABLE "rate_limit_bucket", "cover_assignment", "roster_entry", "audit_entry", "roster", "unavailability", "comp_off", "leave", "requirement_override", "assignment", "process", "holiday", "calendar_profile_day", "calendar_profile", "brand", "process_type", "employee", "pod", "setting" CASCADE';

/** Delete all application rows and rate-limit rows in the test database only. */
export async function clearTestDatabase(): Promise<void> {
  await testPrisma().$executeRawUnsafe(CLEAR_TABLES_SQL);
}

/** Seed the full seed dataset through the demo reset service. */
export async function seedSeedDataset(): Promise<void> {
  if (!enabled) return;
  await testPrisma().rateLimitBucket.deleteMany();
  await resetDemoData('seed-dataset', 'seed-dataset');
}

export const MINIMAL_IDS = {
  brandMin: 'brand-min',
  brandOther: 'brand-other',
  processType: 'pt-min',
  calendar: 'cal-min',
  pod: 'pod-min',
  employeeA: 'emp-a',
  employeeB: 'emp-b',
  employeeC: 'emp-c',
  processMin: 'proc-min',
  processOther: 'proc-other',
  assignmentA: 'asg-a',
  assignmentB: 'asg-b',
  assignmentC: 'asg-c',
} as const;

/**
 * Small, fast config for roster tests: two brands on an all-days calendar,
 * one process per brand with min staff 1. emp-a is the only regular employee
 * on proc-min; emp-b is a backup-only candidate for the same process type;
 * emp-c is the regular employee on proc-other.
 */
export async function seedMinimalConfig(): Promise<void> {
  if (!enabled) return;
  await clearTestDatabase();
  const prisma = testPrisma();

  await Promise.all([
    prisma.setting.createMany({
      data: Object.entries(baseSettings).map(([key, value]) => ({
        key,
        value: JSON.stringify(value),
      })),
    }),
    prisma.processType.create({
      data: { id: MINIMAL_IDS.processType, name: 'Minimal Type', isActive: true },
    }),
    prisma.calendarProfile.create({
      data: {
        id: MINIMAL_IDS.calendar,
        name: 'Minimal Calendar',
        holidayBehaviour: 'OPERATES',
      },
    }),
    prisma.brand.createMany({
      data: [
        { id: MINIMAL_IDS.brandMin, name: 'Minimal Brand', isActive: true, notes: null },
        { id: MINIMAL_IDS.brandOther, name: 'Other Brand', isActive: true, notes: null },
      ],
    }),
    prisma.pod.create({
      data: { id: MINIMAL_IDS.pod, name: 'Minimal Pod', leadEmployee: null, isActive: true },
    }),
  ]);
  const employeeBase = {
    podId: MINIMAL_IDS.pod,
    isActive: true,
    weeklyOffPolicy: 'FLEXIBLE',
    fixedWeeklyOffWeekdays: '[]',
    weeklyOffsPerWeek: 0,
    preferredWeeklyOffWeekdays: '[]',
  };
  const processBase = {
    processType: MINIMAL_IDS.processType,
    processTypeId: MINIMAL_IDS.processType,
    calendarProfile: MINIMAL_IDS.calendar,
    calendarProfileId: MINIMAL_IDS.calendar,
    minStaffDefault: 1,
    shiftStart: '09:00',
    shiftEnd: '18:00',
    isActive: true,
  };
  await Promise.all([
    prisma.calendarProfileDay.createMany({
      data: Array.from({ length: 7 }, (_, index) => ({
        id: `${MINIMAL_IDS.calendar}-d${index + 1}`,
        calendarProfile: MINIMAL_IDS.calendar,
        weekday: index + 1,
        operates: true,
      })),
    }),
    prisma.employee.createMany({
      data: [
        { id: MINIMAL_IDS.employeeA, fullName: 'Alex One', employeeCode: 'EMP-A', ...employeeBase },
        {
          id: MINIMAL_IDS.employeeB,
          fullName: 'Blair Two',
          employeeCode: 'EMP-B',
          ...employeeBase,
        },
        {
          id: MINIMAL_IDS.employeeC,
          fullName: 'Casey Three',
          employeeCode: 'EMP-C',
          ...employeeBase,
        },
      ],
    }),
    prisma.process.createMany({
      data: [
        {
          id: MINIMAL_IDS.processMin,
          brand: MINIMAL_IDS.brandMin,
          brandId: MINIMAL_IDS.brandMin,
          name: 'Minimal Process',
          ...processBase,
        },
        {
          id: MINIMAL_IDS.processOther,
          brand: MINIMAL_IDS.brandOther,
          brandId: MINIMAL_IDS.brandOther,
          name: 'Other Process',
          ...processBase,
        },
      ],
    }),
  ]);
  await Promise.all([
    prisma.pod.update({
      where: { id: MINIMAL_IDS.pod },
      data: { leadEmployee: MINIMAL_IDS.employeeA },
    }),
    prisma.assignment.createMany({
      data: [
        {
          id: MINIMAL_IDS.assignmentA,
          employee: MINIMAL_IDS.employeeA,
          employeeId: MINIMAL_IDS.employeeA,
          process: MINIMAL_IDS.processMin,
          processId: MINIMAL_IDS.processMin,
          allocationPercent: 100,
          isBackupOnly: false,
        },
        {
          id: MINIMAL_IDS.assignmentB,
          employee: MINIMAL_IDS.employeeB,
          employeeId: MINIMAL_IDS.employeeB,
          process: MINIMAL_IDS.processMin,
          processId: MINIMAL_IDS.processMin,
          allocationPercent: 100,
          isBackupOnly: true,
        },
        {
          id: MINIMAL_IDS.assignmentC,
          employee: MINIMAL_IDS.employeeC,
          employeeId: MINIMAL_IDS.employeeC,
          process: MINIMAL_IDS.processOther,
          processId: MINIMAL_IDS.processOther,
          allocationPercent: 100,
          isBackupOnly: false,
        },
      ],
    }),
  ]);
}

/** Build a Request with a JSON body when one is given. */
export function jsonRequest(
  path: string,
  options: { method?: string; body?: unknown; headers?: Record<string, string> } = {},
): Request {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = { ...(options.headers ?? {}) };
  let body: string | undefined;
  if (options.body !== undefined) {
    body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
    if (!('content-type' in headers) && !('Content-Type' in headers)) {
      headers['content-type'] = 'application/json';
    }
  }
  return new Request(`${BASE_URL}${path}`, { method, headers, body });
}

/** Shape the dynamic route params expected by Next route handlers. */
export function params<T extends Record<string, string>>(value: T): { params: Promise<T> } {
  return { params: Promise.resolve(value) };
}

export async function readJson<T = Record<string, unknown>>(response: Response): Promise<T> {
  return (await response.json()) as T;
}

export interface ApiError {
  code: string;
  message: string;
  details?: unknown;
  requestId: string;
}

/** Assert the standard error shape and status; returns the error object. */
export async function expectApiError(
  response: Response,
  status: number,
  code: string,
): Promise<ApiError> {
  expect(response.status).toBe(status);
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  const requestId = response.headers.get('x-request-id');
  expect(requestId).toBeTruthy();
  const body = (await response.json()) as { error: ApiError };
  expect(Object.keys(body)).toEqual(['error']);
  expect(body.error.code).toBe(code);
  expect(typeof body.error.message).toBe('string');
  expect(body.error.message.length).toBeGreaterThan(0);
  expect(body.error.requestId).toBe(requestId);
  const text = JSON.stringify(body);
  expect(text).not.toContain('stack');
  expect(text).not.toContain(' at ');
  return body.error;
}

/** Clear the cached env after a test changes process.env values. */
export function resetEnvForTests(): void {
  resetEnvCache();
}

/** Change demo-reset env values for one test and clear the cached env. */
export function setDemoResetEnv(enabled: boolean, token?: string): void {
  process.env.DEMO_RESET_ENABLED = enabled ? 'true' : 'false';
  if (enabled && token) {
    process.env.DEMO_RESET_TOKEN = token;
  } else {
    delete process.env.DEMO_RESET_TOKEN;
  }
  resetEnvCache();
}
