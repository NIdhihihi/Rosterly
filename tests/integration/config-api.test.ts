import { afterAll, beforeEach, expect, it } from 'vitest';
import * as generateRoute from '@/app/api/v1/rosters/generate/route';
import * as publishRoute from '@/app/api/v1/rosters/[month]/publish/route';
import * as rosterRoute from '@/app/api/v1/rosters/[month]/route';
import * as rostersRoute from '@/app/api/v1/rosters/route';
import * as coversRoute from '@/app/api/v1/rosters/[month]/covers/route';
import * as collectionRoute from '@/app/api/v1/[resource]/route';
import * as itemRoute from '@/app/api/v1/[resource]/[id]/route';
import {
  dbTestsEnabled,
  describeDb,
  expectApiError,
  jsonRequest,
  params,
  readJson,
  seedMinimalConfig,
  testPrisma,
} from '../setup/integration';

interface ItemBody<T> {
  item: T;
  impact?: unknown[];
}

afterAll(async () => {
  if (dbTestsEnabled) await testPrisma().$disconnect();
});

describeDb('TC-22 configuration CRUD', () => {
  beforeEach(async () => {
    await seedMinimalConfig();
  });

  it('TC-22 creates, reads, updates and deletes brands, pods and process types', async () => {
    const brandRes = await collectionRoute.POST(
      jsonRequest('/api/v1/brands', {
        method: 'POST',
        body: { name: 'Delta Brand', notes: 'New brand' },
      }),
      params({ resource: 'brands' }),
    );
    expect(brandRes.status).toBe(201);
    const brand = await readJson<ItemBody<{ id: string; name: string; notes: string }>>(brandRes);
    expect(brand.item).toMatchObject({ name: 'Delta Brand', notes: 'New brand', isActive: true });
    expect(brand.impact).toEqual([]);
    const brandId = brand.item.id;

    const brandGet = await itemRoute.GET(
      jsonRequest(`/api/v1/brands/${brandId}`),
      params({ resource: 'brands', id: brandId }),
    );
    expect(brandGet.status).toBe(200);
    expect((await readJson<ItemBody<{ id: string }>>(brandGet)).item.id).toBe(brandId);

    const brandPatch = await itemRoute.PATCH(
      jsonRequest(`/api/v1/brands/${brandId}`, {
        method: 'PATCH',
        body: { name: 'Delta Brand 2' },
      }),
      params({ resource: 'brands', id: brandId }),
    );
    expect(brandPatch.status).toBe(200);
    expect((await readJson<ItemBody<{ name: string }>>(brandPatch)).item.name).toBe(
      'Delta Brand 2',
    );

    const dupBrand = await collectionRoute.POST(
      jsonRequest('/api/v1/brands', { method: 'POST', body: { name: 'Minimal Brand' } }),
      params({ resource: 'brands' }),
    );
    await expectApiError(dupBrand, 409, 'CONFLICT');

    const invalidBrand = await collectionRoute.POST(
      jsonRequest('/api/v1/brands', { method: 'POST', body: { name: '' } }),
      params({ resource: 'brands' }),
    );
    await expectApiError(invalidBrand, 400, 'VALIDATION_ERROR');

    const brandDelete = await itemRoute.DELETE(
      jsonRequest(`/api/v1/brands/${brandId}`, { method: 'DELETE' }),
      params({ resource: 'brands', id: brandId }),
    );
    expect(brandDelete.status).toBe(204);
    expect(await brandDelete.text()).toBe('');

    const brandMissing = await itemRoute.GET(
      jsonRequest(`/api/v1/brands/${brandId}`),
      params({ resource: 'brands', id: brandId }),
    );
    await expectApiError(brandMissing, 404, 'NOT_FOUND');

    const podRes = await collectionRoute.POST(
      jsonRequest('/api/v1/pods', { method: 'POST', body: { name: 'Pod New' } }),
      params({ resource: 'pods' }),
    );
    expect(podRes.status).toBe(201);
    const podId = (await readJson<ItemBody<{ id: string }>>(podRes)).item.id;
    const podPatch = await itemRoute.PATCH(
      jsonRequest(`/api/v1/pods/${podId}`, { method: 'PATCH', body: { name: 'Pod Newer' } }),
      params({ resource: 'pods', id: podId }),
    );
    expect(podPatch.status).toBe(200);
    expect((await readJson<ItemBody<{ name: string }>>(podPatch)).item.name).toBe('Pod Newer');
    const podDelete = await itemRoute.DELETE(
      jsonRequest(`/api/v1/pods/${podId}`, { method: 'DELETE' }),
      params({ resource: 'pods', id: podId }),
    );
    expect(podDelete.status).toBe(204);

    const typeRes = await collectionRoute.POST(
      jsonRequest('/api/v1/process-types', { method: 'POST', body: { name: 'Type New' } }),
      params({ resource: 'process-types' }),
    );
    expect(typeRes.status).toBe(201);
    const typeId = (await readJson<ItemBody<{ id: string }>>(typeRes)).item.id;
    const typeDelete = await itemRoute.DELETE(
      jsonRequest(`/api/v1/process-types/${typeId}`, { method: 'DELETE' }),
      params({ resource: 'process-types', id: typeId }),
    );
    expect(typeDelete.status).toBe(204);
  });

  it('TC-22 rejects deleting a referenced brand or pod with 409 and missing rows with 404', async () => {
    const brandDelete = await itemRoute.DELETE(
      jsonRequest('/api/v1/brands/brand-min', { method: 'DELETE' }),
      params({ resource: 'brands', id: 'brand-min' }),
    );
    await expectApiError(brandDelete, 409, 'CONFLICT');

    const podDelete = await itemRoute.DELETE(
      jsonRequest('/api/v1/pods/pod-min', { method: 'DELETE' }),
      params({ resource: 'pods', id: 'pod-min' }),
    );
    await expectApiError(podDelete, 409, 'CONFLICT');

    const missing = await itemRoute.GET(
      jsonRequest('/api/v1/brands/no-such-brand'),
      params({ resource: 'brands', id: 'no-such-brand' }),
    );
    await expectApiError(missing, 404, 'NOT_FOUND');
  });

  it('TC-22 creates, reads, updates and deletes an employee', async () => {
    const created = await collectionRoute.POST(
      jsonRequest('/api/v1/employees', {
        method: 'POST',
        body: {
          fullName: 'New Person',
          employeeCode: 'EMP-NEW',
          podId: 'pod-min',
          weeklyOffPolicy: 'FIXED_DAYS',
          fixedWeeklyOffWeekdays: [7],
          preferredWeeklyOffWeekdays: [],
        },
      }),
      params({ resource: 'employees' }),
    );
    expect(created.status).toBe(201);
    const body = await readJson<
      ItemBody<{
        id: string;
        fullName: string;
        weeklyOffPolicy: string;
        fixedWeeklyOffWeekdays: number[];
        weeklyOffsPerWeek: number | null;
      }>
    >(created);
    expect(body.item).toMatchObject({
      weeklyOffPolicy: 'FIXED_DAYS',
      fixedWeeklyOffWeekdays: [7],
      weeklyOffsPerWeek: null,
    });
    expect(body.impact).toEqual([]);
    const id = body.item.id;

    const patched = await itemRoute.PATCH(
      jsonRequest(`/api/v1/employees/${id}`, {
        method: 'PATCH',
        body: { fullName: 'New Person 2' },
      }),
      params({ resource: 'employees', id }),
    );
    expect(patched.status).toBe(200);
    expect(
      await readJson<ItemBody<{ fullName: string; fixedWeeklyOffWeekdays: number[] }>>(patched),
    ).toMatchObject({
      item: { fullName: 'New Person 2', fixedWeeklyOffWeekdays: [7] },
    });

    const duplicate = await collectionRoute.POST(
      jsonRequest('/api/v1/employees', {
        method: 'POST',
        body: {
          fullName: 'Other Person',
          employeeCode: 'EMP-NEW',
          weeklyOffPolicy: 'FLEXIBLE',
          fixedWeeklyOffWeekdays: [],
          preferredWeeklyOffWeekdays: [],
        },
      }),
      params({ resource: 'employees' }),
    );
    await expectApiError(duplicate, 409, 'CONFLICT');

    const invalid = await collectionRoute.POST(
      jsonRequest('/api/v1/employees', {
        method: 'POST',
        body: {
          fullName: 'Bad Person',
          employeeCode: 'EMP-BAD',
          weeklyOffPolicy: 'FIXED_DAYS',
          fixedWeeklyOffWeekdays: [],
          preferredWeeklyOffWeekdays: [],
        },
      }),
      params({ resource: 'employees' }),
    );
    await expectApiError(invalid, 400, 'VALIDATION_ERROR');

    const deleted = await itemRoute.DELETE(
      jsonRequest(`/api/v1/employees/${id}`, { method: 'DELETE' }),
      params({ resource: 'employees', id }),
    );
    expect(deleted.status).toBe(204);

    const missing = await itemRoute.GET(
      jsonRequest(`/api/v1/employees/${id}`),
      params({ resource: 'employees', id }),
    );
    await expectApiError(missing, 404, 'NOT_FOUND');
  });

  it('TC-22 creates, updates and deletes calendars and processes with validation', async () => {
    const days = [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, operates: weekday !== 7 }));
    const calRes = await collectionRoute.POST(
      jsonRequest('/api/v1/calendars', {
        method: 'POST',
        body: { name: 'Cal New', holidayBehaviour: 'CLOSED', days },
      }),
      params({ resource: 'calendars' }),
    );
    expect(calRes.status).toBe(201);
    const cal =
      await readJson<ItemBody<{ id: string; holidayBehaviour: string; days: unknown[] }>>(calRes);
    expect(cal.item.days).toHaveLength(7);
    expect(cal.item.holidayBehaviour).toBe('CLOSED');

    const badCal = await collectionRoute.POST(
      jsonRequest('/api/v1/calendars', {
        method: 'POST',
        body: { name: 'Bad Cal', holidayBehaviour: 'CLOSED', days: days.slice(0, 6) },
      }),
      params({ resource: 'calendars' }),
    );
    await expectApiError(badCal, 400, 'VALIDATION_ERROR');

    const calPatch = await itemRoute.PATCH(
      jsonRequest(`/api/v1/calendars/${cal.item.id}`, {
        method: 'PATCH',
        body: { holidayBehaviour: 'OPERATES' },
      }),
      params({ resource: 'calendars', id: cal.item.id }),
    );
    expect(calPatch.status).toBe(200);
    expect(
      (await readJson<ItemBody<{ holidayBehaviour: string }>>(calPatch)).item.holidayBehaviour,
    ).toBe('OPERATES');

    const procRes = await collectionRoute.POST(
      jsonRequest('/api/v1/processes', {
        method: 'POST',
        body: {
          brandId: 'brand-other',
          processTypeId: 'pt-min',
          name: 'Extra Process',
          calendarProfileId: cal.item.id,
          minStaffDefault: 2,
          shiftStart: '09:00',
          shiftEnd: '17:00',
        },
      }),
      params({ resource: 'processes' }),
    );
    expect(procRes.status).toBe(201);
    const proc = await readJson<ItemBody<{ id: string; minStaffDefault: number }>>(procRes);
    expect(proc.item.minStaffDefault).toBe(2);

    const badShift = await collectionRoute.POST(
      jsonRequest('/api/v1/processes', {
        method: 'POST',
        body: {
          brandId: 'brand-other',
          processTypeId: 'pt-min',
          name: 'Bad Shift',
          calendarProfileId: cal.item.id,
          minStaffDefault: 1,
          shiftStart: '18:00',
          shiftEnd: '09:00',
        },
      }),
      params({ resource: 'processes' }),
    );
    await expectApiError(badShift, 400, 'VALIDATION_ERROR');

    const procPatch = await itemRoute.PATCH(
      jsonRequest(`/api/v1/processes/${proc.item.id}`, {
        method: 'PATCH',
        body: { minStaffDefault: 1 },
      }),
      params({ resource: 'processes', id: proc.item.id }),
    );
    expect(procPatch.status).toBe(200);
    const procPatchBody = await readJson<ItemBody<{ minStaffDefault: number }>>(procPatch);
    expect(procPatchBody.item.minStaffDefault).toBe(1);
    expect(Array.isArray(procPatchBody.impact)).toBe(true);

    const procDelete = await itemRoute.DELETE(
      jsonRequest(`/api/v1/processes/${proc.item.id}`, { method: 'DELETE' }),
      params({ resource: 'processes', id: proc.item.id }),
    );
    expect(procDelete.status).toBe(204);
  });

  it('TC-22 creates, updates and deletes overrides, assignments and holidays', async () => {
    const overrideRes = await collectionRoute.POST(
      jsonRequest('/api/v1/requirement-overrides', {
        method: 'POST',
        body: { processId: 'proc-min', scope: 'DATE', date: '2026-12-05', minStaff: 0 },
      }),
      params({ resource: 'requirement-overrides' }),
    );
    expect(overrideRes.status).toBe(201);
    const override =
      await readJson<ItemBody<{ id: string; date: string; minStaff: number }>>(overrideRes);
    expect(override.item).toMatchObject({ date: '2026-12-05', minStaff: 0 });
    expect(Array.isArray(override.impact)).toBe(true);

    const dupOverride = await collectionRoute.POST(
      jsonRequest('/api/v1/requirement-overrides', {
        method: 'POST',
        body: { processId: 'proc-min', scope: 'DATE', date: '2026-12-05', minStaff: 1 },
      }),
      params({ resource: 'requirement-overrides' }),
    );
    await expectApiError(dupOverride, 409, 'CONFLICT');

    const badOverrideScope = await collectionRoute.POST(
      jsonRequest('/api/v1/requirement-overrides', {
        method: 'POST',
        body: {
          processId: 'proc-min',
          scope: 'DATE',
          date: '2026-12-06',
          weekday: 3,
          minStaff: 1,
        },
      }),
      params({ resource: 'requirement-overrides' }),
    );
    await expectApiError(badOverrideScope, 400, 'VALIDATION_ERROR');

    const emptyOverride = await collectionRoute.POST(
      jsonRequest('/api/v1/requirement-overrides', {
        method: 'POST',
        body: { processId: 'proc-min', scope: 'DATE', date: '2026-12-07' },
      }),
      params({ resource: 'requirement-overrides' }),
    );
    await expectApiError(emptyOverride, 400, 'VALIDATION_ERROR');

    const overridePatch = await itemRoute.PATCH(
      jsonRequest(`/api/v1/requirement-overrides/${override.item.id}`, {
        method: 'PATCH',
        body: { minStaff: 1 },
      }),
      params({ resource: 'requirement-overrides', id: override.item.id }),
    );
    expect(overridePatch.status).toBe(200);
    expect((await readJson<ItemBody<{ minStaff: number }>>(overridePatch)).item.minStaff).toBe(1);
    const overrideDelete = await itemRoute.DELETE(
      jsonRequest(`/api/v1/requirement-overrides/${override.item.id}`, { method: 'DELETE' }),
      params({ resource: 'requirement-overrides', id: override.item.id }),
    );
    expect(overrideDelete.status).toBe(204);

    const assignmentRes = await collectionRoute.POST(
      jsonRequest('/api/v1/assignments', {
        method: 'POST',
        body: {
          employeeId: 'emp-b',
          processId: 'proc-other',
          allocationPercent: 50,
          isBackupOnly: true,
        },
      }),
      params({ resource: 'assignments' }),
    );
    expect(assignmentRes.status).toBe(201);
    const assignment =
      await readJson<ItemBody<{ id: string; allocationPercent: number }>>(assignmentRes);
    expect(assignment.item.allocationPercent).toBe(50);

    const dupAssignment = await collectionRoute.POST(
      jsonRequest('/api/v1/assignments', {
        method: 'POST',
        body: { employeeId: 'emp-b', processId: 'proc-other', allocationPercent: 25 },
      }),
      params({ resource: 'assignments' }),
    );
    await expectApiError(dupAssignment, 409, 'CONFLICT');

    const assignmentPatch = await itemRoute.PATCH(
      jsonRequest(`/api/v1/assignments/${assignment.item.id}`, {
        method: 'PATCH',
        body: { allocationPercent: 75 },
      }),
      params({ resource: 'assignments', id: assignment.item.id }),
    );
    expect(assignmentPatch.status).toBe(200);
    expect(
      (await readJson<ItemBody<{ allocationPercent: number }>>(assignmentPatch)).item
        .allocationPercent,
    ).toBe(75);
    const assignmentDelete = await itemRoute.DELETE(
      jsonRequest(`/api/v1/assignments/${assignment.item.id}`, { method: 'DELETE' }),
      params({ resource: 'assignments', id: assignment.item.id }),
    );
    expect(assignmentDelete.status).toBe(204);

    const holidayRes = await collectionRoute.POST(
      jsonRequest('/api/v1/holidays', {
        method: 'POST',
        body: { date: '2026-12-31', name: 'Year End' },
      }),
      params({ resource: 'holidays' }),
    );
    expect(holidayRes.status).toBe(201);
    const holiday =
      await readJson<ItemBody<{ id: string; date: string; name: string }>>(holidayRes);
    expect(holiday.item).toMatchObject({ id: '2026-12-31', date: '2026-12-31', name: 'Year End' });

    const dupHoliday = await collectionRoute.POST(
      jsonRequest('/api/v1/holidays', {
        method: 'POST',
        body: { date: '2026-12-31', name: 'Duplicate' },
      }),
      params({ resource: 'holidays' }),
    );
    await expectApiError(dupHoliday, 409, 'CONFLICT');

    const badHoliday = await collectionRoute.POST(
      jsonRequest('/api/v1/holidays', {
        method: 'POST',
        body: { date: '2026-02-30', name: 'Not A Date' },
      }),
      params({ resource: 'holidays' }),
    );
    await expectApiError(badHoliday, 400, 'VALIDATION_ERROR');

    const holidayPatch = await itemRoute.PATCH(
      jsonRequest('/api/v1/holidays/2026-12-31', {
        method: 'PATCH',
        body: { name: 'Year End Day' },
      }),
      params({ resource: 'holidays', id: '2026-12-31' }),
    );
    expect(holidayPatch.status).toBe(200);
    expect((await readJson<ItemBody<{ name: string }>>(holidayPatch)).item.name).toBe(
      'Year End Day',
    );

    const holidayDelete = await itemRoute.DELETE(
      jsonRequest('/api/v1/holidays/2026-12-31', { method: 'DELETE' }),
      params({ resource: 'holidays', id: '2026-12-31' }),
    );
    expect(holidayDelete.status).toBe(204);

    const holidayMissing = await itemRoute.GET(
      jsonRequest('/api/v1/holidays/2026-12-31'),
      params({ resource: 'holidays', id: '2026-12-31' }),
    );
    await expectApiError(holidayMissing, 404, 'NOT_FOUND');
  });

  it('TC-22 reads and updates settings and rejects unsupported methods', async () => {
    const get = await collectionRoute.GET(
      jsonRequest('/api/v1/settings'),
      params({ resource: 'settings' }),
    );
    expect(get.status).toBe(200);
    const settings =
      await readJson<ItemBody<{ timezone: string; defaultWeeklyOffsPerWeek: number }>>(get);
    expect(settings.item).toMatchObject({ timezone: 'Asia/Kolkata', defaultWeeklyOffsPerWeek: 0 });

    const put = await collectionRoute.PUT(
      jsonRequest('/api/v1/settings', {
        method: 'PUT',
        body: { timezone: 'UTC', suggestionsPerConflict: 3 },
      }),
      params({ resource: 'settings' }),
    );
    expect(put.status).toBe(200);
    const putBody =
      await readJson<ItemBody<{ timezone: string; suggestionsPerConflict: number }>>(put);
    expect(putBody.item).toMatchObject({ timezone: 'UTC', suggestionsPerConflict: 3 });
    expect(putBody.impact).toEqual([]);

    const empty = await collectionRoute.PUT(
      jsonRequest('/api/v1/settings', { method: 'PUT', body: {} }),
      params({ resource: 'settings' }),
    );
    await expectApiError(empty, 400, 'VALIDATION_ERROR');

    const badQuota = await collectionRoute.PUT(
      jsonRequest('/api/v1/settings', {
        method: 'PUT',
        body: { defaultWeeklyOffsPerWeek: 8 },
      }),
      params({ resource: 'settings' }),
    );
    await expectApiError(badQuota, 400, 'VALIDATION_ERROR');

    const post = await collectionRoute.POST(
      jsonRequest('/api/v1/settings', { method: 'POST', body: { timezone: 'UTC' } }),
      params({ resource: 'settings' }),
    );
    await expectApiError(post, 405, 'METHOD_NOT_ALLOWED');

    const patch = await itemRoute.PATCH(
      jsonRequest('/api/v1/settings/timezone', { method: 'PATCH', body: { timezone: 'UTC' } }),
      params({ resource: 'settings', id: 'timezone' }),
    );
    await expectApiError(patch, 405, 'METHOD_NOT_ALLOWED');

    const del = await itemRoute.DELETE(
      jsonRequest('/api/v1/settings/timezone', { method: 'DELETE' }),
      params({ resource: 'settings', id: 'timezone' }),
    );
    await expectApiError(del, 405, 'METHOD_NOT_ALLOWED');
  });

  it('TC-22 lists employees in id order with a working cursor', async () => {
    const page1Res = await collectionRoute.GET(
      jsonRequest('/api/v1/employees?limit=2'),
      params({ resource: 'employees' }),
    );
    expect(page1Res.status).toBe(200);
    const page1 = await readJson<{ items: Array<{ id: string }>; nextCursor: string | null }>(
      page1Res,
    );
    expect(page1.items.map((item) => item.id)).toEqual(['emp-a', 'emp-b']);
    expect(page1.nextCursor).toBeTruthy();

    const page2Res = await collectionRoute.GET(
      jsonRequest(`/api/v1/employees?limit=2&cursor=${encodeURIComponent(page1.nextCursor ?? '')}`),
      params({ resource: 'employees' }),
    );
    const page2 = await readJson<{ items: Array<{ id: string }>; nextCursor: string | null }>(
      page2Res,
    );
    expect(page2.items.map((item) => item.id)).toEqual(['emp-c']);
    expect(page2.nextCursor).toBeNull();
  });

  it('TC-29 returns 404 for an unknown roster month', async () => {
    const response = await rosterRoute.GET(
      jsonRequest('/api/v1/rosters/2026-12'),
      params({ month: '2026-12' }),
    );
    await expectApiError(response, 404, 'NOT_FOUND');
  });
});

describeDb('TC-47 invalid config values', () => {
  beforeEach(async () => {
    await seedMinimalConfig();
  });

  it('TC-47 rejects out-of-range config fields with 400 and saves nothing', async () => {
    const cases: Array<{ resource: string; body: Record<string, unknown> }> = [
      {
        resource: 'employees',
        body: {
          fullName: 'Bad Weekday',
          employeeCode: 'EMP-W8',
          weeklyOffPolicy: 'FLEXIBLE',
          fixedWeeklyOffWeekdays: [8],
          preferredWeeklyOffWeekdays: [],
        },
      },
      {
        resource: 'employees',
        body: {
          fullName: 'Bad Quota',
          employeeCode: 'EMP-Q8',
          weeklyOffPolicy: 'FLEXIBLE',
          fixedWeeklyOffWeekdays: [],
          weeklyOffsPerWeek: 8,
          preferredWeeklyOffWeekdays: [],
        },
      },
      {
        resource: 'assignments',
        body: { employeeId: 'emp-a', processId: 'proc-other', allocationPercent: 0 },
      },
      {
        resource: 'assignments',
        body: { employeeId: 'emp-a', processId: 'proc-other', allocationPercent: 101 },
      },
      {
        resource: 'processes',
        body: {
          brandId: 'brand-other',
          processTypeId: 'pt-min',
          name: 'Bad Min Staff',
          calendarProfileId: 'cal-min',
          minStaffDefault: -1,
        },
      },
      {
        resource: 'processes',
        body: {
          brandId: 'brand-other',
          processTypeId: 'pt-min',
          name: 'Bad Shift',
          calendarProfileId: 'cal-min',
          minStaffDefault: 1,
          shiftStart: '18:00',
          shiftEnd: '09:00',
        },
      },
      {
        resource: 'processes',
        body: {
          brandId: 'brand-other',
          processTypeId: 'pt-min',
          name: 'Overnight Shift',
          calendarProfileId: 'cal-min',
          minStaffDefault: 1,
          shiftStart: '22:00',
          shiftEnd: '06:00',
        },
      },
      {
        resource: 'requirement-overrides',
        body: { processId: 'proc-min', scope: 'WEEKDAY', weekday: 8, minStaff: 1 },
      },
    ];
    for (const item of cases) {
      const response = await collectionRoute.POST(
        jsonRequest(`/api/v1/${item.resource}`, { method: 'POST', body: item.body }),
        params({ resource: item.resource }),
      );
      await expectApiError(response, 400, 'VALIDATION_ERROR');
    }

    const saved = await testPrisma().employee.findMany({ where: { employeeCode: 'EMP-Q8' } });
    expect(saved).toHaveLength(0);
    const assignments = await testPrisma().assignment.findMany({
      where: { employeeId: 'emp-a', processId: 'proc-other' },
    });
    expect(assignments).toHaveLength(0);
  });

  it('TC-47 rejects generating with no active employees', async () => {
    const moveLead = await itemRoute.PATCH(
      jsonRequest('/api/v1/pods/pod-min', {
        method: 'PATCH',
        body: { leadEmployeeId: null },
      }),
      params({ resource: 'pods', id: 'pod-min' }),
    );
    expect(moveLead.status).toBe(200);
    for (const id of ['emp-a', 'emp-b', 'emp-c']) {
      const response = await itemRoute.PATCH(
        jsonRequest(`/api/v1/employees/${id}`, {
          method: 'PATCH',
          body: { isActive: false },
        }),
        params({ resource: 'employees', id }),
      );
      expect(response.status).toBe(200);
    }
    const generate = await generateRoute.POST(
      jsonRequest('/api/v1/rosters/generate', {
        method: 'POST',
        body: { month: '2026-12', mode: 'FULL' },
      }),
    );
    const error = await expectApiError(generate, 400, 'VALIDATION_ERROR');
    expect(error.message).toContain('active employee');
  });
});

describeDb('TC-45 unique values and FK restrict at the API', () => {
  beforeEach(async () => {
    await seedMinimalConfig();
  });

  it('TC-45 returns 409 for duplicates and referenced deletes and 400 for bad leave dates', async () => {
    const dupCode = await collectionRoute.POST(
      jsonRequest('/api/v1/employees', {
        method: 'POST',
        body: {
          fullName: 'Duplicate',
          employeeCode: 'EMP-A',
          weeklyOffPolicy: 'FLEXIBLE',
          fixedWeeklyOffWeekdays: [],
          preferredWeeklyOffWeekdays: [],
        },
      }),
      params({ resource: 'employees' }),
    );
    await expectApiError(dupCode, 409, 'CONFLICT');

    const holiday1 = await collectionRoute.POST(
      jsonRequest('/api/v1/holidays', {
        method: 'POST',
        body: { date: '2026-12-31', name: 'One' },
      }),
      params({ resource: 'holidays' }),
    );
    expect(holiday1.status).toBe(201);
    const holiday2 = await collectionRoute.POST(
      jsonRequest('/api/v1/holidays', {
        method: 'POST',
        body: { date: '2026-12-31', name: 'Two' },
      }),
      params({ resource: 'holidays' }),
    );
    await expectApiError(holiday2, 409, 'CONFLICT');

    const dupAssignment = await collectionRoute.POST(
      jsonRequest('/api/v1/assignments', {
        method: 'POST',
        body: { employeeId: 'emp-a', processId: 'proc-min', allocationPercent: 50 },
      }),
      params({ resource: 'assignments' }),
    );
    await expectApiError(dupAssignment, 409, 'CONFLICT');

    const unavail1 = await collectionRoute.POST(
      jsonRequest('/api/v1/unavailability', {
        method: 'POST',
        body: { employeeId: 'emp-a', date: '2026-12-10' },
      }),
      params({ resource: 'unavailability' }),
    );
    expect(unavail1.status).toBe(201);
    const unavail2 = await collectionRoute.POST(
      jsonRequest('/api/v1/unavailability', {
        method: 'POST',
        body: { employeeId: 'emp-a', date: '2026-12-10' },
      }),
      params({ resource: 'unavailability' }),
    );
    await expectApiError(unavail2, 409, 'CONFLICT');

    const cancelledCompOff = await collectionRoute.POST(
      jsonRequest('/api/v1/comp-offs', {
        method: 'POST',
        body: { employeeId: 'emp-a', date: '2026-12-11', status: 'CANCELLED' },
      }),
      params({ resource: 'comp-offs' }),
    );
    expect(cancelledCompOff.status).toBe(201);
    const activeCompOff = await collectionRoute.POST(
      jsonRequest('/api/v1/comp-offs', {
        method: 'POST',
        body: { employeeId: 'emp-a', date: '2026-12-11', status: 'REQUESTED' },
      }),
      params({ resource: 'comp-offs' }),
    );
    expect(activeCompOff.status).toBe(201);
    const dupCompOff = await collectionRoute.POST(
      jsonRequest('/api/v1/comp-offs', {
        method: 'POST',
        body: { employeeId: 'emp-a', date: '2026-12-11', status: 'APPROVED' },
      }),
      params({ resource: 'comp-offs' }),
    );
    await expectApiError(dupCompOff, 409, 'CONFLICT');

    const badLeave = await collectionRoute.POST(
      jsonRequest('/api/v1/leaves', {
        method: 'POST',
        body: { employeeId: 'emp-a', startDate: '2026-12-12', endDate: '2026-12-11' },
      }),
      params({ resource: 'leaves' }),
    );
    await expectApiError(badLeave, 400, 'VALIDATION_ERROR');

    const deleteBrand = await itemRoute.DELETE(
      jsonRequest('/api/v1/brands/brand-min', { method: 'DELETE' }),
      params({ resource: 'brands', id: 'brand-min' }),
    );
    await expectApiError(deleteBrand, 409, 'CONFLICT');

    const deleteEmployee = await itemRoute.DELETE(
      jsonRequest('/api/v1/employees/emp-a', { method: 'DELETE' }),
      params({ resource: 'employees', id: 'emp-a' }),
    );
    await expectApiError(deleteEmployee, 409, 'CONFLICT');
  });

  it('TC-45 enforces CHECK, UNIQUE and FK constraints at the database layer', async () => {
    const prisma = testPrisma();
    const expectRejects = async (promise: Promise<unknown>) => {
      await expect(promise).rejects.toThrow();
    };

    // Employee policy and quota checks.
    await expectRejects(
      prisma.employee.create({
        data: {
          id: 'db-emp-bad-quota',
          fullName: 'Bad Quota',
          employeeCode: 'DB-Q8',
          weeklyOffPolicy: 'FLEXIBLE',
          fixedWeeklyOffWeekdays: '[]',
          weeklyOffsPerWeek: 8,
          preferredWeeklyOffWeekdays: '[]',
        },
      }),
    );
    await expectRejects(
      prisma.employee.create({
        data: {
          id: 'db-emp-bad-policy',
          fullName: 'Bad Policy',
          employeeCode: 'DB-P1',
          weeklyOffPolicy: 'BOGUS',
          fixedWeeklyOffWeekdays: '[]',
          preferredWeeklyOffWeekdays: '[]',
        },
      }),
    );

    // Calendar day weekday 1-7 and unique (profile, weekday).
    await expectRejects(
      prisma.calendarProfileDay.create({
        data: { calendarProfile: 'cal-min', weekday: 8, operates: true },
      }),
    );
    await expectRejects(
      prisma.calendarProfileDay.create({
        data: { calendarProfile: 'cal-min', weekday: 1, operates: true },
      }),
    );

    // Process min staff and shift checks.
    const baseProcess = {
      brand: 'brand-other',
      brandId: 'brand-other',
      processType: 'pt-min',
      processTypeId: 'pt-min',
      calendarProfile: 'cal-min',
      calendarProfileId: 'cal-min',
      minStaffDefault: 1,
    };
    await expectRejects(
      prisma.process.create({
        data: {
          ...baseProcess,
          name: 'DB Bad Min Staff',
          minStaffDefault: -1,
          shiftStart: '09:00',
          shiftEnd: '18:00',
        },
      }),
    );
    await expectRejects(
      prisma.process.create({
        data: {
          ...baseProcess,
          name: 'DB Bad Shift Order',
          shiftStart: '22:00',
          shiftEnd: '06:00',
        },
      }),
    );
    await expectRejects(
      prisma.process.create({
        data: { ...baseProcess, name: 'DB Half Shift', shiftStart: '09:00', shiftEnd: null },
      }),
    );

    // Requirement override scope and value checks.
    await expectRejects(
      prisma.requirementOverride.create({
        data: {
          process: 'proc-min',
          processId: 'proc-min',
          scope: 'DATE',
          date: null,
          weekday: 3,
          operates: true,
        },
      }),
    );
    await expectRejects(
      prisma.requirementOverride.create({
        data: {
          process: 'proc-min',
          processId: 'proc-min',
          scope: 'DATE',
          date: '2026-12-05',
          weekday: null,
          operates: null,
          minStaff: null,
        },
      }),
    );

    // Assignment allocation check.
    await expectRejects(
      prisma.assignment.create({
        data: {
          employee: 'emp-b',
          employeeId: 'emp-b',
          process: 'proc-other',
          processId: 'proc-other',
          allocationPercent: 0,
        },
      }),
    );

    // Leave dates and status checks.
    await expectRejects(
      prisma.leave.create({
        data: {
          employee: 'emp-a',
          employeeId: 'emp-a',
          startDate: '2026-12-12',
          endDate: '2026-12-11',
          status: 'APPROVED',
        },
      }),
    );
    await expectRejects(
      prisma.leave.create({
        data: {
          employee: 'emp-a',
          employeeId: 'emp-a',
          startDate: '2026-12-10',
          endDate: '2026-12-10',
          status: 'BOGUS',
        },
      }),
    );

    // Holiday format and unique date.
    await expectRejects(prisma.holiday.create({ data: { date: '2026-12-1', name: 'Bad' } }));
    await prisma.holiday.create({ data: { date: '2026-12-31', name: 'First' } });
    await expectRejects(prisma.holiday.create({ data: { date: '2026-12-31', name: 'Second' } }));

    // Roster month unique, revision/status checks.
    await prisma.roster.create({
      data: { id: 'db-roster', month: '2026-12', status: 'DRAFT', revision: 1 },
    });
    await expectRejects(
      prisma.roster.create({ data: { month: '2026-12', status: 'DRAFT', revision: 1 } }),
    );
    await expectRejects(
      prisma.roster.create({ data: { month: '2026-11', status: 'DRAFT', revision: 0 } }),
    );
    await expectRejects(
      prisma.roster.create({ data: { month: '2026-10', status: 'BOGUS', revision: 1 } }),
    );

    // Roster entry unique (HC-07), status and origin checks.
    const entryData = {
      roster: 'db-roster',
      rosterId: 'db-roster',
      employee: 'emp-a',
      employeeId: 'emp-a',
      date: '2026-12-01',
      status: 'WORKING',
      origin: 'GENERATED',
    };
    await prisma.rosterEntry.create({ data: entryData });
    await expectRejects(prisma.rosterEntry.create({ data: entryData }));
    await expectRejects(
      prisma.rosterEntry.create({ data: { ...entryData, date: '2026-12-02', status: 'BOGUS' } }),
    );
    await expectRejects(
      prisma.rosterEntry.create({ data: { ...entryData, date: '2026-12-03', origin: 'BOGUS' } }),
    );

    // Cover assignment allocation and origin checks.
    const coverData = {
      roster: 'db-roster',
      rosterId: 'db-roster',
      process: 'proc-min',
      processId: 'proc-min',
      employee: 'emp-b',
      employeeId: 'emp-b',
      date: '2026-12-01',
      allocationPercent: 50,
      origin: 'MANUAL',
    };
    await expectRejects(
      prisma.coverAssignment.create({ data: { ...coverData, allocationPercent: 0 } }),
    );
    await expectRejects(prisma.coverAssignment.create({ data: { ...coverData, origin: 'BOGUS' } }));

    // FK restrict blocks deleting referenced rows.
    await expectRejects(prisma.brand.delete({ where: { id: 'brand-min' } }));
    await expectRejects(prisma.employee.delete({ where: { id: 'emp-a' } }));
  });
});

describeDb('TC-48 employee deactivation', () => {
  beforeEach(async () => {
    await seedMinimalConfig();
  });

  it('TC-48 blocks deactivating an active pod lead and reverts rosters on deactivation', async () => {
    const gen = await generateRoute.POST(
      jsonRequest('/api/v1/rosters/generate', {
        method: 'POST',
        body: { month: '2026-12', mode: 'FULL' },
      }),
    );
    expect(gen.status).toBe(201);
    const publish = await publishRoute.POST(
      jsonRequest('/api/v1/rosters/2026-12/publish', {
        method: 'POST',
        body: { expectedRevision: 1 },
      }),
      params({ month: '2026-12' }),
    );
    expect(publish.status).toBe(200);

    const blocked = await itemRoute.PATCH(
      jsonRequest('/api/v1/employees/emp-a', {
        method: 'PATCH',
        body: { isActive: false },
      }),
      params({ resource: 'employees', id: 'emp-a' }),
    );
    const blockedError = await expectApiError(blocked, 409, 'CONFLICT');
    expect(blockedError.message).toContain('Minimal Pod');

    const stillActive = await itemRoute.GET(
      jsonRequest('/api/v1/employees/emp-a'),
      params({ resource: 'employees', id: 'emp-a' }),
    );
    expect((await readJson<ItemBody<{ isActive: boolean }>>(stillActive)).item.isActive).toBe(true);

    const moveLead = await itemRoute.PATCH(
      jsonRequest('/api/v1/pods/pod-min', {
        method: 'PATCH',
        body: { leadEmployeeId: 'emp-b' },
      }),
      params({ resource: 'pods', id: 'pod-min' }),
    );
    expect(moveLead.status).toBe(200);

    const deactivated = await itemRoute.PATCH(
      jsonRequest('/api/v1/employees/emp-a', {
        method: 'PATCH',
        body: { isActive: false },
      }),
      params({ resource: 'employees', id: 'emp-a' }),
    );
    expect(deactivated.status).toBe(200);
    const deactivatedBody = await readJson<{
      item: { isActive: boolean };
      impact: Array<{ month: string }>;
    }>(deactivated);
    expect(deactivatedBody.item.isActive).toBe(false);
    expect(deactivatedBody.impact.map((entry) => entry.month)).toEqual(['2026-12']);

    const rosterRes = await rosterRoute.GET(
      jsonRequest('/api/v1/rosters/2026-12'),
      params({ month: '2026-12' }),
    );
    const roster = await readJson<{
      roster: { status: string; revision: number; publishedAt: string | null };
      entries: Array<{ employeeId: string }>;
      conflicts: Array<{ code: string; scope: { processId?: string } }>;
    }>(rosterRes);
    expect(roster.roster).toMatchObject({
      status: 'DRAFT',
      publishedAt: null,
      revision: 3,
    });
    expect(roster.entries.some((entry) => entry.employeeId === 'emp-a')).toBe(false);
    expect(
      roster.conflicts.some(
        (conflict) =>
          conflict.code === 'UNSTAFFED_PROCESS' && conflict.scope.processId === 'proc-min',
      ),
    ).toBe(true);

    const reactivated = await itemRoute.PATCH(
      jsonRequest('/api/v1/employees/emp-a', {
        method: 'PATCH',
        body: { isActive: true },
      }),
      params({ resource: 'employees', id: 'emp-a' }),
    );
    expect(reactivated.status).toBe(200);
    const beforeRegenerate = await readJson<{ entries: Array<{ employeeId: string }> }>(
      await rosterRoute.GET(jsonRequest('/api/v1/rosters/2026-12'), params({ month: '2026-12' })),
    );
    expect(beforeRegenerate.entries.some((entry) => entry.employeeId === 'emp-a')).toBe(false);

    const regenerate = await generateRoute.POST(
      jsonRequest('/api/v1/rosters/generate', {
        method: 'POST',
        body: { month: '2026-12', mode: 'FULL', expectedRevision: 3 },
      }),
    );
    expect(regenerate.status).toBe(201);
    const regenerated = await readJson<{ entries: Array<{ employeeId: string }> }>(regenerate);
    expect(regenerated.entries.some((entry) => entry.employeeId === 'emp-a')).toBe(true);
  });

  it('TC-48 removes an inactive employee from covers and entries', async () => {
    const gen = await generateRoute.POST(
      jsonRequest('/api/v1/rosters/generate', {
        method: 'POST',
        body: { month: '2026-12', mode: 'FULL' },
      }),
    );
    expect(gen.status).toBe(201);
    const cover = await coversRoute.POST(
      jsonRequest('/api/v1/rosters/2026-12/covers', {
        method: 'POST',
        body: {
          expectedRevision: 1,
          processId: 'proc-min',
          employeeId: 'emp-b',
          date: '2026-12-05',
          allocationPercent: 50,
        },
      }),
      params({ month: '2026-12' }),
    );
    expect(cover.status).toBe(201);

    const publish = await publishRoute.POST(
      jsonRequest('/api/v1/rosters/2026-12/publish', {
        method: 'POST',
        body: { expectedRevision: 2 },
      }),
      params({ month: '2026-12' }),
    );
    expect(publish.status).toBe(200);

    const deactivated = await itemRoute.PATCH(
      jsonRequest('/api/v1/employees/emp-b', {
        method: 'PATCH',
        body: { isActive: false },
      }),
      params({ resource: 'employees', id: 'emp-b' }),
    );
    expect(deactivated.status).toBe(200);
    const deactivatedBody = await readJson<{
      item: { isActive: boolean };
      impact: Array<{ month: string }>;
    }>(deactivated);
    expect(deactivatedBody.item.isActive).toBe(false);
    expect(deactivatedBody.impact.map((entry) => entry.month)).toEqual(['2026-12']);

    const roster = await readJson<{
      roster: { status: string; revision: number };
      entries: Array<{ employeeId: string }>;
      covers: Array<{ employeeId: string }>;
    }>(await rosterRoute.GET(jsonRequest('/api/v1/rosters/2026-12'), params({ month: '2026-12' })));
    expect(roster.roster).toMatchObject({ status: 'DRAFT', revision: 4 });
    expect(roster.covers.some((item) => item.employeeId === 'emp-b')).toBe(false);
    expect(roster.entries.some((item) => item.employeeId === 'emp-b')).toBe(false);
  });
});

describeDb('TC-23 add data through the API without a code change', () => {
  beforeEach(async () => {
    await seedMinimalConfig();
  });

  it('TC-23 includes a new brand, pod, process type, process, calendar, employee and assignment in the next generate', async () => {
    const brandRes = await collectionRoute.POST(
      jsonRequest('/api/v1/brands', { method: 'POST', body: { name: 'Fresh Brand' } }),
      params({ resource: 'brands' }),
    );
    expect(brandRes.status).toBe(201);
    const brandId = (await readJson<ItemBody<{ id: string }>>(brandRes)).item.id;

    const podRes = await collectionRoute.POST(
      jsonRequest('/api/v1/pods', { method: 'POST', body: { name: 'Fresh Pod' } }),
      params({ resource: 'pods' }),
    );
    expect(podRes.status).toBe(201);
    const podId = (await readJson<ItemBody<{ id: string }>>(podRes)).item.id;

    const typeRes = await collectionRoute.POST(
      jsonRequest('/api/v1/process-types', { method: 'POST', body: { name: 'Fresh Type' } }),
      params({ resource: 'process-types' }),
    );
    expect(typeRes.status).toBe(201);
    const typeId = (await readJson<ItemBody<{ id: string }>>(typeRes)).item.id;

    const days = [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, operates: true }));
    const calRes = await collectionRoute.POST(
      jsonRequest('/api/v1/calendars', {
        method: 'POST',
        body: { name: 'Fresh Calendar', holidayBehaviour: 'OPERATES', days },
      }),
      params({ resource: 'calendars' }),
    );
    expect(calRes.status).toBe(201);
    const calId = (await readJson<ItemBody<{ id: string }>>(calRes)).item.id;

    const processRes = await collectionRoute.POST(
      jsonRequest('/api/v1/processes', {
        method: 'POST',
        body: {
          brandId,
          processTypeId: typeId,
          name: 'Fresh Process',
          calendarProfileId: calId,
          minStaffDefault: 1,
          shiftStart: '09:00',
          shiftEnd: '17:00',
        },
      }),
      params({ resource: 'processes' }),
    );
    expect(processRes.status).toBe(201);
    const processId = (await readJson<ItemBody<{ id: string }>>(processRes)).item.id;

    const employeeRes = await collectionRoute.POST(
      jsonRequest('/api/v1/employees', {
        method: 'POST',
        body: {
          fullName: 'Fresh Person',
          employeeCode: 'EMP-FRESH',
          podId,
          weeklyOffPolicy: 'FIXED_DAYS',
          fixedWeeklyOffWeekdays: [7],
          preferredWeeklyOffWeekdays: [],
        },
      }),
      params({ resource: 'employees' }),
    );
    expect(employeeRes.status).toBe(201);
    const employeeId = (await readJson<ItemBody<{ id: string }>>(employeeRes)).item.id;

    const assignmentRes = await collectionRoute.POST(
      jsonRequest('/api/v1/assignments', {
        method: 'POST',
        body: { employeeId, processId, allocationPercent: 100 },
      }),
      params({ resource: 'assignments' }),
    );
    expect(assignmentRes.status).toBe(201);

    const generate = await generateRoute.POST(
      jsonRequest('/api/v1/rosters/generate', {
        method: 'POST',
        body: { month: '2027-01', mode: 'FULL' },
      }),
    );
    expect(generate.status).toBe(201);
    const body = await readJson<{
      entries: Array<{ employeeId: string }>;
      coverage: { cells: Array<{ processId: string }> };
      conflicts: Array<{ code: string; scope: { processId?: string; date?: string } }>;
    }>(generate);
    expect(body.entries.filter((entry) => entry.employeeId === employeeId)).toHaveLength(31);
    expect(body.coverage.cells.some((cell) => cell.processId === processId)).toBe(true);
    const sundayConflict = body.conflicts.find(
      (conflict) => conflict.code === 'NO_COVERAGE' && conflict.scope.processId === processId,
    );
    expect(sundayConflict?.scope.date).toBe('2027-01-03');

    const list = await rostersRoute.GET(jsonRequest('/api/v1/rosters'));
    const listBody = await readJson<{ items: Array<{ month: string }> }>(list);
    expect(listBody.items.some((item) => item.month === '2027-01')).toBe(true);
  });
});
