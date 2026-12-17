import { getRequestId, jsonResponse } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const requestId = getRequestId(request);
  return jsonResponse({ status: 'ok' }, { requestId });
}
