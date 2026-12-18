import { describe, expect, it } from 'vitest';
import { addCoverToRoster, computeDelta, suggest, validate } from '@/domain';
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

describe('suggestions', () => {
  it('TC-27 dry-runs backup covers, ranks same-pod first, accepts backup-only and excludes HC-05 risks', () => {
    const b1 = makeBrand('b1', { name: 'Bloom & Co' });
    const b2 = makeBrand('b2', { name: 'Other' });
    const pt1 = makeProcessType('pt1', { name: 'CS' });
    const pod1 = makePod('pod-1');
    const pod2 = makePod('pod-2');
    const config = makeConfig({
      settings: { ...baseSettings, suggestionsPerConflict: 5, defaultWeeklyOffsPerWeek: 0 },
      brands: [b1, b2],
      processTypes: [pt1],
      pods: [pod1, pod2],
      calendarProfiles: [makeCalendar('always')],
      processes: [
        makeProcess('p1', 'b1', 'pt1', 'always', { name: 'Bloom & Co CS', minStaffDefault: 1 }),
        makeProcess('p2', 'b2', 'pt1', 'always', {
          name: 'Other CS',
          minStaffDefault: 1,
          shiftStart: '09:00',
          shiftEnd: '18:00',
        }),
      ],
      employees: [
        makeEmployee('e1', { employeeCode: 'E1', fullName: 'Nisha', podId: 'pod-1' }),
        makeEmployee('e2', { employeeCode: 'E2', fullName: 'Priya', podId: 'pod-1' }),
        makeEmployee('e3', { employeeCode: 'E3', fullName: 'Sneha', podId: 'pod-2' }),
        makeEmployee('e4', { employeeCode: 'E4', fullName: 'Overlap', podId: 'pod-1' }),
      ],
      assignments: [
        makeAssignment('a1', 'e1', 'p1'),
        makeAssignment('a2', 'e2', 'p1', 100, true),
        makeAssignment('a3', 'e3', 'p1', 100, true),
        makeAssignment('a4', 'e4', 'p2', 100),
      ],
    });
    const date = '2026-12-10';
    const roster = makeRoster(config, '2026-12', {
      [`e1|${date}`]: { status: 'LEAVE', origin: 'INPUT_LOCKED' },
      [`e2|${date}`]: { status: 'NON_OPERATING', origin: 'INPUT_LOCKED' },
      [`e3|${date}`]: { status: 'NON_OPERATING', origin: 'INPUT_LOCKED' },
    });
    const conflict = validate(roster, config).find(
      (item) =>
        item.code === 'NO_COVERAGE' && item.scope.processId === 'p1' && item.scope.date === date,
    );
    expect(conflict).toBeDefined();
    const suggestions = suggest(conflict!, roster, config);
    expect(suggestions.length).toBeGreaterThan(0);
    expect(suggestions[0]?.type).toBe('BACKUP_COVER');
    expect(suggestions[0]?.summaryParams.employeeName).toBe('Priya');
    expect(suggestions[0]?.request).toMatchObject({
      method: 'POST',
      path: '/api/v1/rosters/2026-12/covers',
    });
    expect((suggestions[0]?.summaryParams as Record<string, string>).employeeName).not.toBe(
      'Overlap',
    );
    expect(
      suggestions.every(
        (item) => item.type !== 'BACKUP_COVER' || item.summaryParams.employeeName !== 'Overlap',
      ),
    ).toBe(true);
    expect(suggestions.some((item) => item.type === 'MANUAL_ESCALATION')).toBe(false);

    const firstCover = {
      processId: 'p1',
      employeeId: 'e2',
      date,
      allocationPercent: 50,
      origin: 'MANUAL' as const,
    };
    const after = addCoverToRoster(config, roster, firstCover);
    const delta = computeDelta(validate(roster, config), validate(after, config));
    expect(suggestions[0]?.delta).toEqual(delta);
    expect(delta.removed.errors).toBe(1);
    expect((suggestions[0]?.delta as { added: { errors: number } }).added.errors).toBe(0);

    const limited = suggest(conflict!, roster, {
      ...config,
      settings: { ...config.settings, suggestionsPerConflict: 1 },
    });
    expect(limited).toHaveLength(1);
  });

  it('TC-14 keeps unresolvable conflicts as ERROR with at least one MANUAL_ESCALATION suggestion', () => {
    const config = makeConfig({
      settings: { ...baseSettings, suggestionsPerConflict: 5 },
      brands: [makeBrand('b1')],
      processTypes: [makeProcessType('pt1')],
      pods: [makePod('pod-1')],
      calendarProfiles: [makeCalendar('always')],
      processes: [makeProcess('p1', 'b1', 'pt1', 'always', { minStaffDefault: 1 })],
      employees: [makeEmployee('e1')],
      assignments: [makeAssignment('a1', 'e1', 'p1')],
    });
    const roster = makeRoster(config, '2026-12', { 'e1|2026-12-10': { status: 'LEAVE' } });
    const conflicts = validate(roster, config);
    const conflict = conflicts.find(
      (item) => item.code === 'NO_COVERAGE' && item.scope.date === '2026-12-10',
    );
    expect(conflict).toBeDefined();
    expect(conflict?.severity).toBe('ERROR');
    const suggestions = suggest(conflict!, roster, config);
    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]).toMatchObject({ type: 'MANUAL_ESCALATION', request: null });
    expect(conflicts.some((item) => item.id === conflict?.id)).toBe(true);
  });
});
