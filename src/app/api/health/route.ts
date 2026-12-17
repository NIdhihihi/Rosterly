import { getHealthStatus } from '@/services/healthService';
import { getRequestId, jsonResponse } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const requestId = getRequestId(request);
  const health = await getHealthStatus();
  return jsonResponse(
    {
      status: health.ok ? 'ok' : 'degraded',
      components: { database: health.database },
    },
    { status: health.ok ? 200 : 503, requestId },
  );
}
