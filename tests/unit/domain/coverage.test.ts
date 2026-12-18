import { describe, expect, it } from 'vitest';
import { computeCoverage } from '@/domain';
import {
  makeAssignment,
  makeBrand,
  makeCalendar,
  makeConfig,
  makeEmployee,
  makePod,
  makeProcess,
  makeProcessType,
  makeRoster,
} from '../../fixtures/mini';

describe('coverage', () => {
  it('TC-32 counts distinct working employees, ignores allocation weight and backup-only, and resolves statuses', () => {
    const config = makeConfig({
      brands: [makeBrand('b1')],
      processTypes: [makeProcessType('pt1')],
      pods: [makePod('pod-1')],
      calendarProfiles: [makeCalendar('always')],
      processes: [makeProcess('p1', 'b1', 'pt1', 'always', { minStaffDefault: 2 })],
      employees: [
        makeEmployee('e1', { employeeCode: 'E1' }),
        makeEmployee('e2', { employeeCode: 'E2' }),
        makeEmployee('e3', { employeeCode: 'E3' }),
        makeEmployee('e4', { employeeCode: 'E4' }),
      ],
      assignments: [
        makeAssignment('a1', 'e1', 'p1', 100),
        makeAssignment('a2', 'e2', 'p1', 50),
        makeAssignment('a3', 'e3', 'p1', 100, true),
      ],
      overrides: [
        {
          id: 'o1',
          processId: 'p1',
          scope: 'DATE',
          date: '2026-12-16',
          weekday: null,
          operates: null,
          minStaff: 1,
          reason: null,
        },
        {
          id: 'o2',
          processId: 'p1',
          scope: 'DATE',
          date: '2026-12-17',
          weekday: null,
          operates: null,
          minStaff: 0,
          reason: null,
        },
        {
          id: 'o3',
          processId: 'p1',
          scope: 'DATE',
          date: '2026-12-18',
          weekday: null,
          operates: null,
          minStaff: 1,
          reason: null,
        },
      ],
    });
    const roster = makeRoster(
      config,
      '2026-12',
      {
        'e1|2026-12-15': { status: 'WORKING' },
        'e2|2026-12-15': { status: 'WORKING' },
        'e3|2026-12-15': { status: 'WORKING' },
        'e4|2026-12-15': { status: 'WORKING' },
        'e1|2026-12-16': { status: 'WEEKLY_OFF' },
        'e2|2026-12-16': { status: 'WEEKLY_OFF' },
        'e3|2026-12-16': { status: 'WORKING' },
        'e2|2026-12-17': { status: 'WORKING' },
        'e1|2026-12-18': { status: 'WORKING' },
        'e2|2026-12-18': { status: 'WORKING' },
      },
      [
        {
          processId: 'p1',
          employeeId: 'e3',
          date: '2026-12-16',
          allocationPercent: 50,
          origin: 'MANUAL',
        },
      ],
    );
    const matrix = computeCoverage(roster, config);
    const atMin = matrix.cells.find(
      (cell) => cell.processId === 'p1' && cell.date === '2026-12-15',
    );
    expect(atMin).toMatchObject({ required: 2, available: 2, status: 'AT_MINIMUM' });
    expect(atMin?.availableEmployeeIds).toEqual(['e1', 'e2']);

    const gap = matrix.cells.find((cell) => cell.processId === 'p1' && cell.date === '2026-12-16');
    expect(gap).toMatchObject({ required: 1, available: 1, status: 'AT_MINIMUM' });

    const covered = matrix.cells.find(
      (cell) => cell.processId === 'p1' && cell.date === '2026-12-18',
    );
    expect(covered?.status).toBe('COVERED');

    const notRequired = matrix.cells.find(
      (cell) => cell.processId === 'p1' && cell.date === '2026-12-17',
    );
    expect(notRequired?.status).toBe('NOT_REQUIRED');

    const brandDay = matrix.brandDays.find(
      (day) => day.brandId === 'b1' && day.date === '2026-12-16',
    );
    expect(brandDay?.status).toBe('AT_MINIMUM');

    const second = computeCoverage(roster, config);
    expect(second.cells.map((cell) => `${cell.processId}|${cell.date}|${cell.status}`)).toEqual(
      matrix.cells.map((cell) => `${cell.processId}|${cell.date}|${cell.status}`),
    );
  });

  it('TC-32 reports GAP and brand status is the worst operating process status', () => {
    const config = makeConfig({
      brands: [makeBrand('b1')],
      processTypes: [makeProcessType('pt1')],
      pods: [makePod('pod-1')],
      calendarProfiles: [makeCalendar('always')],
      processes: [
        makeProcess('p1', 'b1', 'pt1', 'always', { minStaffDefault: 1 }),
        makeProcess('p2', 'b1', 'pt1', 'always', { minStaffDefault: 1 }),
      ],
      employees: [makeEmployee('e1'), makeEmployee('e2'), makeEmployee('e3')],
      assignments: [
        makeAssignment('a1', 'e1', 'p1'),
        makeAssignment('a4', 'e1', 'p2'),
        makeAssignment('a2', 'e2', 'p2'),
        makeAssignment('a3', 'e3', 'p2'),
      ],
    });
    const roster = makeRoster(config, '2026-12', {
      'e1|2026-12-15': { status: 'WEEKLY_OFF' },
    });
    const matrix = computeCoverage(roster, config);
    expect(
      matrix.cells.find((cell) => cell.processId === 'p1' && cell.date === '2026-12-15')?.status,
    ).toBe('GAP');
    expect(
      matrix.cells.find((cell) => cell.processId === 'p2' && cell.date === '2026-12-15')?.status,
    ).toBe('COVERED');
    expect(
      matrix.brandDays.find((day) => day.brandId === 'b1' && day.date === '2026-12-15')?.status,
    ).toBe('GAP');
  });
});
