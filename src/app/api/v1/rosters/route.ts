import { handleApi } from '@/lib/apiRoute';
import { jsonResponse, methodNotAllowedResponse } from '@/lib/http';
import { listRosters } from '@/services/rosterService';

export const dynamic = 'force-dynamic';

const ALLOWED = ['GET'];

export async function GET(request: Request): Promise<Response> {
  return handleApi(request, async ({ requestId }) => {
    const result = await listRosters(new URL(request.url));
    return jsonResponse(result, { requestId });
  });
}

export async function POST(request: Request): Promise<Response> {
  return handleApi(request, async ({ requestId }) => methodNotAllowedResponse(requestId, ALLOWED));
}
export async function PATCH(request: Request): Promise<Response> {
  return handleApi(request, async ({ requestId }) => methodNotAllowedResponse(requestId, ALLOWED));
}
export async function PUT(request: Request): Promise<Response> {
  return handleApi(request, async ({ requestId }) => methodNotAllowedResponse(requestId, ALLOWED));
}
export async function DELETE(request: Request): Promise<Response> {
  return handleApi(request, async ({ requestId }) => methodNotAllowedResponse(requestId, ALLOWED));
}
