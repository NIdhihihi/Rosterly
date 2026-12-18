import { describe, expect, it } from 'vitest';
import {
  CONFLICT_CODES,
  CONFLICT_MESSAGES,
  buildConflictId,
  describeConflict,
  renderMessage,
} from '@/domain';

describe('domain messages and canonical ids', () => {
  it('TC-42 renders conflict explanations from the message catalogue', () => {
    expect(Object.keys(CONFLICT_MESSAGES).sort()).toEqual([...CONFLICT_CODES].sort());
    const text = describeConflict({
      explanationKey: 'conflict.BELOW_MINIMUM',
      explanationParams: { processName: 'Support', available: 1, required: 2, date: '2026-12-15' },
    });
    expect(text).toBe('Support has 1 of 2 required staff on 2026-12-15.');
    expect(renderMessage('conflict.UNKNOWN', {})).toContain('{msg}');
  });

  it('TC-42 builds canonical conflict ids with sorted causes and brand ids', () => {
    const base = buildConflictId({
      code: 'BELOW_MINIMUM',
      scope: { date: '2026-12-16', processId: 'proc_123' },
      requirementRef: 'HC-01',
      causes: [
        { type: 'WEEKLY_OFF', employeeId: 'emp_9' },
        { type: 'LEAVE', employeeId: 'emp_7' },
      ],
    });
    expect(base).toBe('BELOW_MINIMUM|2026-12-16|proc_123|-|-|-|HC-01|emp_7,emp_9|LEAVE,WEEKLY_OFF');

    const rollup = buildConflictId({
      code: 'CROSS_BRAND_GAP',
      scope: {
        date: '2026-12-16',
        employeeId: 'emp_7',
        podId: 'pod_1',
        brandIds: ['brand-b', 'brand-a'],
      },
      requirementRef: 'D5',
      causes: [{ type: 'LEAVE', employeeId: 'emp_7' }],
    });
    expect(rollup).toBe('CROSS_BRAND_GAP|2026-12-16|-|brand-a,brand-b|emp_7|pod_1|D5|emp_7|LEAVE');
  });

  it('TC-42 changes the id when code, scope, date or causes differ', () => {
    const base = {
      code: 'NO_COVERAGE' as const,
      scope: { date: '2026-12-10', processId: 'p1' },
      requirementRef: 'HC-01',
      causes: [],
    };
    const id = buildConflictId(base);
    expect(buildConflictId({ ...base, code: 'BELOW_MINIMUM' })).not.toBe(id);
    expect(buildConflictId({ ...base, scope: { ...base.scope, date: '2026-12-11' } })).not.toBe(id);
    expect(buildConflictId({ ...base, scope: { ...base.scope, processId: 'p2' } })).not.toBe(id);
    expect(buildConflictId({ ...base, causes: [{ type: 'LEAVE', employeeId: 'e1' }] })).not.toBe(
      id,
    );
  });
});
