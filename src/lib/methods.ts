import { getRequestId, methodNotAllowedResponse } from './http';

/**
 * Return a 405 with the allowed methods when the incoming method is not allowed.
 * Route handlers call this first: `if (request.method !== 'GET') return methodNotAllowed(...)`.
 */
export function methodNotAllowed(request: Request, allowed: readonly string[]): Response | null {
  const method = request.method.toUpperCase();
  if (allowed.includes(method)) return null;
  return methodNotAllowedResponse(getRequestId(request), allowed);
}
