import { randomUUID } from 'node:crypto';
import { AppError, toErrorResponse, type ErrorBody } from './errors';
import { logger as defaultLogger, type Logger } from './logger';

export const REQUEST_ID_PATTERN = /^[A-Za-z0-9-]{8,64}$/;
export const MAX_JSON_BODY_BYTES = 100 * 1024;
export const MAX_JSON_BODY_MESSAGE = 'Request body is larger than 100 KB.';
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

/** Standard 204 response with no-store and request id. */
export function noContentResponse(requestId: string): Response {
  return new Response(null, { status: 204, headers: noStoreHeaders(requestId) });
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

/** Throw when a JSON mutation has no application/json content type. */
export function requireJsonContentType(request: Request): void {
  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new AppError('VALIDATION_ERROR', 'Content-Type must be application/json.');
  }
}

/** Standard 405 response for a method not supported by a route. */
export function methodNotAllowedResponse(requestId: string, allowed: readonly string[]): Response {
  return jsonResponse(
    { error: { code: 'METHOD_NOT_ALLOWED', message: 'Method not allowed.', requestId } },
    { status: 405, requestId, headers: { Allow: allowed.join(', ') } },
  );
}

/** Standard 404 response for an unknown API route. */
export function notFoundResponse(requestId: string, message = 'Not found.'): Response {
  return jsonResponse(
    { error: { code: 'NOT_FOUND', message, requestId } },
    { status: 404, requestId },
  );
}

/** Build a 400 response for a non-JSON content type. */
export function unsupportedMediaResponse(requestId: string): Response {
  return jsonResponse(
    {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Content-Type must be application/json.',
        requestId,
      },
    },
    { status: 400, requestId },
  );
}

export type JsonBody<T extends Record<string, unknown> = Record<string, unknown>> = T & {
  readonly __jsonBody?: never;
};

/**
 * Parse a JSON body with the 100 KB limit and strict content-type.
 * Returns an empty object when there is no body.
 */
export async function readJsonBody(request: Request): Promise<unknown> {
  const declaredLength = Number(request.headers.get('content-length') ?? '0');
  if (Number.isFinite(declaredLength) && declaredLength > MAX_JSON_BODY_BYTES) {
    throw new AppError('PAYLOAD_TOO_LARGE', MAX_JSON_BODY_MESSAGE);
  }

  const buffer = await request.arrayBuffer();
  if (buffer.byteLength > MAX_JSON_BODY_BYTES) {
    throw new AppError('PAYLOAD_TOO_LARGE', MAX_JSON_BODY_MESSAGE);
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

/** Parse a JSON object body. Rejects arrays and primitives with 400. */
export async function readJsonObject(request: Request): Promise<Record<string, unknown>> {
  requireJsonContentType(request);
  const body = await readJsonBody(request);
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('VALIDATION_ERROR', 'Request body must be a JSON object.');
  }
  return body as Record<string, unknown>;
}
