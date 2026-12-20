import { handleApi } from '@/lib/apiRoute';
import { jsonResponse, methodNotAllowedResponse } from '@/lib/http';
import { listAudit } from '@/services/rosterService';

export const dynamic = 'force-dynamic';

type MonthContext = { params: Promise<{ month: string }> };
const ALLOWED = ['GET'];

export async function GET(request: Request, context: MonthContext): Promise<Response> {
  return handleApi(request, async ({ requestId }) => {
    const { month } = await context.params;
    const result = await listAudit(month, new URL(request.url));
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
