import type {
  Conflict,
  ConflictCode,
  ConflictScope,
  CoverageCell,
  Employee,
  RosterEntry,
  Severity,
  Cause,
} from './types';

export function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export const SEVERITY_ORDER: Record<Severity, number> = { ERROR: 0, WARNING: 1, INFO: 2 };

export function compareSeverity(a: Severity, b: Severity): number {
  return SEVERITY_ORDER[a] - SEVERITY_ORDER[b];
}

export function compareConflicts(a: Conflict, b: Conflict): number {
  return (
    compareSeverity(a.severity, b.severity) ||
    compareStrings(a.scope.date ?? '', b.scope.date ?? '') ||
    compareStrings(a.scope.processId ?? '', b.scope.processId ?? '') ||
    compareStrings(a.scope.employeeId ?? '', b.scope.employeeId ?? '') ||
    compareStrings(a.code, b.code) ||
    compareStrings(a.id, b.id)
  );
}

export function compareEntryCodes(
  a: RosterEntry,
  b: RosterEntry,
  employeeById: Map<string, Employee>,
): number {
  return (
    compareStrings(a.date, b.date) ||
    compareStrings(
      employeeById.get(a.employeeId)?.employeeCode ?? '',
      employeeById.get(b.employeeId)?.employeeCode ?? '',
    ) ||
    compareStrings(a.employeeId, b.employeeId)
  );
}

export function compareCoverKeys(
  a: { date: string; processId: string; employeeId: string },
  b: { date: string; processId: string; employeeId: string },
  employeeById: Map<string, Employee>,
): number {
  return (
    compareStrings(a.date, b.date) ||
    compareStrings(a.processId, b.processId) ||
    compareStrings(
      employeeById.get(a.employeeId)?.employeeCode ?? '',
      employeeById.get(b.employeeId)?.employeeCode ?? '',
    ) ||
    compareStrings(a.employeeId, b.employeeId)
  );
}

export function sortConflicts(conflicts: Conflict[]): Conflict[] {
  return [...conflicts].sort(compareConflicts);
}

export function sortEntries(entries: RosterEntry[], employees: Employee[]): RosterEntry[] {
  const employeeById = new Map(employees.map((employee) => [employee.id, employee]));
  return [...entries].sort((a, b) => compareEntryCodes(a, b, employeeById));
}

export function sortCovers<T extends { date: string; processId: string; employeeId: string }>(
  covers: T[],
  employees: Employee[],
): T[] {
  const employeeById = new Map(employees.map((employee) => [employee.id, employee]));
  return [...covers].sort((a, b) => compareCoverKeys(a, b, employeeById));
}

export function sortCells(cells: CoverageCell[]): CoverageCell[] {
  return [...cells].sort(
    (a, b) =>
      compareStrings(a.date, b.date) ||
      compareStrings(a.brandId, b.brandId) ||
      compareStrings(a.processId, b.processId),
  );
}

export function normalizeCauses(causes: Cause[]): Cause[] {
  const seen = new Set<string>();
  const result: Cause[] = [];
  for (const cause of causes) {
    const key = `${cause.type}|${cause.employeeId ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ ...cause });
  }
  return result.sort(
    (a, b) =>
      compareStrings(a.employeeId ?? '', b.employeeId ?? '') || compareStrings(a.type, b.type),
  );
}

export interface ConflictIdParts {
  code: ConflictCode;
  scope: ConflictScope;
  requirementRef: string;
  causes: Cause[];
}

/** Canonical conflict id from DOMAIN_RULES section 13. */
export function buildConflictId({ code, scope, requirementRef, causes }: ConflictIdParts): string {
  const date = scope.date ?? '-';
  const processId = scope.processId ?? '-';
  let brandSlot = scope.brandId ?? '-';
  if (scope.brandIds && scope.brandIds.length > 0) {
    brandSlot = [...scope.brandIds].sort(compareStrings).join(',');
  }
  const employeeId = scope.employeeId ?? '-';
  const podId = scope.podId ?? '-';
  const causeEmployeeIds =
    [...new Set(causes.map((cause) => cause.employeeId).filter((id): id is string => Boolean(id)))]
      .sort(compareStrings)
      .join(',') || '-';
  const causeTypes =
    [...new Set(causes.map((cause) => cause.type))].sort(compareStrings).join(',') || '-';
  return [
    code,
    date,
    processId,
    brandSlot,
    employeeId,
    podId,
    requirementRef,
    causeEmployeeIds,
    causeTypes,
  ].join('|');
}
