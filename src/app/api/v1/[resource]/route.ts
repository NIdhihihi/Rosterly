import { handleApi } from '@/lib/apiRoute';
import { jsonResponse, methodNotAllowedResponse, readJsonObject } from '@/lib/http';
import { createConfigItem, getCollection, putSettings } from '@/services/configService';
import { createAvailabilityItem, getAvailabilityCollection } from '@/services/availabilityService';
import { isAvailabilityResource } from '@/types/availability';

export const dynamic = 'force-dynamic';

type CollectionContext = { params: Promise<{ resource: string }> };

function allowedFor(resource: string): string[] {
  return resource === 'settings' ? ['GET', 'PUT'] : ['GET', 'POST'];
}

export async function GET(request: Request, context: CollectionContext): Promise<Response> {
  return handleApi(request, async ({ requestId }) => {
    const { resource } = await context.params;
    const url = new URL(request.url);
    const result = isAvailabilityResource(resource)
      ? await getAvailabilityCollection(resource, url)
      : await getCollection(resource, url);
    return jsonResponse(result, { requestId });
  });
}

export async function POST(request: Request, context: CollectionContext): Promise<Response> {
  return handleApi(request, async ({ requestId }) => {
    const { resource } = await context.params;
    if (resource === 'settings') {
      return methodNotAllowedResponse(requestId, allowedFor(resource));
    }
    const body = await readJsonObject(request);
    const result = isAvailabilityResource(resource)
      ? await createAvailabilityItem(resource, body)
      : await createConfigItem(resource, body);
    return jsonResponse(result, { status: 201, requestId });
  });
}

export async function PUT(request: Request, context: CollectionContext): Promise<Response> {
  return handleApi(request, async ({ requestId }) => {
    const { resource } = await context.params;
    if (resource !== 'settings') {
      return methodNotAllowedResponse(requestId, allowedFor(resource));
    }
    const body = await readJsonObject(request);
    const result = await putSettings(body);
    return jsonResponse(result, { requestId });
  });
}

export async function PATCH(request: Request, context: CollectionContext): Promise<Response> {
  return handleApi(request, async ({ requestId }) => {
    const { resource } = await context.params;
    return methodNotAllowedResponse(requestId, allowedFor(resource));
  });
}

export async function DELETE(request: Request, context: CollectionContext): Promise<Response> {
  return handleApi(request, async ({ requestId }) => {
    const { resource } = await context.params;
    return methodNotAllowedResponse(requestId, allowedFor(resource));
  });
}
