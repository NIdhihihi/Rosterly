import { describe, expect, it } from 'vitest';
import { generate, resolveDayStatus } from '@/domain';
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

describe('day status resolution', () => {
  it('TC-39 handles backup-only employees, covers, fixed offs and locked days', () => {
    const config = makeConfig({
      brands: [makeBrand('b1')],
      processTypes: [makeProcessType('pt1')],
      pods: [makePod('pod-1')],
      calendarProfiles: [
        makeCalendar('always', [true, true, true, true, true, true, true], 'OPERATES'),
        makeCalendar('closed-holiday', [true, true, true, true, true, true, true], 'CLOSED'),
      ],
      processes: [
        makeProcess('p1', 'b1', 'pt1', 'always'),
        makeProcess('p2', 'b1', 'pt1', 'closed-holiday'),
      ],
      employees: [
        makeEmployee('regular', { fullName: 'Regular' }),
        makeEmployee('backup', { fullName: 'Backup' }),
        makeEmployee('fixed', {
          fullName: 'Fixed',
          weeklyOffPolicy: 'FIXED_DAYS',
          fixedWeeklyOffWeekdays: [7],
        }),
      ],
      assignments: [
        makeAssignment('a1', 'regular', 'p1'),
        makeAssignment('a2', 'backup', 'p1', 100, true),
        makeAssignment('a3', 'fixed', 'p2'),
      ],
      holidays: [holiday('2026-12-27')],
    });
    const inputs = { leaves: [], compOffs: [], unavailability: [] };

    expect(resolveDayStatus(config, inputs, 'backup', '2026-12-16')).toEqual({
      status: 'NON_OPERATING',
      origin: 'INPUT_LOCKED',
    });
    expect(resolveDayStatus(config, inputs, 'backup', '2026-12-25')).toEqual({
      status: 'NON_OPERATING',
      origin: 'INPUT_LOCKED',
    });
    expect(resolveDayStatus(config, inputs, 'backup', '2026-12-27')).toEqual({
      status: 'PUBLIC_HOLIDAY',
      origin: 'INPUT_LOCKED',
    });
    expect(
      resolveDayStatus(config, inputs, 'backup', '2026-12-16', [
        {
          processId: 'p1',
          employeeId: 'backup',
          date: '2026-12-16',
          allocationPercent: 50,
          origin: 'GENERATED',
        },
      ]),
    ).toEqual({ status: 'WORKING', origin: 'GENERATED' });
    expect(
      resolveDayStatus(config, inputs, 'backup', '2026-12-16', [
        {
          processId: 'p1',
          employeeId: 'backup',
          date: '2026-12-16',
          allocationPercent: 50,
          origin: 'MANUAL',
        },
      ]),
    ).toEqual({ status: 'WORKING', origin: 'MANUAL' });
    expect(
      resolveDayStatus(config, inputs, 'regular', '2026-12-16', [
        {
          processId: 'p1',
          employeeId: 'regular',
          date: '2026-12-16',
          allocationPercent: 50,
          origin: 'MANUAL',
        },
      ]),
    ).toEqual({ status: 'WORKING', origin: 'GENERATED' });
    expect(resolveDayStatus(config, inputs, 'fixed', '2026-12-06')).toEqual({
      status: 'WEEKLY_OFF',
      origin: 'GENERATED',
    });
    expect(resolveDayStatus(config, inputs, 'fixed', '2026-12-27')).toEqual({
      status: 'PUBLIC_HOLIDAY',
      origin: 'INPUT_LOCKED',
    });
  });

  it('TC-39 keeps locked entries in FULL generate and discards manual entries', () => {
    const config = makeConfig({
      brands: [makeBrand('b1')],
      processTypes: [makeProcessType('pt1')],
      pods: [makePod('pod-1')],
      calendarProfiles: [makeCalendar('always')],
      processes: [makeProcess('p1', 'b1', 'pt1', 'always')],
      employees: [makeEmployee('e1')],
      assignments: [makeAssignment('a1', 'e1', 'p1')],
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
      'e1|2026-12-11': { status: 'WEEKLY_OFF', origin: 'MANUAL' },
    });
    const result = generate(config, inputs, { month: '2026-12', mode: 'FULL', existing });
    expect(result.roster.entries.find((entry) => entry.date === '2026-12-10')).toMatchObject({
      status: 'LEAVE',
      origin: 'INPUT_LOCKED',
    });
    expect(result.roster.entries.find((entry) => entry.date === '2026-12-11')?.origin).not.toBe(
      'MANUAL',
    );
  });
});
