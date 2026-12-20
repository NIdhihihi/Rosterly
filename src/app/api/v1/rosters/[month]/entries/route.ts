import { handleApi } from '@/lib/apiRoute';
import { jsonResponse, methodNotAllowedResponse, readJsonObject } from '@/lib/http';
import { patchEntries } from '@/services/rosterService';

export const dynamic = 'force-dynamic';

type MonthContext = { params: Promise<{ month: string }> };
const ALLOWED = ['PATCH'];

export async function PATCH(request: Request, context: MonthContext): Promise<Response> {
  return handleApi(request, async ({ requestId }) => {
    const { month } = await context.params;
    const body = await readJsonObject(request);
    const result = await patchEntries(month, body);
    return jsonResponse(result, { requestId });
  });
}

export async function GET(request: Request): Promise<Response> {
  return handleApi(request, async ({ requestId }) => methodNotAllowedResponse(requestId, ALLOWED));
}
export async function POST(request: Request): Promise<Response> {
  return handleApi(request, async ({ requestId }) => methodNotAllowedResponse(requestId, ALLOWED));
}
export async function PUT(request: Request): Promise<Response> {
  return handleApi(request, async ({ requestId }) => methodNotAllowedResponse(requestId, ALLOWED));
}
export async function DELETE(request: Request): Promise<Response> {
  return handleApi(request, async ({ requestId }) => methodNotAllowedResponse(requestId, ALLOWED));
}
