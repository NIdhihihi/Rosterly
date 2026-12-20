import { handleApi } from '@/lib/apiRoute';
import { jsonResponse, methodNotAllowedResponse } from '@/lib/http';
import { removeCover } from '@/services/rosterService';

export const dynamic = 'force-dynamic';

type CoverContext = { params: Promise<{ month: string; coverId: string }> };
const ALLOWED = ['DELETE'];

export async function DELETE(request: Request, context: CoverContext): Promise<Response> {
  return handleApi(request, async ({ requestId }) => {
    const { month, coverId } = await context.params;
    const url = new URL(request.url);
    const result = await removeCover(month, coverId, url.searchParams.get('expectedRevision'));
    return jsonResponse(result, { requestId });
  });
}

export async function GET(request: Request): Promise<Response> {
  return handleApi(request, async ({ requestId }) => methodNotAllowedResponse(requestId, ALLOWED));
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
