import { describe, expect, it } from 'vitest';
import { createLogger, redact } from '@/lib/logger';
import { getRequestId, REQUEST_ID_PATTERN } from '@/lib/http';

describe('SEC-05 logging and request ids', () => {
  it('SEC-05 redacts sensitive keys case-insensitively and caps long strings', () => {
    const raw = {
      Password: 'hunter2',
      token: 'secret-token',
      Authorization: 'Bearer abc',
      cookie: 'sid=1',
      secret: 's',
      database_url: 'postgresql://user:pass@host/db',
      nested: { token: 'nested-token', ok: 'value' },
      long: 'x'.repeat(500),
    };
    const safe = redact(raw) as Record<string, unknown>;
    expect(safe.Password).toBe('[REDACTED]');
    expect(safe.token).toBe('[REDACTED]');
    expect(safe.Authorization).toBe('[REDACTED]');
    expect(safe.cookie).toBe('[REDACTED]');
    expect(safe.secret).toBe('[REDACTED]');
    expect(safe.database_url).toBe('[REDACTED]');
    expect((safe.nested as Record<string, unknown>).token).toBe('[REDACTED]');
    expect((safe.nested as Record<string, unknown>).ok).toBe('value');
    expect((safe.long as string).length).toBe(200);
  });

  it('SEC-05 redacts circular objects without throwing', () => {
    const circular: Record<string, unknown> = { name: 'a' };
    circular.self = circular;
    const safe = redact(circular) as Record<string, unknown>;
    expect(safe.self).toBe('[circular]');
  });

  it('SEC-05 logger writes structured JSON without secret values', () => {
    const lines: string[] = [];
    const log = createLogger({
      level: 'info',
      sink: (line) => lines.push(line),
      base: { requestId: 'req-12345678' },
    });
    log.info('hello', { token: 'do-not-log', status: 200 });
    log.debug('hidden');
    expect(lines).toHaveLength(1);
    const line = lines[0]!;
    expect(line).not.toContain('do-not-log');
    expect(line).not.toContain('hidden');
    const parsed = JSON.parse(line) as Record<string, unknown>;
    expect(parsed.level).toBe('info');
    expect(parsed.msg).toBe('hello');
    expect(parsed.requestId).toBe('req-12345678');
    expect(JSON.parse(line).token).toBe('[REDACTED]');
  });

  it('SEC-05 accepts a valid x-request-id and replaces invalid values with a UUID', () => {
    const valid = new Request('http://localhost/api/health/live', {
      headers: { 'x-request-id': 'client-id-123' },
    });
    expect(getRequestId(valid)).toBe('client-id-123');

    const withInvalidChars = new Request('http://localhost/api/health/live', {
      headers: { 'x-request-id': 'bad_id!' },
    });
    const generated = getRequestId(withInvalidChars);
    expect(generated).not.toBe('bad_id!');
    expect(generated).toMatch(REQUEST_ID_PATTERN);
    expect(generated).toMatch(/^[0-9a-f-]{36}$/);

    const tooLong = new Request('http://localhost/api/health/live', {
      headers: { 'x-request-id': 'a'.repeat(65) },
    });
    expect(getRequestId(tooLong)).toMatch(/^[0-9a-f-]{36}$/);
  });
});
