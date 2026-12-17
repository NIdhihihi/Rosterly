import { z } from 'zod';

export const APP_ENVS = ['local', 'preview', 'production', 'test'] as const;
export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const;

export type AppEnv = (typeof APP_ENVS)[number];
export type LogLevel = (typeof LOG_LEVELS)[number];

export const ENV_KEYS = [
  'APP_ENV',
  'NEXT_PUBLIC_APP_URL',
  'DATABASE_URL',
  'DIRECT_DATABASE_URL',
  'TEST_DATABASE_URL',
  'LOG_LEVEL',
  'SEED_DATASET',
  'DEMO_RESET_ENABLED',
  'DEMO_RESET_TOKEN',
] as const;

export interface Env {
  APP_ENV: AppEnv;
  NEXT_PUBLIC_APP_URL: string;
  DATABASE_URL: string;
  DIRECT_DATABASE_URL: string;
  TEST_DATABASE_URL: string | undefined;
  LOG_LEVEL: LogLevel;
  SEED_DATASET: string;
  DEMO_RESET_ENABLED: boolean;
  DEMO_RESET_TOKEN: string | undefined;
}

export interface EnvIssue {
  variable: string;
  message: string;
}

export class EnvValidationError extends Error {
  readonly issues: EnvIssue[];

  constructor(issues: EnvIssue[]) {
    const summary = issues.map((issue) => `${issue.variable}: ${issue.message}`).join('; ');
    super(`Invalid environment configuration: ${summary}`);
    this.name = 'EnvValidationError';
    this.issues = issues;
  }
}

const postgresUrl = z
  .string()
  .min(1, 'is required')
  .superRefine((value, ctx) => {
    let parsed: URL;
    try {
      parsed = new URL(value);
    } catch {
      ctx.addIssue({ code: 'custom', message: 'must be a valid URL' });
      return;
    }
    if (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:') {
      ctx.addIssue({ code: 'custom', message: 'must use the postgresql:// scheme' });
    }
    if (parsed.pathname.replace(/^\//, '').length === 0) {
      ctx.addIssue({ code: 'custom', message: 'must include a database name' });
    }
  });

const publicUrl = z
  .string()
  .min(1, 'is required')
  .superRefine((value, ctx) => {
    let parsed: URL;
    try {
      parsed = new URL(value);
    } catch {
      ctx.addIssue({ code: 'custom', message: 'must be a valid URL' });
      return;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      ctx.addIssue({ code: 'custom', message: 'must use http or https' });
    }
  });

function databaseName(connectionString: string): string {
  try {
    return new URL(connectionString).pathname.replace(/^\//, '');
  } catch {
    return '';
  }
}

const rawEnvSchema = z.object({
  APP_ENV: z.enum(APP_ENVS, {
    error: 'must be one of local, preview, production or test',
  }),
  NEXT_PUBLIC_APP_URL: publicUrl,
  DATABASE_URL: postgresUrl,
  DIRECT_DATABASE_URL: postgresUrl,
  TEST_DATABASE_URL: z
    .string()
    .optional()
    .transform((value) => (value && value.trim().length > 0 ? value : undefined)),
  LOG_LEVEL: z
    .enum(LOG_LEVELS, { error: 'must be one of debug, info, warn or error' })
    .default('info'),
  SEED_DATASET: z
    .string()
    .regex(/^[a-z0-9][a-z0-9-]{0,63}$/, 'must be a lowercase dataset name')
    .default('seed-dataset'),
  DEMO_RESET_ENABLED: z
    .enum(['true', 'false'], { error: 'must be true or false' })
    .default('false')
    .transform((value) => value === 'true'),
  DEMO_RESET_TOKEN: z
    .string()
    .optional()
    .transform((value) => (value && value.trim().length > 0 ? value : undefined)),
});

function pickRawEnv(raw: Record<string, string | undefined>): Record<string, string | undefined> {
  const picked: Record<string, string | undefined> = {};
  for (const key of ENV_KEYS) {
    picked[key] = raw[key];
  }
  return picked;
}

/** Parse and validate an env map. Messages name the variable and never print values. */
export function parseEnv(raw: Record<string, string | undefined>): Env {
  const result = rawEnvSchema.safeParse(pickRawEnv(raw));
  const issues: EnvIssue[] = [];

  if (!result.success) {
    for (const issue of result.error.issues) {
      issues.push({
        variable: issue.path.join('.') || 'env',
        message: issue.message,
      });
    }
  }

  // Cross-field checks run on strings so a broken field does not hide other issues.
  const appEnv = raw.APP_ENV;
  const logLevel = raw.LOG_LEVEL ?? 'info';
  const resetEnabled = raw.DEMO_RESET_ENABLED === 'true';
  const token = raw.DEMO_RESET_TOKEN?.trim() ?? '';
  const testUrl = raw.TEST_DATABASE_URL?.trim() ?? '';
  const databaseUrl = raw.DATABASE_URL ?? '';

  if (appEnv === 'production' && logLevel === 'debug') {
    issues.push({
      variable: 'LOG_LEVEL',
      message: 'debug is not allowed when APP_ENV is production',
    });
  }
  if (resetEnabled && token.length < 32) {
    issues.push({
      variable: 'DEMO_RESET_TOKEN',
      message: 'must be at least 32 characters when DEMO_RESET_ENABLED is true',
    });
  }
  if (APP_ENVS.includes(appEnv as AppEnv)) {
    if (appEnv === 'test' && testUrl.length === 0) {
      issues.push({ variable: 'TEST_DATABASE_URL', message: 'is required when APP_ENV is test' });
    }
    if (appEnv === 'production' && testUrl.length > 0) {
      issues.push({
        variable: 'TEST_DATABASE_URL',
        message: 'must not be set when APP_ENV is production',
      });
    }
  }
  if (testUrl.length > 0) {
    if (testUrl === databaseUrl) {
      issues.push({
        variable: 'TEST_DATABASE_URL',
        message: 'must not equal DATABASE_URL',
      });
    }
    if (!databaseName(testUrl).endsWith('_test')) {
      issues.push({
        variable: 'TEST_DATABASE_URL',
        message: 'database name must end with _test',
      });
    }
  }

  if (issues.length > 0 || !result.success) {
    throw new EnvValidationError(
      issues.length > 0 ? issues : [{ variable: 'env', message: 'invalid' }],
    );
  }

  const parsed = result.data;
  return {
    APP_ENV: parsed.APP_ENV,
    NEXT_PUBLIC_APP_URL: parsed.NEXT_PUBLIC_APP_URL,
    DATABASE_URL: parsed.DATABASE_URL,
    DIRECT_DATABASE_URL: parsed.DIRECT_DATABASE_URL,
    TEST_DATABASE_URL: parsed.TEST_DATABASE_URL,
    LOG_LEVEL: parsed.LOG_LEVEL,
    SEED_DATASET: parsed.SEED_DATASET,
    DEMO_RESET_ENABLED: parsed.DEMO_RESET_ENABLED,
    DEMO_RESET_TOKEN: parsed.DEMO_RESET_TOKEN,
  };
}

/** Non-fatal startup warnings (never contain values). */
export function envWarnings(env: Env): string[] {
  const warnings: string[] = [];
  if (env.APP_ENV === 'production' && env.DEMO_RESET_ENABLED) {
    warnings.push('DEMO_RESET_ENABLED is true in production');
  }
  return warnings;
}

let cachedEnv: Env | null = null;

/** Validate process.env once and cache the result. */
export function getEnv(): Env {
  if (!cachedEnv) {
    cachedEnv = parseEnv(process.env);
  }
  return cachedEnv;
}

export function resetEnvCache(): void {
  cachedEnv = null;
}
