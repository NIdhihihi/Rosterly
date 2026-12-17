import { describe, expect, it, vi } from 'vitest';
import { AppError } from '@/lib/errors';
import {
  errorResponse,
  getRequestId,
  jsonResponse,
  MAX_JSON_BODY_BYTES,
  readJsonBody,
} from '@/lib/http';
import { createLogger } from '@/lib/logger';

describe('TC-29 HTTP helpers and error shape', () => {
  it('TC-29 json responses set no-store, x-request-id and content type', async () => {
    const response = jsonResponse({ ok: true }, { requestId: 'req-12345678' });
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('x-request-id')).toBe('req-12345678');
    expect(response.headers.get('Content-Type')).toContain('application/json');
    await expect(response.json()).resolves.toEqual({ ok: true });
  });

  it('TC-29 AppError maps to the standard error shape', async () => {
    const response = errorResponse(
      new AppError('NOT_FOUND', 'Roster not found.', { details: { month: '2026-12' } }),
      'req-abcdefgh',
    );
    expect(response.status).toBe(404);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('x-request-id')).toBe('req-abcdefgh');
    await expect(response.json()).resolves.toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Roster not found.',
        details: { month: '2026-12' },
        requestId: 'req-abcdefgh',
      },
    });
  });

  it('TC-29 unexpected errors return 500 INTERNAL with no stack or raw message', async () => {
    const lines: string[] = [];
    const log = createLogger({ level: 'error', sink: (line) => lines.push(line) });
    const response = errorResponse(new Error('database password leaked'), 'req-12345678', log);
    expect(response.status).toBe(500);
    const body = (await response.json()) as {
      error: { code: string; message: string; requestId: string };
    };
    expect(body.error.code).toBe('INTERNAL');
    expect(body.error.requestId).toBe('req-12345678');
    expect(JSON.stringify(body)).not.toContain('database password leaked');
    expect(JSON.stringify(body)).not.toContain('stack');
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('Unhandled error');
  });

  it('TC-49 reads JSON bodies up to 100 KB and rejects larger bodies with 413', async () => {
    const ok = new Request('http://localhost/api/v1/test', {
      method: 'POST',
      body: JSON.stringify({ hello: 'world' }),
    });
    await expect(readJsonBody(ok)).resolves.toEqual({ hello: 'world' });

    const big = 'x'.repeat(MAX_JSON_BODY_BYTES + 1);
    const tooLarge = new Request('http://localhost/api/v1/test', {
      method: 'POST',
      body: JSON.stringify({ big }),
    });
    await expect(readJsonBody(tooLarge)).rejects.toMatchObject({
      code: 'PAYLOAD_TOO_LARGE',
      httpStatus: 413,
    });
  });

  it('TC-29 invalid JSON body returns VALIDATION_ERROR', async () => {
    const bad = new Request('http://localhost/api/v1/test', {
      method: 'POST',
      body: '{not-json',
    });
    await expect(readJsonBody(bad)).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      httpStatus: 400,
    });
  });

  it('TC-29 handles a missing body as an empty object', async () => {
    const empty = new Request('http://localhost/api/v1/test', { method: 'POST' });
    await expect(readJsonBody(empty)).resolves.toEqual({});
  });
});

describe('TC-29 health route handlers', () => {
  it('TC-29 live health returns ok without a database call and echoes request id', async () => {
    vi.resetModules();
    const { GET } = await import('@/app/api/health/live/route');
    const request = new Request('http://localhost/api/health/live', {
      headers: { 'x-request-id': 'client-id-123' },
    });
    const response = await GET(request);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('x-request-id')).toBe('client-id-123');
    await expect(response.json()).resolves.toEqual({ status: 'ok' });
  });

  it('TC-29 health reports ok with database up and 503 degraded when down', async () => {
    vi.resetModules();
    const checkDatabase = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    vi.doMock('@/repositories/healthRepository', () => ({ checkDatabase }));
    const { GET } = await import('@/app/api/health/route');

    const ok = await GET(
      new Request('http://localhost/api/health', {
        headers: { 'x-request-id': 'req-ok-12345' },
      }),
    );
    expect(ok.status).toBe(200);
    expect(ok.headers.get('Cache-Control')).toBe('no-store');
    await expect(ok.json()).resolves.toEqual({
      status: 'ok',
      components: { database: 'ok' },
    });

    const degraded = await GET(
      new Request('http://localhost/api/health', {
        headers: { 'x-request-id': 'req-down-1234' },
      }),
    );
    expect(degraded.status).toBe(503);
    await expect(degraded.json()).resolves.toEqual({
      status: 'degraded',
      components: { database: 'error' },
    });

    expect(getRequestId(new Request('http://localhost/api/health'))).toMatch(/^[0-9a-f-]{36}$/);
    vi.doUnmock('@/repositories/healthRepository');
  });
});
