import { handleApi } from '@/lib/apiRoute';
import { AppError } from '@/lib/errors';
import { getEnv } from '@/lib/env';
import { isResetTokenValid } from '@/lib/appConfig';
import { jsonResponse, methodNotAllowedResponse, readJsonObject } from '@/lib/http';
import { checkRateLimit, getClientIp, recordResetSuccess } from '@/lib/rateLimiter';
import { parseInput } from '@/lib/validation';
import { DemoResetSchema } from '@/types/roster';
import { resetDemoData } from '@/services/demoResetService';

export const dynamic = 'force-dynamic';

const ALLOWED = ['POST'];

function bearerToken(request: Request): string | null {
  const header = request.headers.get('authorization');
  if (!header) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match?.[1] ?? null;
}

export async function POST(request: Request): Promise<Response> {
  return handleApi(
    request,
    async ({ requestId }) => {
      const env = getEnv();
      if (!env.DEMO_RESET_ENABLED) {
        throw new AppError('FORBIDDEN', 'Demo reset is disabled.');
      }

      const limit = await checkRateLimit({
        bucket: 'reset',
        ip: getClientIp(request),
        forceEnabled: true,
      });
      if (!limit.allowed) {
        throw new AppError('RATE_LIMITED', 'Too many reset attempts. Try again later.', {
          headers: { 'Retry-After': String(limit.retryAfterSeconds) },
        });
      }

      const token = bearerToken(request);
      if (!isResetTokenValid(token)) {
        throw new AppError('FORBIDDEN', 'Reset is not allowed.');
      }

      const contentType = request.headers.get('content-type') ?? '';
      const declaredLength = Number(request.headers.get('content-length') ?? '0');
      const body =
        declaredLength === 0 || !contentType.toLowerCase().includes('application/json')
          ? {}
          : await readJsonObject(request);
      const input = parseInput(DemoResetSchema, body);
      const datasetName = input.dataset ?? env.SEED_DATASET;
      const result = await resetDemoData(datasetName, env.SEED_DATASET);
      await recordResetSuccess();
      return jsonResponse(result, { requestId });
    },
    { skipRateLimit: true },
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
