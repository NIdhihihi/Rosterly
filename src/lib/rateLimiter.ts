import { createHash } from 'node:crypto';
import {
  incrementBucket,
  latestBucket,
  setCooldown,
  type RateLimitRow,
} from '@/repositories/rateLimitRepository';
import { logger as defaultLogger, type Logger } from './logger';
import type { AppEnv } from './env';

export type RateLimitBucket = 'heavy' | 'mutate' | 'read' | 'reset';

export const RATE_LIMIT_RULES: Record<RateLimitBucket, { limit: number; windowMs: number }> = {
  heavy: { limit: 20, windowMs: 60_000 },
  mutate: { limit: 120, windowMs: 60_000 },
  read: { limit: 300, windowMs: 60_000 },
  reset: { limit: 5, windowMs: 15 * 60_000 },
};

export const RESET_COOLDOWN_MS = 60_000;

export interface RateLimitStore {
  increment(key: string, windowStart: Date, staleBefore: Date): Promise<number>;
  latest(key: string): Promise<RateLimitRow | null>;
  setCooldown(key: string, at: Date): Promise<void>;
}

export const prismaRateLimitStore: RateLimitStore = {
  increment: incrementBucket,
  latest: latestBucket,
  setCooldown,
};

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export function hashLimitKey(ip: string, bucket: string): string {
  return createHash('sha256').update(`${ip}:${bucket}`).digest('hex');
}

const COOLDOWN_KEY = hashLimitKey('global', 'reset-cooldown');

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (!forwarded) return 'unknown';
  const first = forwarded.split(',')[0]?.trim() ?? '';
  return first.length > 0 ? first : 'unknown';
}

export interface RateLimitOptions {
  bucket: RateLimitBucket;
  ip: string;
  store?: RateLimitStore;
  appEnv?: AppEnv;
  now?: number;
  log?: Logger;
  /** Test-only switch: force the limiter on when APP_ENV is test. */
  forceEnabled?: boolean;
}

/** Check a fixed-window rate limit. Fails open when the store is unavailable. */
export async function checkRateLimit(options: RateLimitOptions): Promise<RateLimitResult> {
  const appEnv = options.appEnv ?? (process.env.APP_ENV as AppEnv | undefined) ?? 'local';
  if (appEnv === 'test' && !options.forceEnabled) {
    return { allowed: true, retryAfterSeconds: 0 };
  }

  const store = options.store ?? prismaRateLimitStore;
  const log = options.log ?? defaultLogger;
  const now = options.now ?? Date.now();
  const rule = RATE_LIMIT_RULES[options.bucket];

  try {
    if (options.bucket === 'reset') {
      const cooldown = await store.latest(COOLDOWN_KEY);
      if (cooldown) {
        const elapsed = now - cooldown.windowStart.getTime();
        if (elapsed >= 0 && elapsed < RESET_COOLDOWN_MS) {
          return {
            allowed: false,
            retryAfterSeconds: Math.max(1, Math.ceil((RESET_COOLDOWN_MS - elapsed) / 1000)),
          };
        }
      }
    }

    const windowStart = Math.floor(now / rule.windowMs) * rule.windowMs;
    const key = hashLimitKey(options.ip, options.bucket);
    const staleBefore = new Date(windowStart - rule.windowMs * 4);
    const count = await store.increment(key, new Date(windowStart), staleBefore);

    if (count > rule.limit) {
      const remainingMs = windowStart + rule.windowMs - now;
      return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil(remainingMs / 1000)) };
    }
    return { allowed: true, retryAfterSeconds: 0 };
  } catch (error) {
    // Fail open: the demo must stay usable if the rate-limit table is down.
    log.error('Rate limiter storage failed; allowing request', {
      bucket: options.bucket,
      error: error instanceof Error ? error : String(error),
    });
    return { allowed: true, retryAfterSeconds: 0 };
  }
}

/** Start the 60 s global cooldown after a successful demo reset. */
export async function recordResetSuccess(
  store: RateLimitStore = prismaRateLimitStore,
  now: number = Date.now(),
): Promise<void> {
  try {
    await store.setCooldown(COOLDOWN_KEY, new Date(now));
  } catch (error) {
    defaultLogger.error('Failed to record reset cooldown', {
      error: error instanceof Error ? error : String(error),
    });
  }
}
