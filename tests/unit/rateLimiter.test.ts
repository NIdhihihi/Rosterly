import { describe, expect, it, vi } from 'vitest';
import {
  checkRateLimit,
  getClientIp,
  hashLimitKey,
  recordResetSuccess,
  type RateLimitStore,
} from '@/lib/rateLimiter';
import { createLogger } from '@/lib/logger';

function makeStore(): RateLimitStore & {
  data: Map<string, { windowStart: Date; count: number }[]>;
} {
  const data = new Map<string, { windowStart: Date; count: number }[]>();
  return {
    data,
    async increment(key, windowStart, staleBefore) {
      const rows = (data.get(key) ?? []).filter((row) => row.windowStart >= staleBefore);
      const existing = rows.find((row) => row.windowStart.getTime() === windowStart.getTime());
      if (existing) {
        existing.count += 1;
      } else {
        rows.push({ windowStart, count: 1 });
      }
      data.set(key, rows);
      return existing ? existing.count : 1;
    },
    async latest(key) {
      const rows = data.get(key) ?? [];
      return rows.length > 0 ? rows[rows.length - 1]! : null;
    },
    async setCooldown(key, at) {
      data.set(key, [{ windowStart: at, count: 1 }]);
    },
  };
}

describe('SEC-04 and TC-49 rate limiter', () => {
  it('SEC-04 denies the 21st heavy call in a minute with Retry-After seconds', async () => {
    const store = makeStore();
    const now = Date.UTC(2026, 11, 16, 12, 0, 10);
    for (let i = 0; i < 20; i += 1) {
      const result = await checkRateLimit({
        bucket: 'heavy',
        ip: '203.0.113.7',
        store,
        appEnv: 'production',
        now,
      });
      expect(result.allowed).toBe(true);
    }
    const denied = await checkRateLimit({
      bucket: 'heavy',
      ip: '203.0.113.7',
      store,
      appEnv: 'production',
      now,
    });
    expect(denied.allowed).toBe(false);
    expect(denied.retryAfterSeconds).toBe(50);
  });

  it('SEC-04 stores only hashed keys, never the raw IP', async () => {
    const store = makeStore();
    await checkRateLimit({
      bucket: 'read',
      ip: '203.0.113.7',
      store,
      appEnv: 'production',
      now: Date.UTC(2026, 11, 16, 12, 0, 0),
    });
    const keys = [...store.data.keys()];
    expect(keys).toHaveLength(1);
    expect(keys[0]).toBe(hashLimitKey('203.0.113.7', 'read'));
    expect(keys[0]).not.toContain('203.0.113.7');
  });

  it('SEC-04 reset allows 5 attempts per 15 minutes and enforces the 60 s cooldown', async () => {
    const store = makeStore();
    const start = Date.UTC(2026, 11, 16, 12, 0, 0);
    for (let i = 0; i < 5; i += 1) {
      const result = await checkRateLimit({
        bucket: 'reset',
        ip: '198.51.100.4',
        store,
        appEnv: 'production',
        now: start,
      });
      expect(result.allowed).toBe(true);
    }
    const sixth = await checkRateLimit({
      bucket: 'reset',
      ip: '198.51.100.4',
      store,
      appEnv: 'production',
      now: start,
    });
    expect(sixth.allowed).toBe(false);
    expect(sixth.retryAfterSeconds).toBe(900);

    // A different IP is still blocked by the global cooldown after a success.
    await recordResetSuccess(store, start);
    const cooldown = await checkRateLimit({
      bucket: 'reset',
      ip: '198.51.100.9',
      store,
      appEnv: 'production',
      now: start + 10_000,
    });
    expect(cooldown.allowed).toBe(false);
    expect(cooldown.retryAfterSeconds).toBe(50);
  });

  it('SEC-04 is disabled in APP_ENV=test unless forceEnabled is set', async () => {
    const store = makeStore();
    const disabled = await checkRateLimit({
      bucket: 'heavy',
      ip: '203.0.113.7',
      store,
      appEnv: 'test',
    });
    expect(disabled.allowed).toBe(true);
    expect(store.data.size).toBe(0);

    const forced = await checkRateLimit({
      bucket: 'heavy',
      ip: '203.0.113.7',
      store,
      appEnv: 'test',
      forceEnabled: true,
    });
    expect(forced.allowed).toBe(true);
    expect(store.data.size).toBe(1);
  });

  it('SEC-04 fails open and logs when the store fails', async () => {
    const lines: string[] = [];
    const log = createLogger({ level: 'error', sink: (line) => lines.push(line) });
    const failing: RateLimitStore = {
      increment: vi.fn().mockRejectedValue(new Error('db down')),
      latest: vi.fn().mockResolvedValue(null),
      setCooldown: vi.fn().mockResolvedValue(undefined),
    };
    const result = await checkRateLimit({
      bucket: 'mutate',
      ip: '203.0.113.7',
      store: failing,
      appEnv: 'production',
      log,
    });
    expect(result.allowed).toBe(true);
    expect(lines[0]).toContain('Rate limiter storage failed');
  });

  it('SEC-04 uses the first x-forwarded-for entry or unknown', () => {
    const forwarded = new Request('http://localhost/api/v1/x', {
      headers: { 'x-forwarded-for': '203.0.113.7, 10.0.0.1' },
    });
    expect(getClientIp(forwarded)).toBe('203.0.113.7');
    const none = new Request('http://localhost/api/v1/x');
    expect(getClientIp(none)).toBe('unknown');
  });
});
