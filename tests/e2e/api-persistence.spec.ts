import { expect, test } from '@playwright/test';

test('pod write persists and delete read-back completes', async ({ request }) => {
  const name = `Smoke Pod ${Date.now()}`;
  const created = await request.post('/api/v1/pods', {
    data: { name, leadEmployeeId: null, isActive: true },
  });
  expect(created.status()).toBe(201);
  const createdJson = (await created.json()) as {
    item: { id: string; name: string };
  };

  try {
    const read = await request.get(`/api/v1/pods/${createdJson.item.id}`);
    expect(read.status()).toBe(200);
    expect(await read.json()).toMatchObject({
      item: { id: createdJson.item.id, name },
    });

    const updated = await request.patch(`/api/v1/pods/${createdJson.item.id}`, {
      data: { name: `${name} Updated`, leadEmployeeId: null, isActive: true },
    });
    expect(updated.status()).toBe(200);
  } finally {
    await request.delete(`/api/v1/pods/${createdJson.item.id}`);
  }

  const deleted = await request.get(`/api/v1/pods/${createdJson.item.id}`);
  expect(deleted.status()).toBe(404);
});
