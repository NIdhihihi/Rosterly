import { getRequestId, methodNotAllowedResponse, notFoundResponse } from '@/lib/http';

export const dynamic = 'force-dynamic';

/**
 * Generic API catch-all: unknown /api/* paths return the standard error shape.
 * Routes that need a specific method (GET/POST/PATCH/DELETE) declare their own
 * handlers in their own folder, so this file only answers what no route owns.
 */
export async function GET(request: Request): Promise<Response> {
  const requestId = getRequestId(request);
  return notFoundResponse(requestId);
}

export async function POST(request: Request): Promise<Response> {
  const requestId = getRequestId(request);
  return notFoundResponse(requestId);
}

export async function PATCH(request: Request): Promise<Response> {
  const requestId = getRequestId(request);
  return notFoundResponse(requestId);
}

export async function PUT(request: Request): Promise<Response> {
  const requestId = getRequestId(request);
  return notFoundResponse(requestId);
}

export async function DELETE(request: Request): Promise<Response> {
  const requestId = getRequestId(request);
  return notFoundResponse(requestId);
}

export async function OPTIONS(request: Request): Promise<Response> {
  const requestId = getRequestId(request);
  return methodNotAllowedResponse(requestId, ['GET', 'POST', 'PATCH', 'PUT', 'DELETE']);
}
