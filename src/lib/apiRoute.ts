import { AppError } from './errors';
import { errorResponse, getRequestId } from './http';
import { logger } from './logger';
import { checkRateLimit, getClientIp, type RateLimitBucket } from './rateLimiter';

export interface ApiContext {
  requestId: string;
}

export interface HandleApiOptions {
  /** Force a specific rate-limit bucket (for example heavy for generate/validate/preview). */
  bucket?: RateLimitBucket;
  /** Skip the default limiter when the route handles its own limit. */
  skipRateLimit?: boolean;
}

/**
 * Shared wrapper for /api/v1 routes: request id, rate limit, standard error
 * mapping and one structured log line per request.
 */
export async function handleApi(
  request: Request,
  handler: (ctx: ApiContext) => Promise<Response>,
  options?: HandleApiOptions,
): Promise<Response> {
  const requestId = getRequestId(request);
  const startedAt = Date.now();
  let response: Response;

  try {
    if (!options?.skipRateLimit) {
      const bucket: RateLimitBucket =
        options?.bucket ?? (request.method === 'GET' ? 'read' : 'mutate');
      const limit = await checkRateLimit({ bucket, ip: getClientIp(request) });
      if (!limit.allowed) {
        throw new AppError('RATE_LIMITED', 'Too many requests. Try again soon.', {
          headers: { 'Retry-After': String(limit.retryAfterSeconds) },
        });
      }
    }
    response = await handler({ requestId });
  } catch (error) {
    response = errorResponse(error, requestId);
  }

  let path = '/api';
  try {
    path = new URL(request.url).pathname;
  } catch {
    // keep default path for logging
  }
  logger.info('request', {
    requestId,
    method: request.method,
    path,
    status: response.status,
    durationMs: Date.now() - startedAt,
  });
  return response;
}
