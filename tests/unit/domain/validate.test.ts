import { describe, expect, it } from 'vitest';
import { blockingErrors, canPublish, severityCounts, validate } from '@/domain';
import {
  holiday,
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

function baseConfig(overrides: Parameters<typeof makeConfig>[0] = {}) {
  return makeConfig({
    brands: [makeBrand('b1')],
    processTypes: [makeProcessType('pt1')],
    pods: [makePod('pod-1')],
    calendarProfiles: [makeCalendar('always')],
    ...overrides,
  });
}

describe('validator and conflicts', () => {
  it('TC-01 reports NO_COVERAGE when a required process has no available employee', () => {
    const config = baseConfig({
      processes: [makeProcess('p1', 'b1', 'pt1', 'always', { minStaffDefault: 1 })],
      employees: [makeEmployee('e1')],
      assignments: [makeAssignment('a1', 'e1', 'p1')],
    });
    const roster = makeRoster(config, '2026-12', { 'e1|2026-12-10': { status: 'LEAVE' } });
    const conflict = validate(roster, config).find(
      (item) => item.code === 'NO_COVERAGE' && item.scope.date === '2026-12-10',
    );
    expect(conflict).toBeDefined();
    expect(conflict?.severity).toBe('ERROR');
    expect(conflict?.requirementRef).toBe('HC-01');
    expect(conflict?.causes).toContainEqual({ type: 'LEAVE', employeeId: 'e1' });
  });

  it('TC-03 reports BELOW_MINIMUM with every non-working cause', () => {
    const config = baseConfig({
      processes: [makeProcess('p1', 'b1', 'pt1', 'always', { minStaffDefault: 2 })],
      employees: [makeEmployee('e1'), makeEmployee('e2')],
      assignments: [makeAssignment('a1', 'e1', 'p1'), makeAssignment('a2', 'e2', 'p1')],
    });
    const roster = makeRoster(config, '2026-12', {
      'e1|2026-12-15': { status: 'WEEKLY_OFF' },
      'e1|2026-12-16': { status: 'LEAVE' },
    });
    const off = validate(roster, config).find(
      (item) => item.code === 'BELOW_MINIMUM' && item.scope.date === '2026-12-15',
    );
    expect(off?.explanationParams).toMatchObject({ available: 1, required: 2 });
    expect(off?.causes).toContainEqual({ type: 'WEEKLY_OFF', employeeId: 'e1' });
    const leave = validate(roster, config).find(
      (item) => item.code === 'BELOW_MINIMUM' && item.scope.date === '2026-12-16',
    );
    expect(leave?.causes).toContainEqual({ type: 'LEAVE', employeeId: 'e1' });
  });

  it('TC-02 emits one CROSS_BRAND_GAP rollup, excludes it from counts and never blocks on it alone', () => {
    const config = makeConfig({
      brands: [makeBrand('b1'), makeBrand('b2')],
      processTypes: [makeProcessType('pt1')],
      pods: [makePod('pod-1')],
      calendarProfiles: [makeCalendar('always')],
      processes: [
        makeProcess('p1', 'b1', 'pt1', 'always', { shiftStart: '09:00', shiftEnd: '12:00' }),
        makeProcess('p2', 'b2', 'pt1', 'always', { shiftStart: '13:00', shiftEnd: '18:00' }),
      ],
      employees: [makeEmployee('e1')],
      assignments: [makeAssignment('a1', 'e1', 'p1', 50), makeAssignment('a2', 'e1', 'p2', 50)],
    });
    const roster = makeRoster(config, '2026-12', { 'e1|2026-12-16': { status: 'WEEKLY_OFF' } });
    const conflicts = validate(roster, config);
    const shortfalls = conflicts.filter(
      (item) => item.code === 'NO_COVERAGE' && item.scope.date === '2026-12-16',
    );
    expect(shortfalls).toHaveLength(2);
    const rollup = conflicts.find((item) => item.code === 'CROSS_BRAND_GAP');
    expect(rollup).toMatchObject({
      isRollup: true,
      severity: 'ERROR',
      scope: { date: '2026-12-16', employeeId: 'e1', brandIds: ['b1', 'b2'] },
    });
    expect(rollup?.causes).toEqual([{ type: 'WEEKLY_OFF', employeeId: 'e1' }]);
    expect(severityCounts(conflicts).errors).toBe(2);
    expect(blockingErrors(conflicts)).toHaveLength(2);
    expect(canPublish(conflicts)).toBe(false);
    expect(canPublish([rollup!])).toBe(true);

    const oneBrandConfig = {
      ...config,
      processes: [config.processes[0]!],
      brands: [config.brands[0]!],
      assignments: [config.assignments[0]!],
    };
    expect(validate(roster, oneBrandConfig).some((item) => item.code === 'CROSS_BRAND_GAP')).toBe(
      false,
    );
  });

  it('TC-10 checks HC-05 overlap, 100% allowance, no-window overlap, covers and backup-only rules', () => {
    const overlapConfig = makeConfig({
      brands: [makeBrand('b1')],
      processTypes: [makeProcessType('pt1')],
      pods: [makePod('pod-1')],
      calendarProfiles: [makeCalendar('always')],
      processes: [
        makeProcess('p1', 'b1', 'pt1', 'always', { shiftStart: '09:00', shiftEnd: '18:00' }),
        makeProcess('p2', 'b1', 'pt1', 'always', { shiftStart: '10:00', shiftEnd: '19:00' }),
      ],
      employees: [makeEmployee('e1')],
      assignments: [makeAssignment('a1', 'e1', 'p1', 60), makeAssignment('a2', 'e1', 'p2', 50)],
    });
    expect(
      validate(makeRoster(overlapConfig, '2026-12'), overlapConfig).some(
        (item) => item.code === 'OVERLAPPING_ASSIGNMENT',
      ),
    ).toBe(true);

    const equalConfig = {
      ...overlapConfig,
      assignments: [makeAssignment('a1', 'e1', 'p1', 50), makeAssignment('a2', 'e1', 'p2', 50)],
    };
    expect(
      validate(makeRoster(equalConfig, '2026-12'), equalConfig).some(
        (item) => item.code === 'OVERLAPPING_ASSIGNMENT',
      ),
    ).toBe(false);

    const separateConfig = {
      ...overlapConfig,
      processes: [
        makeProcess('p1', 'b1', 'pt1', 'always', { shiftStart: '09:00', shiftEnd: '12:00' }),
        makeProcess('p2', 'b1', 'pt1', 'always', { shiftStart: '13:00', shiftEnd: '18:00' }),
      ],
      assignments: [makeAssignment('a1', 'e1', 'p1', 60), makeAssignment('a2', 'e1', 'p2', 60)],
    };
    expect(
      validate(makeRoster(separateConfig, '2026-12'), separateConfig).some(
        (item) => item.code === 'OVERLAPPING_ASSIGNMENT',
      ),
    ).toBe(false);

    const noWindowConfig = {
      ...overlapConfig,
      processes: [
        makeProcess('p1', 'b1', 'pt1', 'always', { shiftStart: null, shiftEnd: null }),
        makeProcess('p2', 'b1', 'pt1', 'always', { shiftStart: '09:00', shiftEnd: '18:00' }),
      ],
      assignments: [makeAssignment('a1', 'e1', 'p1', 70), makeAssignment('a2', 'e1', 'p2', 40)],
    };
    expect(
      validate(makeRoster(noWindowConfig, '2026-12'), noWindowConfig).some(
        (item) => item.code === 'OVERLAPPING_ASSIGNMENT',
      ),
    ).toBe(true);

    const coverConfig = {
      ...overlapConfig,
      processes: [
        makeProcess('p1', 'b1', 'pt1', 'always'),
        makeProcess('p2', 'b1', 'pt1', 'always'),
      ],
      assignments: [makeAssignment('a1', 'e1', 'p1', 60)],
    };
    const coveredRoster = makeRoster(coverConfig, '2026-12', {}, [
      {
        processId: 'p2',
        employeeId: 'e1',
        date: '2026-12-16',
        allocationPercent: 50,
        origin: 'MANUAL',
      },
    ]);
    expect(
      validate(coveredRoster, coverConfig).some(
        (item) =>
          item.code === 'OVERLAPPING_ASSIGNMENT' &&
          item.scope.date === '2026-12-16' &&
          item.scope.employeeId === 'e1',
      ),
    ).toBe(true);

    const backupConfig = {
      ...overlapConfig,
      assignments: [
        makeAssignment('a1', 'e1', 'p1', 100),
        makeAssignment('a2', 'e1', 'p2', 100, true),
      ],
    };
    expect(
      validate(makeRoster(backupConfig, '2026-12'), backupConfig).some(
        (item) => item.code === 'OVERLAPPING_ASSIGNMENT',
      ),
    ).toBe(false);

    const sundayCalendar = makeCalendar(
      'sun',
      [true, true, true, true, true, true, false],
      'CLOSED',
    );
    const nonOperatingConfig = {
      ...overlapConfig,
      calendarProfiles: [makeCalendar('always'), sundayCalendar],
      processes: [makeProcess('p1', 'b1', 'pt1', 'always'), makeProcess('p2', 'b1', 'pt1', 'sun')],
      assignments: [makeAssignment('a1', 'e1', 'p1', 100)],
    };
    const nonOperatingRoster = makeRoster(nonOperatingConfig, '2026-12', {}, [
      {
        processId: 'p2',
        employeeId: 'e1',
        date: '2026-12-06',
        allocationPercent: 50,
        origin: 'MANUAL',
      },
    ]);
    const conflicts = validate(nonOperatingRoster, nonOperatingConfig);
    expect(
      conflicts.some(
        (item) => item.code === 'OVERLAPPING_ASSIGNMENT' && item.scope.date === '2026-12-06',
      ),
    ).toBe(false);
    expect(
      conflicts.some(
        (item) =>
          item.code === 'COVER_NOT_REQUIRED' &&
          item.severity === 'WARNING' &&
          item.scope.date === '2026-12-06',
      ),
    ).toBe(true);
  });

  it('TC-11 reports UNSTAFFED_PROCESS only for active processes without active regular assignees', () => {
    const config = baseConfig({
      processes: [
        makeProcess('p1', 'b1', 'pt1', 'always'),
        makeProcess('p2', 'b1', 'pt1', 'always', { isActive: false }),
      ],
      employees: [makeEmployee('e1'), makeEmployee('e2', { isActive: false })],
      assignments: [makeAssignment('a1', 'e1', 'p1', 100, true), makeAssignment('a2', 'e2', 'p1')],
    });
    const conflicts = validate(makeRoster(config, '2026-12'), config);
    expect(
      conflicts
        .filter((item) => item.code === 'UNSTAFFED_PROCESS')
        .map((item) => item.scope.processId),
    ).toEqual(['p1']);
  });

  it('TC-12 emits INFEASIBLE_REQUIREMENT with the required de-duplication rules', () => {
    const config = baseConfig({
      processes: [makeProcess('p1', 'b1', 'pt1', 'always', { minStaffDefault: 2 })],
      employees: [makeEmployee('e1'), makeEmployee('e2')],
      assignments: [makeAssignment('a1', 'e1', 'p1'), makeAssignment('a2', 'e2', 'p1')],
    });
    const shortConfig = {
      ...config,
      employees: [makeEmployee('e1')],
      assignments: [makeAssignment('a1', 'e1', 'p1')],
    };
    const workingConflicts = validate(makeRoster(shortConfig, '2026-12'), shortConfig).filter(
      (item) => item.severity === 'ERROR',
    );
    expect(
      workingConflicts.some(
        (item) => item.code === 'INFEASIBLE_REQUIREMENT' && item.scope.date === '2026-12-16',
      ),
    ).toBe(true);
    expect(
      workingConflicts.some(
        (item) => item.code === 'NO_COVERAGE' && item.scope.date === '2026-12-16',
      ),
    ).toBe(false);
    expect(
      workingConflicts.some(
        (item) => item.code === 'BELOW_MINIMUM' && item.scope.date === '2026-12-16',
      ),
    ).toBe(false);

    const leaveRoster = makeRoster(shortConfig, '2026-12', {
      'e1|2026-12-16': { status: 'LEAVE' },
    });
    const leaveErrors = validate(leaveRoster, shortConfig).filter(
      (item) => item.severity === 'ERROR' && item.scope.date === '2026-12-16',
    );
    expect(leaveErrors.some((item) => item.code === 'NO_COVERAGE')).toBe(true);
    expect(leaveErrors.some((item) => item.code === 'INFEASIBLE_REQUIREMENT')).toBe(true);
    expect(leaveErrors.filter((item) => item.code === 'NO_COVERAGE')).toHaveLength(1);

    const fullConfig = {
      ...config,
      assignments: [makeAssignment('a1', 'e1', 'p1'), makeAssignment('a2', 'e2', 'p1')],
    };
    expect(
      validate(makeRoster(fullConfig, '2026-12'), fullConfig).some(
        (item) =>
          item.code === 'INFEASIBLE_REQUIREMENT' ||
          item.code === 'NO_COVERAGE' ||
          item.code === 'BELOW_MINIMUM',
      ),
    ).toBe(false);
  });

  it('TC-13 keeps PREFERENCE_VIOLATED as a WARNING that never blocks publishing', () => {
    const config = baseConfig({
      processes: [makeProcess('p1', 'b1', 'pt1', 'always', { minStaffDefault: 1 })],
      employees: [makeEmployee('e1', { preferredWeeklyOffWeekdays: [2] }), makeEmployee('e2')],
      assignments: [makeAssignment('a1', 'e1', 'p1'), makeAssignment('a2', 'e2', 'p1')],
    });
    const roster = makeRoster(config, '2026-12', { 'e1|2026-12-16': { status: 'WEEKLY_OFF' } });
    const conflicts = validate(roster, config);
    const pref = conflicts.find(
      (item) => item.code === 'PREFERENCE_VIOLATED' && item.scope.date === '2026-12-16',
    );
    expect(pref?.severity).toBe('WARNING');
    expect(canPublish(conflicts)).toBe(true);
  });

  it('TC-15 reports COVER_NOT_REQUIRED and single-point-of-failure INFO correctly', () => {
    const config = baseConfig({
      brands: [makeBrand('b1'), makeBrand('b-multi')],
      processes: [
        makeProcess('p1', 'b1', 'pt1', 'always', { minStaffDefault: 1 }),
        makeProcess('p2', 'b-multi', 'pt1', 'always', { minStaffDefault: 1 }),
      ],
      overrides: [
        {
          id: 'o1',
          processId: 'p1',
          scope: 'DATE',
          date: '2026-12-16',
          weekday: null,
          operates: true,
          minStaff: 0,
          reason: null,
        },
      ],
      employees: [makeEmployee('e1'), makeEmployee('e2'), makeEmployee('e3')],
      assignments: [
        makeAssignment('a1', 'e1', 'p1'),
        makeAssignment('a2', 'e2', 'p2', 50),
        makeAssignment('a3', 'e3', 'p2', 50),
      ],
    });
    const roster = makeRoster(config, '2026-12', {}, [
      {
        processId: 'p1',
        employeeId: 'e2',
        date: '2026-12-16',
        allocationPercent: 50,
        origin: 'MANUAL',
      },
    ]);
    const conflicts = validate(roster, config);
    expect(
      conflicts.find(
        (item) => item.code === 'COVER_NOT_REQUIRED' && item.scope.date === '2026-12-16',
      )?.severity,
    ).toBe('WARNING');
    const spof = conflicts.filter((item) => item.code === 'SINGLE_POINT_OF_FAILURE');
    expect(spof).toHaveLength(1);
    expect(spof[0]).toMatchObject({ severity: 'INFO', scope: { brandId: 'b1' } });
    expect(spof[0]?.scope.date).toBeUndefined();
    expect(canPublish(conflicts)).toBe(true);

    const unstaffed = baseConfig({
      brands: [makeBrand('b2')],
      processes: [makeProcess('p3', 'b2', 'pt1', 'always')],
      employees: [makeEmployee('e1')],
      assignments: [],
    });
    expect(
      validate(makeRoster(unstaffed, '2026-12'), unstaffed).some(
        (item) => item.code === 'SINGLE_POINT_OF_FAILURE',
      ),
    ).toBe(false);
  });

  it('TC-38 scoped validation equals full validation restricted to the affected scope', () => {
    const config = baseConfig({
      processes: [
        makeProcess('p1', 'b1', 'pt1', 'always', { minStaffDefault: 1 }),
        makeProcess('p2', 'b1', 'pt1', 'always', { minStaffDefault: 1 }),
      ],
      employees: [makeEmployee('e1'), makeEmployee('e2')],
      assignments: [
        makeAssignment('a1', 'e1', 'p1'),
        makeAssignment('a2', 'e2', 'p1'),
        makeAssignment('a3', 'e2', 'p2'),
      ],
    });
    const roster = makeRoster(config, '2026-12', { 'e1|2026-12-16': { status: 'LEAVE' } });
    const scope = { dates: ['2026-12-16'], employeeIds: ['e1'], processIds: ['p1'] };
    const full = validate(roster, config);
    const scoped = validate(roster, config, scope);
    const inScope = (conflict: (typeof full)[number]) => {
      const dateMatch = conflict.scope.date === '2026-12-16';
      const employeeMatch =
        conflict.scope.employeeId === 'e1' ||
        conflict.causes.some((cause) => cause.employeeId === 'e1');
      const processMatch =
        conflict.scope.processId === undefined || conflict.scope.processId === 'p1';
      return dateMatch && employeeMatch && processMatch;
    };
    const expected = full.filter(inScope);
    expect(scoped.map((item) => item.id)).toEqual(expected.map((item) => item.id));

    const edited = makeRoster(config, '2026-12', { 'e1|2026-12-16': { status: 'WEEKLY_OFF' } });
    const fullAfter = validate(edited, config);
    const scopedAfter = validate(edited, config, scope);
    expect(scopedAfter.map((item) => item.id)).toEqual(
      fullAfter.filter(inScope).map((item) => item.id),
    );
  });

  it('TC-41 produces cross-brand causes and one rollup only for the cross-brand employee', () => {
    const config = makeConfig({
      brands: [makeBrand('b1'), makeBrand('b2')],
      processTypes: [makeProcessType('pt1')],
      pods: [makePod('pod-1')],
      calendarProfiles: [makeCalendar('always')],
      processes: [
        makeProcess('p1', 'b1', 'pt1', 'always', { shiftStart: '09:00', shiftEnd: '12:00' }),
        makeProcess('p2', 'b2', 'pt1', 'always', { shiftStart: '13:00', shiftEnd: '18:00' }),
        makeProcess('p3', 'b1', 'pt1', 'always', { shiftStart: '13:00', shiftEnd: '18:00' }),
      ],
      employees: [makeEmployee('e1'), makeEmployee('e2')],
      assignments: [
        makeAssignment('a1', 'e1', 'p1', 50),
        makeAssignment('a2', 'e1', 'p2', 50),
        makeAssignment('a3', 'e2', 'p3'),
      ],
    });
    const roster = makeRoster(config, '2026-12', {
      'e1|2026-12-16': { status: 'LEAVE' },
      'e2|2026-12-16': { status: 'LEAVE' },
    });
    const conflicts = validate(roster, config);
    const shortfalls = conflicts.filter(
      (item) =>
        (item.code === 'NO_COVERAGE' || item.code === 'BELOW_MINIMUM') &&
        item.scope.date === '2026-12-16',
    );
    expect(shortfalls).toHaveLength(3);
    expect(shortfalls.every((item) => item.causes.length === 1)).toBe(true);
    const rollups = conflicts.filter((item) => item.code === 'CROSS_BRAND_GAP');
    expect(rollups).toHaveLength(1);
    expect(rollups[0]).toMatchObject({ scope: { employeeId: 'e1', brandIds: ['b1', 'b2'] } });
  });

  it('TC-42 isolates the month and gives the same result after shuffling inputs', () => {
    const config = baseConfig({
      processes: [
        makeProcess('p1', 'b1', 'pt1', 'always'),
        makeProcess('p2', 'b1', 'pt1', 'always'),
      ],
      employees: [makeEmployee('e1'), makeEmployee('e2')],
      assignments: [makeAssignment('a1', 'e1', 'p1'), makeAssignment('a2', 'e2', 'p2')],
      holidays: [holiday('2026-12-25')],
    });
    const roster = makeRoster(config, '2026-12', { 'e1|2026-12-16': { status: 'LEAVE' } });
    roster.entries.push({
      employeeId: 'e1',
      date: '2027-01-01',
      status: 'LEAVE',
      origin: 'MANUAL',
    });
    const first = validate(roster, config);
    expect(first.every((item) => !item.scope.date || item.scope.date.startsWith('2026-12'))).toBe(
      true,
    );

    const shuffledConfig = makeConfig({
      ...config,
      employees: [...config.employees].reverse(),
      processes: [...config.processes].reverse(),
      assignments: [...config.assignments].reverse(),
      holidays: [...config.holidays].reverse(),
      calendarProfiles: [...config.calendarProfiles].reverse(),
      brands: [...config.brands].reverse(),
      pods: [...config.pods].reverse(),
      processTypes: [...config.processTypes].reverse(),
    });
    const shuffledRoster = { ...roster, entries: [...roster.entries].reverse() };
    expect(validate(shuffledRoster, shuffledConfig).map((item) => item.id)).toEqual(
      first.map((item) => item.id),
    );
  });
});
