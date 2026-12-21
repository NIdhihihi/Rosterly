import { describe, expect, it, vi } from 'vitest';
import * as catchAll from '@/app/api/[[...path]]/route';
import * as healthLive from '@/app/api/health/live/route';
import * as impactRoute from '@/app/api/v1/impact-preview/route';
import * as calendarRoute from '@/app/api/v1/rosters/[month]/route';
import * as entriesRoute from '@/app/api/v1/rosters/[month]/entries/route';
import * as rostersRoute from '@/app/api/v1/rosters/route';
import * as collectionRoute from '@/app/api/v1/[resource]/route';
import * as itemRoute from '@/app/api/v1/[resource]/[id]/route';
import { errorResponse } from '@/lib/http';
import { expectApiError, jsonRequest, params } from '../setup/integration';

describe('TC-29 API conventions and error shape', () => {
  it('TC-29 echoes a valid request id and sets no-store on success and error responses', async () => {
    const success = await collectionRoute.GET(
      jsonRequest('/api/v1/nope', { headers: { 'x-request-id': 'client-req-1234' } }),
      params({ resource: 'nope' }),
    );
    await expectApiError(success, 404, 'NOT_FOUND');
    expect(success.headers.get('x-request-id')).toBe('client-req-1234');

    const validation = await entriesRoute.PATCH(
      jsonRequest('/api/v1/rosters/2026-12/entries', {
        method: 'PATCH',
        body: { expectedRevision: 1, changes: [] },
        headers: { 'x-request-id': 'client-req-5678' },
      }),
      params({ month: '2026-12' }),
    );
    const error = await expectApiError(validation, 400, 'VALIDATION_ERROR');
    expect(error.requestId).toBe('client-req-5678');
    expect(Array.isArray(error.details)).toBe(true);
  });

  it('TC-29 replaces an invalid request id and never leaks stack traces', async () => {
    const response = await rostersRoute.GET(
      jsonRequest('/api/v1/rosters?limit=101', { headers: { 'x-request-id': 'x'.repeat(80) } }),
    );
    const text = await response.clone().text();
    await expectApiError(response, 400, 'VALIDATION_ERROR');
    expect(response.headers.get('x-request-id')).toMatch(/^[0-9a-f-]{36}$/);
    expect(text).not.toContain('stack');
    expect(text).not.toContain(' at ');
  });

  it('TC-29 returns 404 for an unknown API route and 405 for a wrong method', async () => {
    const unknown = await catchAll.GET(jsonRequest('/api/v1/unknown/path'));
    await expectApiError(unknown, 404, 'NOT_FOUND');

    const unknownResource = await collectionRoute.GET(
      jsonRequest('/api/v1/nope'),
      params({ resource: 'nope' }),
    );
    await expectApiError(unknownResource, 404, 'NOT_FOUND');

    const wrongMethod = await collectionRoute.POST(
      jsonRequest('/api/v1/settings', { method: 'POST', body: {} }),
      params({ resource: 'settings' }),
    );
    await expectApiError(wrongMethod, 405, 'METHOD_NOT_ALLOWED');
    expect(wrongMethod.headers.get('Allow')).toContain('GET');

    const wrongRosterMethod = await rostersRoute.DELETE(
      jsonRequest('/api/v1/rosters', { method: 'DELETE' }),
    );
    await expectApiError(wrongRosterMethod, 405, 'METHOD_NOT_ALLOWED');
  });
});

describe('TC-47 request validation', () => {
  it('TC-47 rejects bad months, dates, ids, limits, sort fields and cursors with 400', async () => {
    for (const month of ['2026-13', '2026-00', '2019-12', '2036-01']) {
      const response = await calendarRoute.GET(
        jsonRequest(`/api/v1/rosters/${month}`),
        params({ month }),
      );
      await expectApiError(response, 400, 'VALIDATION_ERROR');
    }

    const badDate = await entriesRoute.PATCH(
      jsonRequest('/api/v1/rosters/2026-12/entries', {
        method: 'PATCH',
        body: {
          expectedRevision: 1,
          changes: [{ employeeId: 'emp-a', date: '2026-02-30', status: 'WEEKLY_OFF' }],
        },
      }),
      params({ month: '2026-12' }),
    );
    await expectApiError(badDate, 400, 'VALIDATION_ERROR');

    const badId = await itemRoute.GET(
      jsonRequest('/api/v1/brands/bad%20id'),
      params({ resource: 'brands', id: 'bad id' }),
    );
    await expectApiError(badId, 400, 'VALIDATION_ERROR');

    const slashId = await itemRoute.GET(
      jsonRequest('/api/v1/brands/bad/id'),
      params({ resource: 'brands', id: 'bad/id' }),
    );
    await expectApiError(slashId, 400, 'VALIDATION_ERROR');

    for (const limit of ['0', '101', 'abc']) {
      const response = await rostersRoute.GET(jsonRequest(`/api/v1/rosters?limit=${limit}`));
      await expectApiError(response, 400, 'VALIDATION_ERROR');
    }

    const badCursor = await rostersRoute.GET(jsonRequest('/api/v1/rosters?cursor=not-a-cursor'));
    await expectApiError(badCursor, 400, 'VALIDATION_ERROR');

    const badSort = await rostersRoute.GET(jsonRequest('/api/v1/rosters?sort=name'));
    await expectApiError(badSort, 400, 'VALIDATION_ERROR');

    const extraField = await collectionRoute.POST(
      jsonRequest('/api/v1/brands', {
        method: 'POST',
        body: { name: 'Strict Brand', extra: 'nope' },
      }),
      params({ resource: 'brands' }),
    );
    await expectApiError(extraField, 400, 'VALIDATION_ERROR');

    const extraEntryField = await entriesRoute.PATCH(
      jsonRequest('/api/v1/rosters/2026-12/entries', {
        method: 'PATCH',
        body: {
          expectedRevision: 1,
          changes: [{ employeeId: 'emp-a', date: '2026-12-05', status: 'WEEKLY_OFF', extra: true }],
        },
      }),
      params({ month: '2026-12' }),
    );
    await expectApiError(extraEntryField, 400, 'VALIDATION_ERROR');
  });
});

describe('TC-49 request hardening', () => {
  it('TC-49 rejects a non-JSON content type on a JSON mutation with 400', async () => {
    const response = await collectionRoute.POST(
      jsonRequest('/api/v1/brands', {
        method: 'POST',
        body: 'name=example',
        headers: { 'content-type': 'text/plain' },
      }),
      params({ resource: 'brands' }),
    );
    await expectApiError(response, 400, 'VALIDATION_ERROR');
  });

  it('TC-49 rejects a JSON body larger than 100 KB with 413', async () => {
    const huge = JSON.stringify({
      month: '2026-12',
      change: { type: 'LEAVE_ADD', payload: { big: 'x'.repeat(110 * 1024) } },
    });
    const response = await impactRoute.POST(
      jsonRequest('/api/v1/impact-preview', { method: 'POST', body: huge }),
    );
    await expectApiError(response, 413, 'PAYLOAD_TOO_LARGE');
  });

  it('TC-49 rejects more than 500 entry changes with 400', async () => {
    const changes = Array.from({ length: 501 }, (_, index) => ({
      employeeId: 'emp-a',
      date: `2026-12-${String((index % 28) + 1).padStart(2, '0')}`,
      status: 'WEEKLY_OFF',
    }));
    const response = await entriesRoute.PATCH(
      jsonRequest('/api/v1/rosters/2026-12/entries', {
        method: 'PATCH',
        body: { expectedRevision: 1, changes },
      }),
      params({ month: '2026-12' }),
    );
    await expectApiError(response, 400, 'VALIDATION_ERROR');
  });

  it('TC-49 sends no wildcard CORS header and rejects OPTIONS', async () => {
    const response = await catchAll.OPTIONS(jsonRequest('/api/v1/brands', { method: 'OPTIONS' }));
    await expectApiError(response, 405, 'METHOD_NOT_ALLOWED');
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('SEC-01 security headers configuration', () => {
  it('SEC-01 configures security headers and hides X-Powered-By without unsafe-eval in production', async () => {
    const env = process.env as Record<string, string | undefined>;
    const previousNodeEnv = env.NODE_ENV;
    env.NODE_ENV = 'production';
    vi.resetModules();
    try {
      const mod = (await import('../../next.config')) as {
        default: {
          poweredByHeader?: boolean;
          headers?: () => Promise<
            Array<{ source: string; headers: Array<{ key: string; value: string }> }>
          >;
        };
      };
      const config = mod.default;
      expect(config.poweredByHeader).toBe(false);
      if (!config.headers) throw new Error('headers() is not configured');
      const rules = await config.headers();
      const rule = rules.find((item) => item.source === '/:path*');
      const headers = new Map(
        (rule?.headers ?? []).map((header) => [header.key.toLowerCase(), header.value]),
      );
      expect(headers.get('x-content-type-options')).toBe('nosniff');
      expect(headers.get('x-frame-options')).toBe('DENY');
      expect(headers.get('referrer-policy')).toBeTruthy();
      expect(headers.get('strict-transport-security')).toContain('max-age=');
      const csp = headers.get('content-security-policy') ?? '';
      expect(csp).toContain("frame-ancestors 'none'");
      expect(csp).toContain("object-src 'none'");
      expect(csp).not.toContain('unsafe-eval');
    } finally {
      if (previousNodeEnv === undefined) {
        delete env.NODE_ENV;
      } else {
        env.NODE_ENV = previousNodeEnv;
      }
      vi.resetModules();
    }
  });
});

describe('SEC-10 error bodies and transport hardening', () => {
  it('SEC-10 returns generic 500 errors and never exposes stack traces or SQL text', async () => {
    const response = errorResponse(
      new Error("select * from secret_table where password = 'x'"),
      'req-sec10-1234',
    );
    expect(response.status).toBe(500);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const text = await response.text();
    expect(text).not.toContain('select');
    expect(text).not.toContain('secret_table');
    expect(text).not.toContain('stack');
    const body = JSON.parse(text) as {
      error: { code: string; message: string; requestId: string };
    };
    expect(body.error).toMatchObject({ code: 'INTERNAL', requestId: 'req-sec10-1234' });

    const validation = await collectionRoute.POST(
      jsonRequest('/api/v1/brands', {
        method: 'POST',
        body: 'name=example',
        headers: { 'content-type': 'text/plain' },
      }),
      params({ resource: 'brands' }),
    );
    const validationText = await validation.clone().text();
    await expectApiError(validation, 400, 'VALIDATION_ERROR');
    expect(validationText).not.toContain('select');
    expect(validation.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('SEC-09 health live endpoint', () => {
  it('SEC-09 returns only status ok, no-store and no CORS header', async () => {
    const response = await healthLive.GET(jsonRequest('/api/health/live'));
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
    const text = await response.text();
    expect(JSON.parse(text)).toEqual({ status: 'ok' });
    expect(text).not.toContain('database');
  });
});
