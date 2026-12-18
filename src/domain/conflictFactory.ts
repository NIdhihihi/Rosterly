import { describeConflict } from './describeConflict';
import { CONFLICT_MESSAGES } from './messages';
import { buildConflictId, normalizeCauses } from './order';
import type { Cause, Conflict, ConflictCode, ConflictScope, Severity } from './types';

export interface MakeConflictInput {
  code: ConflictCode;
  severity: Severity;
  isRollup?: boolean;
  scope: ConflictScope;
  requirementRef: string;
  causes?: Cause[];
  explanationParams?: Record<string, string | number>;
}

export function makeConflict(input: MakeConflictInput): Conflict {
  const scope: ConflictScope = {};
  if (input.scope.date !== undefined) scope.date = input.scope.date;
  if (input.scope.processId !== undefined) scope.processId = input.scope.processId;
  if (input.scope.brandId !== undefined) scope.brandId = input.scope.brandId;
  if (input.scope.employeeId !== undefined) scope.employeeId = input.scope.employeeId;
  if (input.scope.podId !== undefined) scope.podId = input.scope.podId;
  if (input.scope.brandIds !== undefined) scope.brandIds = [...input.scope.brandIds].sort();
  const causes = normalizeCauses(input.causes ?? []);
  const explanationKey = CONFLICT_MESSAGES[input.code].key;
  const explanationParams = input.explanationParams ?? {};
  const conflict: Conflict = {
    id: buildConflictId({ code: input.code, scope, requirementRef: input.requirementRef, causes }),
    code: input.code,
    severity: input.severity,
    isRollup: input.isRollup === true,
    scope,
    requirementRef: input.requirementRef,
    causes,
    explanationKey,
    explanationParams,
    explanation: '',
    suggestions: [],
  };
  conflict.explanation = describeConflict(conflict);
  return conflict;
}

export function severityCounts(conflicts: Conflict[]): {
  errors: number;
  warnings: number;
  info: number;
} {
  let errors = 0;
  let warnings = 0;
  let info = 0;
  for (const conflict of conflicts) {
    if (conflict.isRollup) continue;
    if (conflict.severity === 'ERROR') errors += 1;
    else if (conflict.severity === 'WARNING') warnings += 1;
    else info += 1;
  }
  return { errors, warnings, info };
}

export function blockingErrors(conflicts: Conflict[]): Conflict[] {
  return conflicts.filter((conflict) => conflict.severity === 'ERROR' && !conflict.isRollup);
}

export function canPublish(conflicts: Conflict[]): boolean {
  return blockingErrors(conflicts).length === 0;
}
