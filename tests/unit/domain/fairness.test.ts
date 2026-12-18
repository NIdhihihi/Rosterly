import { describe, expect, it } from 'vitest';
import { generate } from '@/domain';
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
} from '../../fixtures/mini';

describe('fairness tie-breaker', () => {
  it('TC-21 spreads offs by team off count, slack, earliest date and employee code, then balances over the month', () => {
    const config = makeConfig({
      settings: { ...baseSettings, defaultWeeklyOffsPerWeek: 1, generatorUsesBackupCover: false },
      brands: [makeBrand('b1')],
      processTypes: [makeProcessType('pt1')],
      pods: [makePod('pod-1')],
      calendarProfiles: [makeCalendar('always')],
      processes: [makeProcess('p1', 'b1', 'pt1', 'always', { minStaffDefault: 1 })],
      employees: [
        makeEmployee('e3', { employeeCode: 'E3', preferredWeeklyOffWeekdays: [2, 3] }),
        makeEmployee('e1', { employeeCode: 'E1', preferredWeeklyOffWeekdays: [2, 3] }),
        makeEmployee('e2', { employeeCode: 'E2', preferredWeeklyOffWeekdays: [2, 3] }),
      ],
      assignments: [
        makeAssignment('a1', 'e1', 'p1'),
        makeAssignment('a2', 'e2', 'p1'),
        makeAssignment('a3', 'e3', 'p1'),
      ],
    });
    const result = generate(
      config,
      { leaves: [], compOffs: [], unavailability: [] },
      { month: '2026-12', mode: 'FULL' },
    );
    const status = (employeeId: string, date: string) =>
      result.roster.entries.find((entry) => entry.employeeId === employeeId && entry.date === date)
        ?.status;
    // Week 7-13 Dec: E1 takes Tuesday, E2 shifts to Wednesday because Tuesday already has an off, E3 takes Tuesday by earliest date.
    expect(status('e1', '2026-12-08')).toBe('WEEKLY_OFF');
    expect(status('e2', '2026-12-09')).toBe('WEEKLY_OFF');
    expect(status('e3', '2026-12-08')).toBe('WEEKLY_OFF');

    for (const employeeId of ['e1', 'e2', 'e3']) {
      const offs = result.roster.entries.filter(
        (entry) => entry.employeeId === employeeId && entry.status === 'WEEKLY_OFF',
      );
      expect(offs).toHaveLength(3);
    }
  });
});
