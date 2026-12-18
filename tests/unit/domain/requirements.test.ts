import { describe, expect, it } from 'vitest';
import { computeCoverage, resolveLockedEntries, resolveRequirements } from '@/domain';
import {
  holiday,
  makeAssignment as fixtureAssignment,
  makeBrand as fixtureBrand,
  makeCalendar as fixtureCalendar,
  makeConfig as fixtureConfig,
  makeEmployee as fixtureEmployee,
  makePod as fixturePod,
  makeProcess as fixtureProcess,
  makeProcessType as fixtureProcessType,
  makeRoster,
} from '../../fixtures/mini';

describe('requirements and locked entries', () => {
  it('TC-04 resolves an always-open profile on holidays with default staff', () => {
    const config = fixtureConfig({
      brands: [fixtureBrand('b1')],
      calendarProfiles: [
        fixtureCalendar('c1', [true, true, true, true, true, true, true], 'OPERATES'),
      ],
      processes: [fixtureProcess('p1', 'b1', 'pt1', 'c1', { minStaffDefault: 2 })],
      holidays: [holiday('2026-12-25')],
    });
    const [req] = resolveRequirements(config, ['2026-12-25']);
    expect(req).toMatchObject({ operates: true, requiredStaff: 2 });
  });

  it('TC-05 gives PUBLIC_HOLIDAY before NON_OPERATING and keeps operating processes working', () => {
    const config = fixtureConfig({
      brands: [fixtureBrand('b1'), fixtureBrand('b2')],
      processTypes: [fixtureProcessType('pt1')],
      pods: [fixturePod('pod-1')],
      calendarProfiles: [
        fixtureCalendar('closed-weekday', [true, true, true, true, true, true, false], 'CLOSED'),
        fixtureCalendar('always', [true, true, true, true, true, true, true], 'OPERATES'),
      ],
      processes: [
        fixtureProcess('p-closed', 'b1', 'pt1', 'closed-weekday'),
        fixtureProcess('p-open', 'b2', 'pt1', 'always'),
      ],
      employees: [fixtureEmployee('e-closed'), fixtureEmployee('e-open')],
      assignments: [
        fixtureAssignment('a1', 'e-closed', 'p-closed'),
        fixtureAssignment('a2', 'e-open', 'p-open'),
      ],
      holidays: [holiday('2026-12-27')],
    });
    const locked = resolveLockedEntries(config, { leaves: [], compOffs: [], unavailability: [] }, [
      '2026-12-27',
    ]);
    expect(locked).toContainEqual({
      employeeId: 'e-closed',
      date: '2026-12-27',
      status: 'PUBLIC_HOLIDAY',
      origin: 'INPUT_LOCKED',
    });
    expect(locked.find((entry) => entry.employeeId === 'e-open')).toBeUndefined();
  });

  it('TC-06 applies rows 1-3 and 5-6, ignores inactive statuses and uses priority order', () => {
    const config = fixtureConfig({
      brands: [fixtureBrand('b1')],
      processTypes: [fixtureProcessType('pt1')],
      pods: [fixturePod('pod-1')],
      calendarProfiles: [
        fixtureCalendar('always', [true, true, true, true, true, true, true], 'OPERATES'),
      ],
      processes: [fixtureProcess('p1', 'b1', 'pt1', 'always')],
      employees: [fixtureEmployee('e1'), fixtureEmployee('e2')],
      assignments: [fixtureAssignment('a1', 'e1', 'p1'), fixtureAssignment('a2', 'e2', 'p1')],
    });
    const locked = resolveLockedEntries(
      config,
      {
        leaves: [
          {
            id: 'l1',
            employeeId: 'e1',
            startDate: '2026-12-10',
            endDate: '2026-12-10',
            status: 'APPROVED',
          },
          {
            id: 'l2',
            employeeId: 'e2',
            startDate: '2026-12-10',
            endDate: '2026-12-10',
            status: 'REQUESTED',
          },
          {
            id: 'l3',
            employeeId: 'e2',
            startDate: '2026-12-11',
            endDate: '2026-12-11',
            status: 'CANCELLED',
          },
        ],
        compOffs: [
          { id: 'c1', employeeId: 'e1', date: '2026-12-10', status: 'APPROVED' },
          { id: 'c2', employeeId: 'e2', date: '2026-12-11', status: 'APPROVED' },
          { id: 'c3', employeeId: 'e2', date: '2026-12-12', status: 'REJECTED' },
        ],
        unavailability: [
          { id: 'u1', employeeId: 'e1', date: '2026-12-11' },
          { id: 'u2', employeeId: 'e2', date: '2026-12-11' },
        ],
      },
      ['2026-12-10', '2026-12-11', '2026-12-12'],
    );
    expect(
      locked.find((entry) => entry.employeeId === 'e1' && entry.date === '2026-12-10')?.status,
    ).toBe('LEAVE');
    expect(
      locked.find((entry) => entry.employeeId === 'e1' && entry.date === '2026-12-11')?.status,
    ).toBe('UNAVAILABLE');
    expect(
      locked.find((entry) => entry.employeeId === 'e2' && entry.date === '2026-12-10'),
    ).toBeUndefined();
    expect(
      locked.find((entry) => entry.employeeId === 'e2' && entry.date === '2026-12-11')?.status,
    ).toBe('COMP_OFF');
    expect(
      locked.find((entry) => entry.employeeId === 'e2' && entry.date === '2026-12-12'),
    ).toBeUndefined();
  });

  it('TC-06 uses PUBLIC_HOLIDAY for closed calendars', () => {
    const config = fixtureConfig({
      brands: [fixtureBrand('b1')],
      processTypes: [fixtureProcessType('pt1')],
      pods: [fixturePod('pod-1')],
      calendarProfiles: [
        fixtureCalendar('closed', [false, false, false, false, false, false, false], 'CLOSED'),
      ],
      processes: [fixtureProcess('p1', 'b1', 'pt1', 'closed')],
      employees: [fixtureEmployee('e1')],
      assignments: [fixtureAssignment('a1', 'e1', 'p1')],
      holidays: [holiday('2026-12-25')],
    });
    const locked = resolveLockedEntries(config, { leaves: [], compOffs: [], unavailability: [] }, [
      '2026-12-25',
      '2026-12-24',
    ]);
    expect(locked.find((entry) => entry.date === '2026-12-25')?.status).toBe('PUBLIC_HOLIDAY');
    expect(locked.find((entry) => entry.date === '2026-12-24')?.status).toBe('NON_OPERATING');
  });

  it('TC-07 uses ISO weekday 7 for Sunday and closes on holidays', () => {
    const config = fixtureConfig({
      brands: [fixtureBrand('b1')],
      calendarProfiles: [
        fixtureCalendar('sun', [true, true, true, true, true, true, false], 'CLOSED'),
      ],
      processes: [fixtureProcess('p1', 'b1', 'pt1', 'sun')],
      holidays: [holiday('2026-12-25')],
    });
    const requirements = resolveRequirements(config, ['2026-12-06', '2026-12-07', '2026-12-25']);
    expect(requirements.find((item) => item.date === '2026-12-06')?.operates).toBe(false);
    expect(requirements.find((item) => item.date === '2026-12-07')?.operates).toBe(true);
    expect(requirements.find((item) => item.date === '2026-12-25')?.operates).toBe(false);
  });

  it('TC-08 follows the exact override and holiday order', () => {
    const config = fixtureConfig({
      brands: [fixtureBrand('b1')],
      calendarProfiles: [
        fixtureCalendar('cal', [true, true, false, true, true, true, true], 'CLOSED'),
      ],
      processes: [fixtureProcess('p1', 'b1', 'pt1', 'cal', { minStaffDefault: 2 })],
      holidays: [holiday('2026-12-18')],
      overrides: [
        {
          id: 'o1',
          processId: 'p1',
          scope: 'DATE',
          date: '2026-12-16',
          weekday: null,
          operates: true,
          minStaff: 5,
          reason: null,
        },
        {
          id: 'o2',
          processId: 'p1',
          scope: 'WEEKDAY',
          date: null,
          weekday: 3,
          operates: false,
          minStaff: 4,
          reason: null,
        },
        {
          id: 'o3',
          processId: 'p1',
          scope: 'WEEKDAY',
          date: null,
          weekday: 4,
          operates: null,
          minStaff: 4,
          reason: null,
        },
        {
          id: 'o4',
          processId: 'p1',
          scope: 'DATE',
          date: '2026-12-17',
          weekday: null,
          operates: false,
          minStaff: null,
          reason: null,
        },
      ],
    });
    const requirements = resolveRequirements(config, ['2026-12-16', '2026-12-17', '2026-12-18']);
    expect(requirements.find((item) => item.date === '2026-12-16')).toMatchObject({
      operates: true,
      requiredStaff: 5,
    });
    expect(requirements.find((item) => item.date === '2026-12-17')).toMatchObject({
      operates: false,
      requiredStaff: 0,
    });
    expect(requirements.find((item) => item.date === '2026-12-18')).toMatchObject({
      operates: false,
      requiredStaff: 0,
    });
  });

  it('TC-09 resolves two processes independently, allows minStaff 0 and ignores inactive records', () => {
    const config = fixtureConfig({
      brands: [fixtureBrand('b1'), fixtureBrand('b-inactive', { isActive: false })],
      processTypes: [fixtureProcessType('pt1')],
      pods: [fixturePod('pod-1')],
      calendarProfiles: [
        fixtureCalendar('open', [true, true, true, true, true, true, true], 'OPERATES'),
        fixtureCalendar('closed', [true, true, true, true, true, true, true], 'CLOSED'),
      ],
      processes: [
        fixtureProcess('p1', 'b1', 'pt1', 'open', { minStaffDefault: 2 }),
        fixtureProcess('p2', 'b1', 'pt1', 'closed', { minStaffDefault: 1 }),
        fixtureProcess('p-inactive', 'b1', 'pt1', 'open', { isActive: false }),
        fixtureProcess('p-brand-inactive', 'b-inactive', 'pt1', 'open'),
      ],
      overrides: [
        {
          id: 'o1',
          processId: 'p1',
          scope: 'DATE',
          date: '2026-12-16',
          weekday: null,
          operates: null,
          minStaff: 0,
          reason: null,
        },
      ],
      employees: [fixtureEmployee('e1')],
      assignments: [fixtureAssignment('a1', 'e1', 'p1')],
      holidays: [holiday('2026-12-25')],
    });
    const requirements = resolveRequirements(config, ['2026-12-16', '2026-12-25']);
    expect(
      requirements
        .filter((item) => item.processId === 'p1')
        .find((item) => item.date === '2026-12-16'),
    ).toMatchObject({ operates: true, requiredStaff: 0 });
    expect(
      requirements.find((item) => item.processId === 'p2' && item.date === '2026-12-25'),
    ).toMatchObject({ operates: false, requiredStaff: 0 });
    expect(
      requirements.some(
        (item) => item.processId === 'p-inactive' || item.processId === 'p-brand-inactive',
      ),
    ).toBe(false);

    const roster = makeRoster(config, '2026-12', { 'e1|2026-12-16': { status: 'WORKING' } });
    const coverage = computeCoverage(roster, config);
    expect(
      coverage.cells.find((cell) => cell.processId === 'p1' && cell.date === '2026-12-16')?.status,
    ).toBe('NOT_REQUIRED');
  });
});
