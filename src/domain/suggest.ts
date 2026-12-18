import { datesInMonth, weekSegments } from './dates';
import {
  conflictPodHint,
  findBackupCandidates,
  processById,
  requirementFor,
  sharesRegularProcess,
  sortBackupCandidates,
} from './candidates';
import { severityCounts, makeConflict } from './conflictFactory';
import { activeEmployees } from './dayStatus';
import { addCoverToRoster, passesHc05WithCover } from './hc05';
import { SUGGESTION_MESSAGES } from './messages';
import { validate } from './validate';
import type {
  Conflict,
  CoverAssignment,
  EngineConfig,
  RosterState,
  Suggestion,
  SuggestionDelta,
} from './types';

function conflictKeySet(conflicts: Conflict[]): Map<string, Conflict> {
  return new Map(conflicts.map((conflict) => [conflict.id, conflict]));
}

function countAddedOrRemoved(
  conflicts: Conflict[],
  side: 'added' | 'removed',
): { errors: number; warnings: number } {
  let errors = 0;
  let warnings = 0;
  for (const conflict of conflicts) {
    if (conflict.isRollup) continue;
    if (conflict.severity === 'ERROR') errors += 1;
    else if (conflict.severity === 'WARNING') warnings += 1;
  }
  void side;
  return { errors, warnings };
}

export function computeDelta(before: Conflict[], after: Conflict[]): SuggestionDelta {
  const beforeMap = conflictKeySet(before);
  const afterMap = conflictKeySet(after);
  const added: Conflict[] = [];
  const removed: Conflict[] = [];
  let unchanged = 0;
  for (const [id, conflict] of afterMap) {
    if (beforeMap.has(id)) unchanged += 1;
    else added.push(conflict);
  }
  for (const [id, conflict] of beforeMap) {
    if (!afterMap.has(id)) removed.push(conflict);
  }
  return {
    added: countAddedOrRemoved(added, 'added'),
    removed: countAddedOrRemoved(removed, 'removed'),
    unchanged,
  };
}

function makeEscalation(conflict: Conflict): Suggestion {
  return {
    type: 'MANUAL_ESCALATION',
    summaryKey: SUGGESTION_MESSAGES.MANUAL_ESCALATION.key,
    summaryParams: { code: conflict.code, explanation: conflict.explanation },
    request: null,
  };
}

function backupSuggestions(
  conflict: Conflict,
  roster: RosterState,
  config: EngineConfig,
  processId: string,
  date: string,
  baseline: Conflict[],
): Array<{
  suggestion: Suggestion;
  errors: number;
  samePod: number;
  sameBrand: number;
  coverLoad: number;
  changed: number;
  code: string;
  id: string;
}> {
  const process = processById(config, processId);
  if (!process) return [];
  const requirement = requirementFor(config, processId, date);
  if (!requirement?.operates || requirement.requiredStaff <= 0) return [];
  const podHint = conflictPodHint(
    config,
    processId,
    conflict.scope.podId,
    conflict.causes.map((cause) => cause.employeeId).filter((id): id is string => Boolean(id)),
  );
  const candidates = sortBackupCandidates(
    findBackupCandidates(config, roster, process, date),
    podHint,
  );
  const allocation = config.settings.defaultCoverAllocationPercent;
  const result = [];
  for (const candidate of candidates) {
    const cover: CoverAssignment = {
      processId,
      employeeId: candidate.employee.id,
      date,
      allocationPercent: allocation,
      origin: 'MANUAL',
    };
    const hypothetical = addCoverToRoster(config, roster, cover);
    const afterConflicts = validate(hypothetical, config);
    const delta = computeDelta(baseline, afterConflicts);
    const errors = severityCounts(afterConflicts).errors;
    const suggestion: Suggestion = {
      type: 'BACKUP_COVER',
      summaryKey: SUGGESTION_MESSAGES.BACKUP_COVER.key,
      summaryParams: {
        employeeName: candidate.employee.fullName,
        processName: process.name,
        date,
        allocationPercent: allocation,
      },
      request: {
        method: 'POST',
        path: `/api/v1/rosters/${roster.month}/covers`,
        body: { processId, employeeId: candidate.employee.id, date, allocationPercent: allocation },
      },
      delta,
    };
    result.push({
      suggestion,
      errors,
      samePod: candidate.samePod ? 0 : 1,
      sameBrand: candidate.sameBrand ? 0 : 1,
      coverLoad: candidate.coverLoad,
      changed: candidate.isBackupOnly ? 2 : 1,
      code: candidate.employee.employeeCode,
      id: candidate.employee.id,
    });
  }
  return result.sort(
    (a, b) =>
      a.errors - b.errors ||
      a.samePod - b.samePod ||
      a.sameBrand - b.sameBrand ||
      a.coverLoad - b.coverLoad ||
      a.changed - b.changed ||
      (a.code < b.code ? -1 : a.code > b.code ? 1 : 0) ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

function addAssignmentSuggestions(
  conflict: Conflict,
  roster: RosterState,
  config: EngineConfig,
  processId: string,
  date: string,
  baseline: Conflict[],
): Array<{
  suggestion: Suggestion;
  errors: number;
  samePod: number;
  sameBrand: number;
  coverLoad: number;
  code: string;
  id: string;
}> {
  const process = processById(config, processId);
  if (!process) return [];
  const podHint = conflictPodHint(
    config,
    processId,
    conflict.scope.podId,
    conflict.causes.map((cause) => cause.employeeId).filter((id): id is string => Boolean(id)),
  );
  const candidates = sortBackupCandidates(
    findBackupCandidates(config, roster, process, date, { requireOperating: false }),
    podHint,
  );
  const allocation = config.settings.defaultCoverAllocationPercent;
  const result = [];
  for (const candidate of candidates) {
    if (!passesHc05WithCover(config, roster, candidate.employee.id, process, date, allocation))
      continue;
    const hypotheticalConfig: EngineConfig = {
      ...config,
      assignments: [
        ...config.assignments,
        {
          id: `suggestion-assignment-${candidate.employee.id}-${processId}`,
          employeeId: candidate.employee.id,
          processId,
          allocationPercent: allocation,
          isBackupOnly: false,
        },
      ],
    };
    const afterConflicts = validate(roster, hypotheticalConfig);
    const delta = computeDelta(baseline, afterConflicts);
    const errors = severityCounts(afterConflicts).errors;
    const suggestion: Suggestion = {
      type: 'ADD_ASSIGNMENT',
      summaryKey: SUGGESTION_MESSAGES.ADD_ASSIGNMENT.key,
      summaryParams: {
        employeeName: candidate.employee.fullName,
        processName: process.name,
        allocationPercent: allocation,
      },
      request: {
        method: 'POST',
        path: '/api/v1/assignments',
        body: {
          employeeId: candidate.employee.id,
          processId,
          allocationPercent: allocation,
          isBackupOnly: false,
        },
      },
      delta,
    };
    result.push({
      suggestion,
      errors,
      samePod: candidate.samePod ? 0 : 1,
      sameBrand: candidate.sameBrand ? 0 : 1,
      coverLoad: candidate.coverLoad,
      code: candidate.employee.employeeCode,
      id: candidate.employee.id,
    });
  }
  return result.sort(
    (a, b) =>
      a.errors - b.errors ||
      a.samePod - b.samePod ||
      a.sameBrand - b.sameBrand ||
      a.coverLoad - b.coverLoad ||
      (a.code < b.code ? -1 : a.code > b.code ? 1 : 0) ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

function shiftOffSuggestions(
  conflict: Conflict,
  roster: RosterState,
  config: EngineConfig,
  baseline: Conflict[],
): Array<{ suggestion: Suggestion; errors: number; code: string; id: string }> {
  const employeeId = conflict.scope.employeeId;
  const segmentStart = conflict.scope.date;
  if (!employeeId || !segmentStart) return [];
  const segments = weekSegments(datesInMonth(roster.month), config.settings.weekStartsOn);
  const segment = segments.find((item) => item.dates.includes(segmentStart));
  if (!segment) return [];
  const violating = config.employees.find((employee) => employee.id === employeeId);
  if (!violating) return [];
  const allocation = config.settings.defaultCoverAllocationPercent;
  void allocation;
  const results: Array<{ suggestion: Suggestion; errors: number; code: string; id: string }> = [];
  const entryByKey = new Map(
    roster.entries.map((entry) => [`${entry.employeeId}|${entry.date}`, entry]),
  );
  for (const other of activeEmployees(config)) {
    if (other.id === employeeId || other.weeklyOffPolicy !== 'FLEXIBLE') continue;
    if (!sharesRegularProcess(config, employeeId, other.id)) continue;
    for (const offDate of segment.dates) {
      const offEntry = entryByKey.get(`${other.id}|${offDate}`);
      if (!offEntry || offEntry.status !== 'WEEKLY_OFF' || offEntry.origin !== 'GENERATED')
        continue;
      for (const newDate of segment.dates) {
        if (newDate === offDate) continue;
        if (roster.covers.some((cover) => cover.employeeId === other.id && cover.date === newDate))
          continue;
        const newEntry = entryByKey.get(`${other.id}|${newDate}`);
        if (!newEntry || newEntry.status !== 'WORKING' || newEntry.origin !== 'GENERATED') continue;
        const hypothetical: RosterState = {
          ...roster,
          entries: roster.entries.map((entry) => {
            if (entry.employeeId !== other.id) return entry;
            if (entry.date === offDate) return { ...entry, status: 'WORKING' };
            if (entry.date === newDate) return { ...entry, status: 'WEEKLY_OFF' };
            return entry;
          }),
        };
        const afterConflicts = validate(hypothetical, config);
        const delta = computeDelta(baseline, afterConflicts);
        const suggestion: Suggestion = {
          type: 'SHIFT_WEEKLY_OFF',
          summaryKey: SUGGESTION_MESSAGES.SHIFT_WEEKLY_OFF.key,
          summaryParams: {
            employeeName: other.fullName,
            fromDate: offDate,
            toDate: newDate,
          },
          request: {
            method: 'PATCH',
            path: `/api/v1/rosters/${roster.month}/entries`,
            body: {
              changes: [
                { employeeId: other.id, date: offDate, status: 'WORKING' },
                { employeeId: other.id, date: newDate, status: 'WEEKLY_OFF' },
              ],
            },
          },
          delta,
        };
        results.push({
          suggestion,
          errors: severityCounts(afterConflicts).errors,
          code: other.employeeCode,
          id: other.id,
        });
      }
    }
  }
  return results.sort(
    (a, b) =>
      a.errors - b.errors ||
      (a.code < b.code ? -1 : a.code > b.code ? 1 : 0) ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

/** Section 11 suggestions. Only ERROR conflicts get suggestions. */
export function suggest(
  conflict: Conflict,
  roster: RosterState,
  config: EngineConfig,
): Suggestion[] {
  if (conflict.severity !== 'ERROR') return [];
  const limit = Math.max(0, config.settings.suggestionsPerConflict);
  if (limit === 0) return [];
  const baseline = validate(roster, config);
  let suggestions: Suggestion[] = [];

  if (conflict.code === 'NO_COVERAGE' || conflict.code === 'BELOW_MINIMUM') {
    if (conflict.scope.processId && conflict.scope.date) {
      suggestions = backupSuggestions(
        conflict,
        roster,
        config,
        conflict.scope.processId,
        conflict.scope.date,
        baseline,
      ).map((item) => item.suggestion);
    }
  } else if (conflict.code === 'INFEASIBLE_REQUIREMENT') {
    if (conflict.scope.processId && conflict.scope.date) {
      const covers = backupSuggestions(
        conflict,
        roster,
        config,
        conflict.scope.processId,
        conflict.scope.date,
        baseline,
      ).map((item) => item.suggestion);
      const assignments = addAssignmentSuggestions(
        conflict,
        roster,
        config,
        conflict.scope.processId,
        conflict.scope.date,
        baseline,
      ).map((item) => item.suggestion);
      suggestions = [...assignments, ...covers];
    }
  } else if (conflict.code === 'UNSTAFFED_PROCESS') {
    if (conflict.scope.processId) {
      const firstDate = datesInMonth(roster.month)[0];
      if (firstDate) {
        suggestions = addAssignmentSuggestions(
          conflict,
          roster,
          config,
          conflict.scope.processId,
          firstDate,
          baseline,
        ).map((item) => item.suggestion);
      }
    }
  } else if (conflict.code === 'WEEKLY_OFF_QUOTA_VIOLATION') {
    suggestions = shiftOffSuggestions(conflict, roster, config, baseline).map(
      (item) => item.suggestion,
    );
  }

  suggestions = suggestions.slice(0, limit);
  if (suggestions.length === 0 && limit > 0) suggestions = [makeEscalation(conflict)];
  return suggestions;
}

export function attachSuggestions(
  conflicts: Conflict[],
  roster: RosterState,
  config: EngineConfig,
): Conflict[] {
  return conflicts.map((conflict) => {
    if (conflict.severity !== 'ERROR') return conflict;
    return { ...conflict, suggestions: suggest(conflict, roster, config) };
  });
}

export function createConflictForSuggestionTest(
  input: Parameters<typeof makeConflict>[0],
): Conflict {
  return makeConflict(input);
}

export function countNonRollupErrors(conflicts: Conflict[]): number {
  return severityCounts(conflicts).errors;
}
