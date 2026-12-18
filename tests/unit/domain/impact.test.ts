import { describe, expect, it } from 'vitest';
import { analyzeImpact } from '@/domain';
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

function configWith(options: Parameters<typeof makeConfig>[0] = {}) {
  return makeConfig({
    brands: [makeBrand('b1', { name: 'Bloom & Co' })],
    processTypes: [makeProcessType('pt1')],
    pods: [makePod('pod-1')],
    calendarProfiles: [makeCalendar('always')],
    processes: [makeProcess('p1', 'b1', 'pt1', 'always', { minStaffDefault: 1 })],
    ...options,
  });
}

describe('impact analysis', () => {
  it('TC-24 returns BREACHED with added shortfall causes and a backup cover suggestion for a single-resource leave', () => {
    const config = configWith({
      employees: [
        makeEmployee('e1', { fullName: 'Nisha' }),
        makeEmployee('e2', { fullName: 'Priya' }),
      ],
      assignments: [makeAssignment('a1', 'e1', 'p1'), makeAssignment('a2', 'e2', 'p1', 100, true)],
    });
    const baseline = makeRoster(config, '2026-12');
    const hypothetical = makeRoster(config, '2026-12', {
      'e1|2026-12-10': { status: 'LEAVE', origin: 'INPUT_LOCKED' },
    });
    const report = analyzeImpact(baseline, hypothetical, config, '2026-12');
    const verdict = report.perBrandVerdicts.find((item) => item.brandId === 'b1');
    expect(verdict?.verdict).toBe('BREACHED');
    expect(verdict?.reasons).toContainEqual({
      processId: 'p1',
      date: '2026-12-10',
      before: 'AT_MINIMUM',
      after: 'GAP',
    });
    const added = report.added.find(
      (item) => item.code === 'NO_COVERAGE' && item.scope.date === '2026-12-10',
    );
    expect(added?.causes).toContainEqual({ type: 'LEAVE', employeeId: 'e1' });
    expect(added?.suggestions.some((suggestion) => suggestion.type === 'BACKUP_COVER')).toBe(true);
    expect(report.removed).toEqual([]);
  });

  it('TC-26 returns all verdicts and leaves unaffected brands as MAINTAINED with no reasons', () => {
    const breachConfig = configWith({
      employees: [makeEmployee('e1')],
      assignments: [makeAssignment('a1', 'e1', 'p1')],
    });
    const breach = analyzeImpact(
      makeRoster(breachConfig, '2026-12'),
      makeRoster(breachConfig, '2026-12', {
        'e1|2026-12-10': { status: 'LEAVE', origin: 'INPUT_LOCKED' },
      }),
      breachConfig,
      '2026-12',
    );
    expect(breach.perBrandVerdicts.find((item) => item.brandId === 'b1')?.verdict).toBe('BREACHED');

    const maintainedConfig = configWith({
      employees: [makeEmployee('e1'), makeEmployee('e2'), makeEmployee('e3')],
      assignments: [
        makeAssignment('a1', 'e1', 'p1'),
        makeAssignment('a2', 'e2', 'p1'),
        makeAssignment('a3', 'e3', 'p1'),
      ],
    });
    const maintained = analyzeImpact(
      makeRoster(maintainedConfig, '2026-12'),
      makeRoster(maintainedConfig, '2026-12', {
        'e1|2026-12-10': { status: 'LEAVE', origin: 'INPUT_LOCKED' },
      }),
      maintainedConfig,
      '2026-12',
    );
    expect(maintained.perBrandVerdicts.find((item) => item.brandId === 'b1')?.verdict).toBe(
      'MAINTAINED',
    );

    const degradedConfig = configWith({
      processes: [makeProcess('p1', 'b1', 'pt1', 'always', { minStaffDefault: 2 })],
      employees: [makeEmployee('e1'), makeEmployee('e2'), makeEmployee('e3')],
      assignments: [
        makeAssignment('a1', 'e1', 'p1'),
        makeAssignment('a2', 'e2', 'p1'),
        makeAssignment('a3', 'e3', 'p1'),
      ],
    });
    const degraded = analyzeImpact(
      makeRoster(degradedConfig, '2026-12'),
      makeRoster(degradedConfig, '2026-12', {
        'e1|2026-12-10': { status: 'LEAVE', origin: 'INPUT_LOCKED' },
      }),
      degradedConfig,
      '2026-12',
    );
    const bill = degraded.perBrandVerdicts.find((item) => item.brandId === 'b1');
    expect(bill?.verdict).toBe('DEGRADED');
    expect(bill?.reasons).toContainEqual({
      processId: 'p1',
      date: '2026-12-10',
      before: 'COVERED',
      after: 'AT_MINIMUM',
    });

    const alreadyMinimumConfig = configWith({
      processes: [makeProcess('p1', 'b1', 'pt1', 'always', { minStaffDefault: 2 })],
      employees: [makeEmployee('e1'), makeEmployee('e2'), makeEmployee('e3')],
      assignments: [makeAssignment('a1', 'e1', 'p1'), makeAssignment('a2', 'e2', 'p1')],
    });
    const already = analyzeImpact(
      makeRoster(alreadyMinimumConfig, '2026-12'),
      makeRoster(alreadyMinimumConfig, '2026-12', {
        'e3|2026-12-10': { status: 'LEAVE', origin: 'INPUT_LOCKED' },
      }),
      alreadyMinimumConfig,
      '2026-12',
    );
    expect(already.perBrandVerdicts.find((item) => item.brandId === 'b1')?.verdict).toBe(
      'MAINTAINED',
    );

    const multiBrandConfig = configWith({
      brands: [makeBrand('b1', { name: 'Bloom & Co' }), makeBrand('b2', { name: 'Unaffected' })],
      processes: [
        makeProcess('p1', 'b1', 'pt1', 'always'),
        makeProcess('p2', 'b2', 'pt1', 'always'),
      ],
      employees: [makeEmployee('e1'), makeEmployee('e2')],
      assignments: [makeAssignment('a1', 'e1', 'p1'), makeAssignment('a2', 'e2', 'p2')],
    });
    const multi = analyzeImpact(
      makeRoster(multiBrandConfig, '2026-12'),
      makeRoster(multiBrandConfig, '2026-12', {
        'e1|2026-12-10': { status: 'LEAVE', origin: 'INPUT_LOCKED' },
      }),
      multiBrandConfig,
      '2026-12',
    );
    const unaffected = multi.perBrandVerdicts.find((item) => item.brandId === 'b2');
    expect(unaffected).toMatchObject({ verdict: 'MAINTAINED', reasons: [] });
  });

  it('TC-44 returns an empty impact when no date in the month is affected', () => {
    const config = configWith({
      employees: [makeEmployee('e1')],
      assignments: [makeAssignment('a1', 'e1', 'p1')],
    });
    const baseline = makeRoster(config, '2027-01');
    const hypothetical = makeRoster(config, '2027-01');
    const report = analyzeImpact(baseline, hypothetical, config, '2027-01');
    expect(report.added).toEqual([]);
    expect(report.removed).toEqual([]);
    expect(report.crossBrand).toEqual([]);
    expect(
      report.perBrandVerdicts.every(
        (item) => item.verdict === 'MAINTAINED' && item.reasons.length === 0,
      ),
    ).toBe(true);
  });
});
