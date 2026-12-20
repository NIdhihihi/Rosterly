import { handleApi } from '@/lib/apiRoute';
import { jsonResponse, methodNotAllowedResponse, readJsonObject } from '@/lib/http';
import { validateRoster } from '@/services/rosterService';

export const dynamic = 'force-dynamic';

type MonthContext = { params: Promise<{ month: string }> };
const ALLOWED = ['POST'];

export async function POST(request: Request, context: MonthContext): Promise<Response> {
  return handleApi(
    request,
    async ({ requestId }) => {
      const { month } = await context.params;
      const body = await readJsonObject(request);
      const result = await validateRoster(month, body);
      return jsonResponse(result, { requestId });
    },
    { bucket: 'heavy' },
  );
}

export async function GET(request: Request): Promise<Response> {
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
