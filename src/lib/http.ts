import { randomUUID } from 'node:crypto';
import { AppError, toErrorResponse, type ErrorBody } from './errors';
import { logger as defaultLogger, type Logger } from './logger';

export const REQUEST_ID_PATTERN = /^[A-Za-z0-9-]{8,64}$/;
export const MAX_JSON_BODY_BYTES = 100 * 1024;
export const NO_STORE = 'no-store';

/** Accept a safe client request id, otherwise generate a UUID. */
export function getRequestId(request: Request): string {
  const header = request.headers.get('x-request-id');
  if (header && REQUEST_ID_PATTERN.test(header)) {
    return header;
  }
  return randomUUID();
}

export function noStoreHeaders(requestId: string, extra?: Record<string, string>): Headers {
  const headers = new Headers(extra);
  headers.set('Cache-Control', NO_STORE);
  headers.set('x-request-id', requestId);
  return headers;
}

export function jsonResponse(
  body: unknown,
  options: { status?: number; requestId: string; headers?: Record<string, string> },
): Response {
  const headers = noStoreHeaders(options.requestId, options.headers);
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json; charset=utf-8');
  }
  return new Response(JSON.stringify(body), {
    status: options.status ?? 200,
    headers,
  });
}

/** Build the standard error response. Unexpected errors are logged, never exposed. */
export function errorResponse(
  error: unknown,
  requestId: string,
  log: Logger = defaultLogger,
): Response {
  const mapped = toErrorResponse(error, requestId);
  if (mapped.status === 500) {
    log.error('Unhandled error', {
      requestId,
      code: mapped.body.error.code,
      error: error instanceof Error ? error : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });
  }
  return jsonResponse(mapped.body as ErrorBody, {
    status: mapped.status,
    requestId,
    headers: mapped.headers,
  });
}

/** Read a JSON body with the 100 KB limit. Throws AppError on size or syntax errors. */
export async function readJsonBody(request: Request): Promise<unknown> {
  const declaredLength = Number(request.headers.get('content-length') ?? '0');
  if (Number.isFinite(declaredLength) && declaredLength > MAX_JSON_BODY_BYTES) {
    throw new AppError('PAYLOAD_TOO_LARGE', 'Request body is larger than 100 KB.');
  }

  const buffer = await request.arrayBuffer();
  if (buffer.byteLength > MAX_JSON_BODY_BYTES) {
    throw new AppError('PAYLOAD_TOO_LARGE', 'Request body is larger than 100 KB.');
  }
  if (buffer.byteLength === 0) {
    return {};
  }

  const text = new TextDecoder().decode(buffer);
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new AppError('VALIDATION_ERROR', 'Request body must be valid JSON.');
  }
}
