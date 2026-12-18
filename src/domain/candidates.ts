import { datesInMonth, weekSegments } from './dates';
import { activeEmployees, isBackupOnlyEmployee, ownRegularProcessIds } from './dayStatus';
import { passesHc05WithCover } from './hc05';
import { buildRequirementIndex, getRequirement } from './requirements';
import type { Employee, EngineConfig, Process, RosterState } from './types';

export interface BackupCandidate {
  employee: Employee;
  isBackupOnly: boolean;
  coverLoad: number;
  sameBrand: boolean;
  samePod: boolean;
}

export function isProcessOperatingOn(
  config: EngineConfig,
  processId: string,
  date: string,
): boolean {
  const requirement = buildRequirementIndex(config, [date]).byProcessDate.get(
    `${processId}|${date}`,
  );
  return requirement?.operates === true && (requirement?.requiredStaff ?? 0) > 0;
}

export function weekSegmentCoverLoad(
  config: EngineConfig,
  roster: RosterState,
  employeeId: string,
  date: string,
  extra?: { employeeId: string; date: string },
): number {
  const segments = weekSegments(datesInMonth(roster.month), config.settings.weekStartsOn);
  const segment = segments.find((item) => item.dates.includes(date));
  const segmentDates = new Set(segment?.dates ?? [date]);
  let load = roster.covers.filter(
    (cover) => cover.employeeId === employeeId && segmentDates.has(cover.date),
  ).length;
  if (extra && extra.employeeId === employeeId && segmentDates.has(extra.date)) load += 1;
  return load;
}

export function hasAssignmentToBrand(
  config: EngineConfig,
  employeeId: string,
  brandId: string,
): boolean {
  const activeBrandIds = new Set(
    config.brands.filter((brand) => brand.isActive).map((brand) => brand.id),
  );
  const activeProcessById = new Map(
    config.processes
      .filter((process) => process.isActive && activeBrandIds.has(process.brandId))
      .map((process) => [process.id, process]),
  );
  return config.assignments.some(
    (assignment) =>
      assignment.employeeId === employeeId &&
      activeProcessById.get(assignment.processId)?.brandId === brandId,
  );
}

export function conflictPodHint(
  config: EngineConfig,
  processId: string,
  conflictPodId?: string,
  causeEmployeeIds: string[] = [],
): string | undefined {
  if (conflictPodId) return conflictPodId;
  for (const employeeId of causeEmployeeIds) {
    const employee = config.employees.find((item) => item.id === employeeId);
    if (employee?.podId) return employee.podId;
  }
  const process = config.processes.find((item) => item.id === processId);
  if (!process) return undefined;
  const activeEmployeeIds = new Set(activeEmployees(config).map((employee) => employee.id));
  for (const assignment of config.assignments) {
    if (assignment.isBackupOnly || assignment.processId !== processId) continue;
    if (!activeEmployeeIds.has(assignment.employeeId)) continue;
    const employee = config.employees.find((item) => item.id === assignment.employeeId);
    if (employee?.podId) return employee.podId;
  }
  return undefined;
}

export interface CandidatePoolOptions {
  excludeAvailable?: boolean;
  requireOperating?: boolean;
}

/** Section 11 backup candidate pool. */
export function findBackupCandidates(
  config: EngineConfig,
  roster: RosterState,
  process: Process,
  date: string,
  options: CandidatePoolOptions = {},
): BackupCandidate[] {
  const excludeAvailable = options.excludeAvailable !== false;
  const requireOperating = options.requireOperating !== false;
  if (requireOperating && !isProcessOperatingOn(config, process.id, date)) return [];

  const activeBrandIds = new Set(
    config.brands.filter((brand) => brand.isActive).map((brand) => brand.id),
  );
  const activeProcesses = new Map(
    config.processes
      .filter((item) => item.isActive && activeBrandIds.has(item.brandId))
      .map((item) => [item.id, item]),
  );
  const activeEmployeeList = activeEmployees(config);
  const activeEmployeeIds = new Set(activeEmployeeList.map((employee) => employee.id));
  const entryStatus = new Map<string, string>();
  for (const entry of roster.entries) {
    if (entry.date === date) entryStatus.set(entry.employeeId, entry.status);
  }
  const available = new Set<string>();
  const regularIds = config.assignments
    .filter(
      (assignment) =>
        !assignment.isBackupOnly &&
        assignment.processId === process.id &&
        activeEmployeeIds.has(assignment.employeeId),
    )
    .map((assignment) => assignment.employeeId);
  const coverIds = roster.covers
    .filter(
      (cover) =>
        cover.processId === process.id &&
        cover.date === date &&
        activeEmployeeIds.has(cover.employeeId),
    )
    .map((cover) => cover.employeeId);
  for (const employeeId of [...regularIds, ...coverIds]) {
    if (entryStatus.get(employeeId) === 'WORKING') available.add(employeeId);
  }
  const defaultAllocation = config.settings.defaultCoverAllocationPercent;
  const result: BackupCandidate[] = [];

  for (const employee of activeEmployeeList) {
    if (excludeAvailable && available.has(employee.id)) continue;
    const hasSameTypeAssignment = config.assignments.some((assignment) => {
      if (assignment.employeeId !== employee.id) return false;
      const assignedProcess = activeProcesses.get(assignment.processId);
      return assignedProcess?.processTypeId === process.processTypeId;
    });
    if (!hasSameTypeAssignment) continue;
    const status = entryStatus.get(employee.id);
    if (!status || status === 'LEAVE' || status === 'COMP_OFF' || status === 'UNAVAILABLE')
      continue;
    const backupOnly = isBackupOnlyEmployee(config, employee.id);
    if (
      status !== 'WORKING' &&
      !(backupOnly && (status === 'NON_OPERATING' || status === 'PUBLIC_HOLIDAY'))
    ) {
      continue;
    }
    if (!passesHc05WithCover(config, roster, employee.id, process, date, defaultAllocation))
      continue;
    const podHint = conflictPodHint(config, process.id);
    result.push({
      employee,
      isBackupOnly: backupOnly,
      coverLoad: weekSegmentCoverLoad(config, roster, employee.id, date),
      sameBrand: hasAssignmentToBrand(config, employee.id, process.brandId),
      samePod: podHint !== undefined && employee.podId === podHint,
    });
  }
  return result;
}

export function sortBackupCandidates(
  candidates: BackupCandidate[],
  podHint: string | undefined,
): BackupCandidate[] {
  return [...candidates].sort((a, b) => {
    const podA = podHint && a.employee.podId === podHint ? 0 : 1;
    const podB = podHint && b.employee.podId === podHint ? 0 : 1;
    if (podA !== podB) return podA - podB;
    const brandA = a.sameBrand ? 0 : 1;
    const brandB = b.sameBrand ? 0 : 1;
    if (brandA !== brandB) return brandA - brandB;
    if (a.coverLoad !== b.coverLoad) return a.coverLoad - b.coverLoad;
    if (a.employee.employeeCode !== b.employee.employeeCode) {
      return a.employee.employeeCode < b.employee.employeeCode ? -1 : 1;
    }
    return a.employee.id < b.employee.id ? -1 : a.employee.id > b.employee.id ? 1 : 0;
  });
}

export function processById(config: EngineConfig, processId: string): Process | undefined {
  return config.processes.find((process) => process.id === processId && process.isActive);
}

export function requirementFor(config: EngineConfig, processId: string, date: string) {
  return getRequirement(buildRequirementIndex(config, [date]), processId, date);
}

export function sharesRegularProcess(config: EngineConfig, a: string, b: string): boolean {
  const ownA = new Set(ownRegularProcessIds(config, a));
  return ownRegularProcessIds(config, b).some((processId) => ownA.has(processId));
}
