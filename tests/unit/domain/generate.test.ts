import { describe, expect, it } from 'vitest';
import { generate, validate } from '@/domain';
import {
  baseSettings,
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

describe('generator', () => {
  it('TC-16 is deterministic across repeated runs and shuffled input arrays', () => {
    const config = baseConfig({
      settings: { ...baseSettings, generatorUsesBackupCover: true, maxRepairIterations: 5 },
      processes: [makeProcess('p1', 'b1', 'pt1', 'always', { minStaffDefault: 1 })],
      employees: [
        makeEmployee('e1', {
          employeeCode: 'E1',
          weeklyOffsPerWeek: 1,
          preferredWeeklyOffWeekdays: [3],
        }),
        makeEmployee('e2', {
          employeeCode: 'E2',
          weeklyOffsPerWeek: 1,
          preferredWeeklyOffWeekdays: [4],
        }),
        makeEmployee('b1', { employeeCode: 'B1' }),
      ],
      assignments: [
        makeAssignment('a1', 'e1', 'p1'),
        makeAssignment('a2', 'e2', 'p1'),
        makeAssignment('a3', 'b1', 'p1', 100, true),
      ],
    });
    const inputs = { leaves: [], compOffs: [], unavailability: [] };
    const first = generate(config, inputs, { month: '2026-12', mode: 'FULL' });
    const second = generate(config, inputs, { month: '2026-12', mode: 'FULL' });
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));

    const shuffled = {
      ...config,
      employees: [...config.employees].reverse(),
      assignments: [...config.assignments].reverse(),
      brands: [...config.brands].reverse(),
      processes: [...config.processes].reverse(),
      pods: [...config.pods].reverse(),
      processTypes: [...config.processTypes].reverse(),
      calendarProfiles: [...config.calendarProfiles].reverse(),
    };
    const third = generate(shuffled, inputs, { month: '2026-12', mode: 'FULL' });
    expect(JSON.stringify(third)).toBe(JSON.stringify(first));
  });

  it('TC-17 moves an off away from an infeasible preferred day and records the preference warning', () => {
    const config = baseConfig({
      processes: [makeProcess('p1', 'b1', 'pt1', 'always', { minStaffDefault: 1 })],
      employees: [
        makeEmployee('e1', {
          employeeCode: 'E1',
          weeklyOffsPerWeek: 1,
          preferredWeeklyOffWeekdays: [1],
        }),
        makeEmployee('e2', {
          employeeCode: 'E2',
          weeklyOffPolicy: 'FIXED_DAYS',
          fixedWeeklyOffWeekdays: [1],
        }),
      ],
      assignments: [makeAssignment('a1', 'e1', 'p1'), makeAssignment('a2', 'e2', 'p1')],
    });
    const result = generate(
      config,
      { leaves: [], compOffs: [], unavailability: [] },
      { month: '2026-12', mode: 'FULL' },
    );
    const e1Offs = result.roster.entries.filter(
      (entry) => entry.employeeId === 'e1' && entry.status === 'WEEKLY_OFF',
    );
    expect(e1Offs.length).toBeGreaterThan(0);
    expect(
      e1Offs.every(
        (entry) => !['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28'].includes(entry.date),
      ),
    ).toBe(true);
    expect(
      result.conflicts.some(
        (conflict) => conflict.code === 'PREFERENCE_VIOLATED' && conflict.scope.employeeId === 'e1',
      ),
    ).toBe(true);

    const feasible = baseConfig({
      settings: { ...baseSettings, defaultWeeklyOffsPerWeek: 0 },
      processes: [makeProcess('p1', 'b1', 'pt1', 'always', { minStaffDefault: 1 })],
      employees: [
        makeEmployee('e1', {
          employeeCode: 'E1',
          weeklyOffsPerWeek: 1,
          preferredWeeklyOffWeekdays: [2],
        }),
        makeEmployee('e2', { employeeCode: 'E2' }),
      ],
      assignments: [makeAssignment('a1', 'e1', 'p1'), makeAssignment('a2', 'e2', 'p1')],
    });
    const feasibleResult = generate(
      feasible,
      { leaves: [], compOffs: [], unavailability: [] },
      { month: '2026-12', mode: 'FULL' },
    );
    const preferredOffs = feasibleResult.roster.entries.filter(
      (entry) => entry.employeeId === 'e1' && entry.status === 'WEEKLY_OFF',
    );
    expect(preferredOffs.length).toBeGreaterThan(0);
    expect(
      preferredOffs.every((entry) => new Date(`${entry.date}T00:00:00Z`).getUTCDay() === 2),
    ).toBe(true);
    expect(
      feasibleResult.conflicts.some(
        (conflict) => conflict.code === 'PREFERENCE_VIOLATED' && conflict.scope.employeeId === 'e1',
      ),
    ).toBe(false);
  });

  it('TC-20 handles FULL, PRESERVE_MANUAL, REPAIR_WINDOW and invalid windows', () => {
    const config = baseConfig({
      settings: { ...baseSettings, defaultWeeklyOffsPerWeek: 0 },
      processes: [makeProcess('p1', 'b1', 'pt1', 'always', { minStaffDefault: 1 })],
      employees: [
        makeEmployee('e1', { employeeCode: 'E1' }),
        makeEmployee('e2', { employeeCode: 'E2' }),
      ],
      assignments: [makeAssignment('a1', 'e1', 'p1'), makeAssignment('a2', 'e2', 'p1')],
    });
    const inputs = {
      leaves: [
        {
          id: 'l1',
          employeeId: 'e1',
          startDate: '2026-12-10',
          endDate: '2026-12-10',
          status: 'APPROVED' as const,
        },
      ],
      compOffs: [],
      unavailability: [],
    };
    const existing = makeRoster(config, '2026-12', {
      'e1|2026-12-10': { status: 'WEEKLY_OFF', origin: 'MANUAL' },
      'e1|2026-12-16': { status: 'WEEKLY_OFF', origin: 'MANUAL' },
      'e1|2026-12-20': { status: 'WEEKLY_OFF', origin: 'GENERATED' },
      'e2|2026-12-15': { status: 'WEEKLY_OFF', origin: 'GENERATED' },
    });

    const full = generate(config, inputs, { month: '2026-12', mode: 'FULL', existing });
    expect(
      full.roster.entries.find((entry) => entry.employeeId === 'e1' && entry.date === '2026-12-10'),
    ).toMatchObject({ status: 'LEAVE', origin: 'INPUT_LOCKED' });
    expect(full.roster.entries.some((entry) => entry.origin === 'MANUAL')).toBe(false);
    expect(
      full.roster.entries.find((entry) => entry.employeeId === 'e1' && entry.date === '2026-12-16')
        ?.status,
    ).toBe('WORKING');

    const preserve = generate(config, inputs, {
      month: '2026-12',
      mode: 'PRESERVE_MANUAL',
      existing,
    });
    expect(
      preserve.roster.entries.find(
        (entry) => entry.employeeId === 'e1' && entry.date === '2026-12-10',
      ),
    ).toMatchObject({ status: 'LEAVE', origin: 'INPUT_LOCKED' });
    expect(
      preserve.roster.entries.find(
        (entry) => entry.employeeId === 'e1' && entry.date === '2026-12-16',
      ),
    ).toMatchObject({ status: 'WEEKLY_OFF', origin: 'MANUAL' });

    const repair = generate(config, inputs, {
      month: '2026-12',
      mode: 'REPAIR_WINDOW',
      existing,
      window: { from: '2026-12-15', to: '2026-12-16', employeeIds: ['e1'] },
    });
    expect(
      repair.roster.entries.find(
        (entry) => entry.employeeId === 'e1' && entry.date === '2026-12-16',
      ),
    ).toMatchObject({ status: 'WEEKLY_OFF', origin: 'MANUAL' });
    expect(
      repair.roster.entries.find(
        (entry) => entry.employeeId === 'e1' && entry.date === '2026-12-20',
      ),
    ).toMatchObject({ status: 'WEEKLY_OFF', origin: 'GENERATED' });
    expect(
      repair.roster.entries.find(
        (entry) => entry.employeeId === 'e2' && entry.date === '2026-12-15',
      ),
    ).toMatchObject({ status: 'WEEKLY_OFF', origin: 'GENERATED' });

    expect(() =>
      generate(config, inputs, { month: '2026-12', mode: 'REPAIR_WINDOW', existing }),
    ).toThrow('INVALID_WINDOW');
    expect(() =>
      generate(config, inputs, {
        month: '2026-12',
        mode: 'REPAIR_WINDOW',
        existing,
        window: { from: '2026-12-16', to: '2026-12-15' },
      }),
    ).toThrow('INVALID_WINDOW');
    expect(() =>
      generate(config, inputs, {
        month: '2026-12',
        mode: 'REPAIR_WINDOW',
        existing,
        window: { from: '2026-11-30', to: '2026-12-02' },
      }),
    ).toThrow('INVALID_WINDOW');
  });

  it('TC-33 uses an eligible backup cover only when the setting allows it', () => {
    const config = baseConfig({
      settings: { ...baseSettings, generatorUsesBackupCover: true, defaultWeeklyOffsPerWeek: 1 },
      processes: [makeProcess('p1', 'b1', 'pt1', 'always', { minStaffDefault: 1 })],
      employees: [
        makeEmployee('e1', { employeeCode: 'E1', preferredWeeklyOffWeekdays: [3] }),
        makeEmployee('backup', { employeeCode: 'B1' }),
      ],
      assignments: [
        makeAssignment('a1', 'e1', 'p1'),
        makeAssignment('a2', 'backup', 'p1', 100, true),
      ],
    });
    const inputs = { leaves: [], compOffs: [], unavailability: [] };
    const withCover = generate(config, inputs, { month: '2026-12', mode: 'FULL' });
    const off = withCover.roster.entries.find(
      (entry) => entry.employeeId === 'e1' && entry.status === 'WEEKLY_OFF',
    );
    expect(off).toBeDefined();
    expect(
      withCover.roster.covers.some(
        (cover) =>
          cover.processId === 'p1' && cover.employeeId === 'backup' && cover.origin === 'GENERATED',
      ),
    ).toBe(true);
    expect(
      withCover.roster.entries.find(
        (entry) => entry.employeeId === 'backup' && entry.date === off?.date,
      )?.status,
    ).toBe('WORKING');
    expect(
      withCover.conflicts.some((conflict) => conflict.code === 'WEEKLY_OFF_QUOTA_VIOLATION'),
    ).toBe(false);

    const withoutCover = generate(
      { ...config, settings: { ...config.settings, generatorUsesBackupCover: false } },
      inputs,
      { month: '2026-12', mode: 'FULL' },
    );
    expect(withoutCover.roster.covers).toHaveLength(0);
    expect(
      withoutCover.conflicts.some(
        (conflict) =>
          conflict.code === 'WEEKLY_OFF_QUOTA_VIOLATION' && conflict.severity === 'ERROR',
      ),
    ).toBe(true);
  });

  it('TC-33 ranks backup candidates by section 11, preferring fewer changed entries before code', () => {
    const config = baseConfig({
      settings: { ...baseSettings, defaultWeeklyOffsPerWeek: 0, generatorUsesBackupCover: true },
      processes: [
        makeProcess('p1', 'b1', 'pt1', 'always', { minStaffDefault: 1 }),
        makeProcess('p2', 'b1', 'pt1', 'always', { minStaffDefault: 0 }),
      ],
      employees: [
        makeEmployee('e1', { employeeCode: 'E1', weeklyOffsPerWeek: 1 }),
        makeEmployee('reg', { employeeCode: 'Z1' }),
        makeEmployee('bak', { employeeCode: 'A1' }),
      ],
      assignments: [
        makeAssignment('a1', 'e1', 'p1'),
        makeAssignment('a2', 'reg', 'p2', 50),
        makeAssignment('a3', 'bak', 'p1', 100, true),
      ],
    });
    const result = generate(
      config,
      { leaves: [], compOffs: [], unavailability: [] },
      { month: '2026-12', mode: 'FULL' },
    );
    const cover = result.roster.covers.find((item) => item.processId === 'p1');
    expect(cover?.employeeId).toBe('reg');
  });

  it('TC-37 keeps the repair loop bounded and deterministic', () => {
    const config = baseConfig({
      settings: {
        ...baseSettings,
        generatorUsesBackupCover: false,
        defaultWeeklyOffsPerWeek: 1,
        maxRepairIterations: 2,
      },
      processes: [makeProcess('p1', 'b1', 'pt1', 'always', { minStaffDefault: 1 })],
      employees: [makeEmployee('e1', { employeeCode: 'E1' })],
      assignments: [makeAssignment('a1', 'e1', 'p1')],
    });
    const inputs = { leaves: [], compOffs: [], unavailability: [] };
    const first = generate(config, inputs, { month: '2026-12', mode: 'FULL' });
    const second = generate(config, inputs, { month: '2026-12', mode: 'FULL' });
    expect(first.summary.iterations).toBeLessThanOrEqual(2);
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    const zero = generate(
      { ...config, settings: { ...config.settings, maxRepairIterations: 0 } },
      inputs,
      { month: '2026-12', mode: 'FULL' },
    );
    expect(zero.summary.iterations).toBe(0);
    expect(
      validate(zero.roster, { ...config, settings: { ...config.settings, maxRepairIterations: 0 } })
        .length,
    ).toBeGreaterThan(0);
  });
});
