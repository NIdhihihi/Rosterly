import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ENV_KEYS, EnvValidationError, envWarnings, parseEnv } from '@/lib/env';

function validEnv(overrides: Record<string, string | undefined> = {}) {
  return {
    APP_ENV: 'local',
    NEXT_PUBLIC_APP_URL: 'http://localhost:3000',
    DATABASE_URL: 'postgresql://user:pass@localhost:5432/app_dev',
    DIRECT_DATABASE_URL: 'postgresql://user:pass@localhost:5432/app_dev',
    LOG_LEVEL: 'info',
    SEED_DATASET: 'seed-dataset',
    DEMO_RESET_ENABLED: 'false',
    DEMO_RESET_TOKEN: '',
    ...overrides,
  };
}

function captureError(fn: () => unknown): EnvValidationError {
  try {
    fn();
  } catch (error) {
    if (error instanceof EnvValidationError) return error;
    throw error;
  }
  throw new Error('Expected EnvValidationError');
}

describe('TC-30 environment validation', () => {
  it('TC-30 accepts a complete valid environment and applies defaults', () => {
    const env = parseEnv(validEnv({ LOG_LEVEL: undefined, SEED_DATASET: undefined }));
    expect(env.APP_ENV).toBe('local');
    expect(env.LOG_LEVEL).toBe('info');
    expect(env.SEED_DATASET).toBe('seed-dataset');
    expect(env.DEMO_RESET_ENABLED).toBe(false);
    expect(env.TEST_DATABASE_URL).toBeUndefined();
  });

  it('TC-30 rejects missing variables and names the variable without printing values', () => {
    const error = captureError(() =>
      parseEnv(validEnv({ DATABASE_URL: undefined, NEXT_PUBLIC_APP_URL: 'not a url' })),
    );
    const variables = error.issues.map((issue) => issue.variable);
    expect(variables).toContain('DATABASE_URL');
    expect(variables).toContain('NEXT_PUBLIC_APP_URL');
    expect(error.message).not.toContain('not a url');
  });

  it('TC-30 rejects LOG_LEVEL=debug in production', () => {
    const error = captureError(() =>
      parseEnv(validEnv({ APP_ENV: 'production', LOG_LEVEL: 'debug' })),
    );
    expect(error.issues).toContainEqual({
      variable: 'LOG_LEVEL',
      message: 'debug is not allowed when APP_ENV is production',
    });
  });

  it('TC-30 requires a token of at least 32 characters when reset is enabled', () => {
    const missing = captureError(() =>
      parseEnv(validEnv({ DEMO_RESET_ENABLED: 'true', DEMO_RESET_TOKEN: '' })),
    );
    expect(missing.issues.map((issue) => issue.variable)).toContain('DEMO_RESET_TOKEN');

    const short = captureError(() =>
      parseEnv(validEnv({ DEMO_RESET_ENABLED: 'true', DEMO_RESET_TOKEN: 'short-token' })),
    );
    expect(short.issues.map((issue) => issue.variable)).toContain('DEMO_RESET_TOKEN');

    const ok = parseEnv(validEnv({ DEMO_RESET_ENABLED: 'true', DEMO_RESET_TOKEN: 'a'.repeat(32) }));
    expect(ok.DEMO_RESET_ENABLED).toBe(true);
  });

  it('TC-30 rejects TEST_DATABASE_URL equal to DATABASE_URL or without _test suffix', () => {
    const same = captureError(() =>
      parseEnv(
        validEnv({
          APP_ENV: 'test',
          TEST_DATABASE_URL: 'postgresql://user:pass@localhost:5432/app_dev',
        }),
      ),
    );
    expect(same.issues.map((issue) => issue.variable)).toContain('TEST_DATABASE_URL');

    const noSuffix = captureError(() =>
      parseEnv(
        validEnv({
          APP_ENV: 'test',
          TEST_DATABASE_URL: 'postgresql://user:pass@localhost:5432/app_dev_test_other',
        }),
      ),
    );
    expect(noSuffix.issues.map((issue) => issue.variable)).toContain('TEST_DATABASE_URL');

    const valid = parseEnv(
      validEnv({
        APP_ENV: 'test',
        TEST_DATABASE_URL: 'postgresql://user:pass@localhost:5432/app_test',
      }),
    );
    expect(valid.TEST_DATABASE_URL).toBe('postgresql://user:pass@localhost:5432/app_test');
  });

  it('TC-30 requires TEST_DATABASE_URL when APP_ENV is test and forbids it in production', () => {
    const missing = captureError(() => parseEnv(validEnv({ APP_ENV: 'test' })));
    expect(missing.issues.map((issue) => issue.variable)).toContain('TEST_DATABASE_URL');

    const prod = captureError(() =>
      parseEnv(
        validEnv({
          APP_ENV: 'production',
          TEST_DATABASE_URL: 'postgresql://user:pass@localhost:5432/app_test',
        }),
      ),
    );
    expect(prod.issues.map((issue) => issue.variable)).toContain('TEST_DATABASE_URL');
  });

  it('TC-30 warns when reset is enabled in production', () => {
    const env = parseEnv(
      validEnv({
        APP_ENV: 'production',
        DEMO_RESET_ENABLED: 'true',
        DEMO_RESET_TOKEN: 'b'.repeat(48),
      }),
    );
    expect(envWarnings(env)).toContain('DEMO_RESET_ENABLED is true in production');
  });

  it('TC-30 .env.example lists every variable and has no real secret values', () => {
    const examplePath = fileURLToPath(new URL('../../.env.example', import.meta.url));
    const content = readFileSync(examplePath, 'utf8');
    const keys = content
      .split(/\r?\n/)
      .map((line) => line.match(/^([A-Z0-9_]+)=/)?.[1])
      .filter((key): key is string => Boolean(key));

    expect(keys.sort()).toEqual([...ENV_KEYS].sort());

    const values = Object.fromEntries(
      content
        .split(/\r?\n/)
        .map((line) => line.match(/^([A-Z0-9_]+)=(.*)$/))
        .filter((match): match is RegExpMatchArray => Boolean(match))
        .map((match) => [match[1]!, match[2]!]),
    );
    expect(values.DEMO_RESET_TOKEN).toBe('');
    expect(values.DATABASE_URL).toContain('USER:PASSWORD');
    expect(values.DIRECT_DATABASE_URL).toContain('USER:PASSWORD');
    for (const value of Object.values(values)) {
      expect(value).not.toMatch(/[a-f0-9]{48}/);
    }
  });
});
