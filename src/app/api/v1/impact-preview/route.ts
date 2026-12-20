import { handleApi } from '@/lib/apiRoute';
import { jsonResponse, methodNotAllowedResponse, readJsonObject } from '@/lib/http';
import { previewImpact } from '@/services/impactService';

export const dynamic = 'force-dynamic';

const ALLOWED = ['POST'];

export async function POST(request: Request): Promise<Response> {
  return handleApi(
    request,
    async ({ requestId }) => {
      const body = await readJsonObject(request);
      const result = await previewImpact(body);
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
