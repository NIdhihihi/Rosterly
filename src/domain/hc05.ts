import { buildRequirementIndex, getRequirement } from './requirements';
import { activeEmployees, ownRegularProcessIds } from './dayStatus';
import type { CoverAssignment, EngineConfig, Process, RosterState } from './types';

export interface ObligationWindow {
  processId: string;
  start: string | null;
  end: string | null;
  allocationPercent: number;
}

function minutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/** Overlap = max(starts) < min(ends). No shift window overlaps everything. */
export function shiftsOverlap(
  a: { start: string | null; end: string | null },
  b: { start: string | null; end: string | null },
): boolean {
  if (!a.start || !a.end || !b.start || !b.end) return true;
  return Math.max(minutes(a.start), minutes(b.start)) < Math.min(minutes(a.end), minutes(b.end));
}

function activeProcessMap(config: EngineConfig): Map<string, Process> {
  return new Map(
    config.processes.filter((process) => process.isActive).map((process) => [process.id, process]),
  );
}

export function obligationsForWorkingDay(
  config: EngineConfig,
  roster: RosterState,
  employeeId: string,
  date: string,
): ObligationWindow[] {
  const processes = activeProcessMap(config);
  const requirements = buildRequirementIndex(config, [date]);
  const obligations: ObligationWindow[] = [];

  for (const processId of ownRegularProcessIds(config, employeeId)) {
    const process = processes.get(processId);
    if (!process) continue;
    if (getRequirement(requirements, processId, date)?.operates !== true) continue;
    const assignment = config.assignments.find(
      (item) =>
        item.employeeId === employeeId && item.processId === processId && !item.isBackupOnly,
    );
    if (!assignment) continue;
    obligations.push({
      processId,
      start: process.shiftStart,
      end: process.shiftEnd,
      allocationPercent: assignment.allocationPercent,
    });
  }

  for (const cover of roster.covers) {
    if (cover.employeeId !== employeeId || cover.date !== date) continue;
    const process = processes.get(cover.processId);
    if (!process) continue;
    if (getRequirement(requirements, cover.processId, date)?.operates !== true) continue;
    obligations.push({
      processId: cover.processId,
      start: process.shiftStart,
      end: process.shiftEnd,
      allocationPercent: cover.allocationPercent,
    });
  }
  return obligations;
}

export function maxOverlapTotal(obligations: ObligationWindow[]): number {
  let max = 0;
  for (let i = 0; i < obligations.length; i += 1) {
    const current = obligations[i];
    if (!current) continue;
    let sum = 0;
    for (let j = 0; j < obligations.length; j += 1) {
      const other = obligations[j];
      if (!other) continue;
      if (shiftsOverlap(current, other)) sum += other.allocationPercent;
    }
    if (sum > max) max = sum;
  }
  return max;
}

export function hasOverlapViolation(
  config: EngineConfig,
  roster: RosterState,
  employeeId: string,
  date: string,
): boolean {
  if (
    ownRegularProcessIds(config, employeeId).length === 0 &&
    roster.covers.every((cover) => cover.employeeId !== employeeId || cover.date !== date)
  ) {
    return false;
  }
  const obligations = obligationsForWorkingDay(config, roster, employeeId, date);
  return maxOverlapTotal(obligations) > 100;
}

/** Check HC-05 if a cover is added for a candidate on a date. */
export function passesHc05WithCover(
  config: EngineConfig,
  roster: RosterState,
  employeeId: string,
  process: Process,
  date: string,
  allocationPercent: number,
): boolean {
  const entry = roster.entries.find((item) => item.employeeId === employeeId && item.date === date);
  const processes = activeProcessMap(config);
  const requirements = buildRequirementIndex(config, [date]);
  const employee = activeEmployees(config).find((item) => item.id === employeeId);
  if (!employee) return false;

  // A backup-only employee with no regular processes becomes WORKING when covered.
  const workingWithCover =
    entry?.status === 'WORKING' ||
    (ownRegularProcessIds(config, employeeId).length === 0 &&
      (entry?.status === 'NON_OPERATING' || entry?.status === 'PUBLIC_HOLIDAY'));
  if (!workingWithCover) return false;

  const obligations: ObligationWindow[] = [];
  if (entry?.status === 'WORKING') {
    for (const existing of obligationsForWorkingDay(config, roster, employeeId, date)) {
      obligations.push(existing);
    }
  } else {
    for (const cover of roster.covers) {
      if (cover.employeeId !== employeeId || cover.date !== date) continue;
      const covered = processes.get(cover.processId);
      if (!covered) continue;
      if (getRequirement(requirements, cover.processId, date)?.operates !== true) continue;
      obligations.push({
        processId: cover.processId,
        start: covered.shiftStart,
        end: covered.shiftEnd,
        allocationPercent: cover.allocationPercent,
      });
    }
  }
  obligations.push({
    processId: process.id,
    start: process.shiftStart,
    end: process.shiftEnd,
    allocationPercent,
  });
  return maxOverlapTotal(obligations) <= 100;
}

export function addCoverToRoster(
  config: EngineConfig,
  roster: RosterState,
  cover: CoverAssignment,
): RosterState {
  const own = ownRegularProcessIds(config, cover.employeeId);
  const entries = roster.entries.map((entry) => {
    if (entry.employeeId !== cover.employeeId || entry.date !== cover.date) return entry;
    if (own.length > 0) return entry;
    if (entry.status === 'NON_OPERATING' || entry.status === 'PUBLIC_HOLIDAY') {
      return { ...entry, status: 'WORKING' as const, origin: cover.origin };
    }
    return entry;
  });
  const covers = [...roster.covers, cover];
  return { ...roster, entries, covers };
}
