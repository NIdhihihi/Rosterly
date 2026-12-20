import { handleApi } from '@/lib/apiRoute';
import { jsonResponse, methodNotAllowedResponse } from '@/lib/http';
import { getConflictSuggestions } from '@/services/rosterService';

export const dynamic = 'force-dynamic';

type SuggestionContext = { params: Promise<{ month: string; conflictId: string }> };
const ALLOWED = ['GET'];

export async function GET(request: Request, context: SuggestionContext): Promise<Response> {
  return handleApi(request, async ({ requestId }) => {
    const { month, conflictId } = await context.params;
    const result = await getConflictSuggestions(month, conflictId);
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
