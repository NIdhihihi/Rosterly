import { handleApi } from '@/lib/apiRoute';
import {
  jsonResponse,
  methodNotAllowedResponse,
  noContentResponse,
  readJsonObject,
} from '@/lib/http';
import { deleteConfigItem, getConfigItem, updateConfigItem } from '@/services/configService';
import {
  deleteAvailabilityItem,
  getAvailabilityItem,
  updateAvailabilityItem,
} from '@/services/availabilityService';
import { isAvailabilityResource } from '@/types/availability';

export const dynamic = 'force-dynamic';

type ItemContext = { params: Promise<{ resource: string; id: string }> };

function allowedFor(resource: string): string[] {
  return resource === 'settings' ? ['GET'] : ['GET', 'PATCH', 'DELETE'];
}

export async function GET(request: Request, context: ItemContext): Promise<Response> {
  return handleApi(request, async ({ requestId }) => {
    const { resource, id } = await context.params;
    const result = isAvailabilityResource(resource)
      ? await getAvailabilityItem(resource, id)
      : await getConfigItem(resource, id);
    return jsonResponse(result, { requestId });
  });
}

export async function PATCH(request: Request, context: ItemContext): Promise<Response> {
  return handleApi(request, async ({ requestId }) => {
    const { resource, id } = await context.params;
    if (resource === 'settings') {
      return methodNotAllowedResponse(requestId, allowedFor(resource));
    }
    const body = await readJsonObject(request);
    const result = isAvailabilityResource(resource)
      ? await updateAvailabilityItem(resource, id, body)
      : await updateConfigItem(resource, id, body);
    return jsonResponse(result, { requestId });
  });
}

export async function DELETE(request: Request, context: ItemContext): Promise<Response> {
  return handleApi(request, async ({ requestId }) => {
    const { resource, id } = await context.params;
    if (resource === 'settings') {
      return methodNotAllowedResponse(requestId, allowedFor(resource));
    }
    if (isAvailabilityResource(resource)) {
      await deleteAvailabilityItem(resource, id);
    } else {
      await deleteConfigItem(resource, id);
    }
    return noContentResponse(requestId);
  });
}

export async function POST(request: Request, context: ItemContext): Promise<Response> {
  return handleApi(request, async ({ requestId }) => {
    const { resource } = await context.params;
    return methodNotAllowedResponse(requestId, allowedFor(resource));
  });
}

export async function PUT(request: Request, context: ItemContext): Promise<Response> {
  return handleApi(request, async ({ requestId }) => {
    const { resource } = await context.params;
    return methodNotAllowedResponse(requestId, allowedFor(resource));
  });
}
