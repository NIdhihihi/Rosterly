import { datesInMonth, isDateStr, isMonthStr, weekSegments, weekdayIso } from './dates';
import { sharesRegularProcess } from './candidates';
import { severityCounts } from './conflictFactory';
import { buildCoverage, deriveResourceModel } from './coverage';
import {
  activeEmployees,
  buildDayContext,
  ownRegularProcessIds,
  resolveFixedOffs,
  resolveLockedFromContext,
  type DayResolutionContext,
} from './dayStatus';
import { getRequirement } from './requirements';
import { maxOverlapTotal } from './hc05';
import { sortCovers, sortEntries } from './order';
import { attachSuggestions } from './suggest';
import { validate } from './validate';
import type {
  Conflict,
  CoverAssignment,
  DateStr,
  Employee,
  EngineConfig,
  EngineInputs,
  GenerateOptions,
  GenerationResult,
  RosterEntry,
  RosterState,
} from './types';

function key(employeeId: string, date: string): string {
  return `${employeeId}|${date}`;
}

function planStatus(
  entries: Map<string, RosterEntry>,
  employeeId: string,
  date: string,
): RosterEntry['status'] {
  return entries.get(key(employeeId, date))?.status ?? 'WORKING';
}

function countTeamOffs(entries: Map<string, RosterEntry>, date: string): number {
  let count = 0;
  for (const entry of entries.values()) {
    if (entry.date !== date) continue;
    if (
      entry.status === 'WEEKLY_OFF' ||
      entry.status === 'LEAVE' ||
      entry.status === 'COMP_OFF' ||
      entry.status === 'UNAVAILABLE'
    )
      count += 1;
  }
  return count;
}

function activeRegularProcessMap(config: EngineConfig): Map<
  string,
  {
    brandId: string;
    processTypeId: string;
    shiftStart: string | null;
    shiftEnd: string | null;
    requiredStaff: number;
  }
> {
  const map = new Map<
    string,
    {
      brandId: string;
      processTypeId: string;
      shiftStart: string | null;
      shiftEnd: string | null;
      requiredStaff: number;
    }
  >();
  const activeBrandIds = new Set(
    config.brands.filter((brand) => brand.isActive).map((brand) => brand.id),
  );
  for (const process of config.processes) {
    if (!process.isActive || !activeBrandIds.has(process.brandId)) continue;
    map.set(process.id, {
      brandId: process.brandId,
      processTypeId: process.processTypeId,
      shiftStart: process.shiftStart,
      shiftEnd: process.shiftEnd,
      requiredStaff: process.minStaffDefault,
    });
  }
  return map;
}

function regularAssigneesByProcess(config: EngineConfig): Map<string, string[]> {
  const activeProcessMap = activeRegularProcessMap(config);
  const activeEmployeeIds = new Set(activeEmployees(config).map((employee) => employee.id));
  const map = new Map<string, string[]>();
  for (const processId of activeProcessMap.keys()) map.set(processId, []);
  for (const assignment of config.assignments) {
    if (assignment.isBackupOnly) continue;
    if (
      !activeEmployeeIds.has(assignment.employeeId) ||
      !activeProcessMap.has(assignment.processId)
    )
      continue;
    map.get(assignment.processId)?.push(assignment.employeeId);
  }
  return map;
}

function applyCoverToPlan(
  config: EngineConfig,
  entries: Map<string, RosterEntry>,
  covers: CoverAssignment[],
  cover: CoverAssignment,
): void {
  covers.push(cover);
  const own = ownRegularProcessIds(config, cover.employeeId);
  if (own.length > 0) return;
  const current = entries.get(key(cover.employeeId, cover.date));
  if (!current) return;
  if (current.status === 'NON_OPERATING' || current.status === 'PUBLIC_HOLIDAY') {
    entries.set(key(cover.employeeId, cover.date), {
      employeeId: cover.employeeId,
      date: cover.date,
      status: 'WORKING',
      origin: cover.origin,
    });
  }
}

function availableWithoutEmployee(
  config: EngineConfig,
  ctx: DayResolutionContext,
  entries: Map<string, RosterEntry>,
  covers: CoverAssignment[],
  processId: string,
  date: string,
  excludedEmployeeId: string,
  regularByProcess: Map<string, string[]>,
): number {
  const available = new Set<string>();
  for (const employeeId of regularByProcess.get(processId) ?? []) {
    if (employeeId === excludedEmployeeId) continue;
    if (planStatus(entries, employeeId, date) === 'WORKING') available.add(employeeId);
  }
  for (const cover of covers) {
    if (cover.processId !== processId || cover.date !== date) continue;
    if (cover.employeeId === excludedEmployeeId) continue;
    if (planStatus(entries, cover.employeeId, date) === 'WORKING') available.add(cover.employeeId);
  }
  void ctx;
  void config;
  return available.size;
}

function slackFeasible(
  config: EngineConfig,
  ctx: DayResolutionContext,
  entries: Map<string, RosterEntry>,
  covers: CoverAssignment[],
  regularByProcess: Map<string, string[]>,
  ownByEmployee: Map<string, string[]>,
  employee: Employee,
  date: string,
): boolean {
  const own = ownByEmployee.get(employee.id) ?? [];
  for (const processId of own) {
    const requirement = getRequirement(ctx.requirements, processId, date);
    if (!requirement?.operates || requirement.requiredStaff <= 0) continue;
    const available = availableWithoutEmployee(
      config,
      ctx,
      entries,
      covers,
      processId,
      date,
      employee.id,
      regularByProcess,
    );
    if (available < requirement.requiredStaff) return false;
  }
  return true;
}

function remainingSlack(
  config: EngineConfig,
  ctx: DayResolutionContext,
  entries: Map<string, RosterEntry>,
  covers: CoverAssignment[],
  regularByProcess: Map<string, string[]>,
  ownByEmployee: Map<string, string[]>,
  employee: Employee,
  date: string,
  extraCovers: CoverAssignment[] = [],
): number {
  const allCovers = extraCovers.length > 0 ? [...covers, ...extraCovers] : covers;
  let slack = 0;
  for (const processId of ownByEmployee.get(employee.id) ?? []) {
    const requirement = getRequirement(ctx.requirements, processId, date);
    if (!requirement?.operates || requirement.requiredStaff <= 0) continue;
    const available = availableWithoutEmployee(
      config,
      ctx,
      entries,
      allCovers,
      processId,
      date,
      employee.id,
      regularByProcess,
    );
    slack += available - requirement.requiredStaff;
  }
  return slack;
}

function emptyDateEligible(
  entries: Map<string, RosterEntry>,
  covers: CoverAssignment[],
  employeeId: string,
  date: string,
): boolean {
  if (entries.has(key(employeeId, date))) return false;
  if (covers.some((cover) => cover.employeeId === employeeId && cover.date === date)) return false;
  return true;
}

function tryBackupCovers(
  config: EngineConfig,
  ctx: DayResolutionContext,
  entries: Map<string, RosterEntry>,
  covers: CoverAssignment[],
  regularByProcess: Map<string, string[]>,
  ownByEmployee: Map<string, string[]>,
  employee: Employee,
  date: string,
  processMeta: Map<
    string,
    {
      brandId: string;
      processTypeId: string;
      shiftStart: string | null;
      shiftEnd: string | null;
      requiredStaff: number;
    }
  >,
): CoverAssignment[] | null {
  if (!config.settings.generatorUsesBackupCover) return null;
  const localEntries = new Map(entries);
  const localCovers = [...covers];
  const chosen: CoverAssignment[] = [];
  const allocation = config.settings.defaultCoverAllocationPercent;
  const activeEmployeeList = activeEmployees(config);
  const regularAllocationByKey = new Map<string, number>();
  for (const assignment of config.assignments) {
    if (assignment.isBackupOnly) continue;
    regularAllocationByKey.set(
      `${assignment.employeeId}|${assignment.processId}`,
      assignment.allocationPercent,
    );
  }
  const hasAssignmentByType = new Map<string, Set<string>>();
  for (const employeeItem of activeEmployeeList)
    hasAssignmentByType.set(employeeItem.id, new Set());
  for (const assignment of config.assignments) {
    const meta = processMeta.get(assignment.processId);
    if (!meta) continue;
    hasAssignmentByType.get(assignment.employeeId)?.add(meta.processTypeId);
  }
  const coversByEmployeeDate = new Map<string, CoverAssignment[]>();
  for (const cover of localCovers) {
    const coverKey = key(cover.employeeId, cover.date);
    const list = coversByEmployeeDate.get(coverKey);
    if (list) list.push(cover);
    else coversByEmployeeDate.set(coverKey, [cover]);
  }

  for (const processId of ownByEmployee.get(employee.id) ?? []) {
    const requirement = getRequirement(ctx.requirements, processId, date);
    if (!requirement?.operates || requirement.requiredStaff <= 0) continue;
    let available = availableWithoutEmployee(
      config,
      ctx,
      localEntries,
      localCovers,
      processId,
      date,
      employee.id,
      regularByProcess,
    );
    let deficit = requirement.requiredStaff - available;
    if (deficit <= 0) continue;
    const meta = processMeta.get(processId);
    if (!meta) return null;
    while (deficit > 0) {
      const availableIds = new Set<string>();
      for (const regularId of regularByProcess.get(processId) ?? []) {
        if (planStatus(localEntries, regularId, date) === 'WORKING') availableIds.add(regularId);
      }
      for (const cover of localCovers) {
        if (cover.processId !== processId || cover.date !== date) continue;
        if (planStatus(localEntries, cover.employeeId, date) === 'WORKING')
          availableIds.add(cover.employeeId);
      }
      const candidates: Array<{
        employee: Employee;
        samePod: boolean;
        sameBrand: boolean;
        coverLoad: number;
        changedEntries: number;
      }> = [];
      for (const candidate of activeEmployeeList) {
        if (candidate.id === employee.id) continue;
        if (availableIds.has(candidate.id)) continue;
        if (
          chosen.some(
            (cover) =>
              cover.processId === processId &&
              cover.date === date &&
              cover.employeeId === candidate.id,
          )
        )
          continue;
        if (!hasAssignmentByType.get(candidate.id)?.has(meta.processTypeId)) continue;
        const status = planStatus(localEntries, candidate.id, date);
        if (status === 'LEAVE' || status === 'COMP_OFF' || status === 'UNAVAILABLE') continue;
        const backupOnly = (ownByEmployee.get(candidate.id) ?? []).length === 0;
        if (
          status !== 'WORKING' &&
          !(backupOnly && (status === 'NON_OPERATING' || status === 'PUBLIC_HOLIDAY'))
        )
          continue;
        const obligations: Array<{
          processId: string;
          start: string | null;
          end: string | null;
          allocationPercent: number;
        }> = [];
        if (status === 'WORKING') {
          for (const ownProcessId of ownByEmployee.get(candidate.id) ?? []) {
            const ownMeta = processMeta.get(ownProcessId);
            if (!ownMeta) continue;
            if (getRequirement(ctx.requirements, ownProcessId, date)?.operates !== true) continue;
            obligations.push({
              processId: ownProcessId,
              start: ownMeta.shiftStart,
              end: ownMeta.shiftEnd,
              allocationPercent:
                regularAllocationByKey.get(`${candidate.id}|${ownProcessId}`) ?? 100,
            });
          }
        }
        for (const cover of coversByEmployeeDate.get(key(candidate.id, date)) ?? []) {
          const coverMeta = processMeta.get(cover.processId);
          if (!coverMeta) continue;
          if (getRequirement(ctx.requirements, cover.processId, date)?.operates !== true) continue;
          obligations.push({
            processId: cover.processId,
            start: coverMeta.shiftStart,
            end: coverMeta.shiftEnd,
            allocationPercent: cover.allocationPercent,
          });
        }
        obligations.push({
          processId,
          start: meta.shiftStart,
          end: meta.shiftEnd,
          allocationPercent: allocation,
        });
        if (maxOverlapTotal(obligations) > 100) continue;
        let coverLoad = 0;
        for (const cover of coversByEmployeeDate.get(key(candidate.id, date)) ?? []) {
          if (cover.date === date) coverLoad += 1;
        }
        const sameBrand = config.assignments.some((assignment) => {
          if (assignment.employeeId !== candidate.id) return false;
          return processMeta.get(assignment.processId)?.brandId === meta.brandId;
        });
        candidates.push({
          employee: candidate,
          samePod: candidate.podId === employee.podId,
          sameBrand,
          coverLoad,
          // A backup-only cover also changes the employee's day status (SC-04).
          changedEntries: backupOnly ? 2 : 1,
        });
      }
      // All eligible candidates keep the same error count; the remaining
      // section 11 keys apply in order: pod, brand, cover load, changed
      // entries, employee code, id.
      candidates.sort(
        (a, b) =>
          (a.samePod ? 0 : 1) - (b.samePod ? 0 : 1) ||
          (a.sameBrand ? 0 : 1) - (b.sameBrand ? 0 : 1) ||
          a.coverLoad - b.coverLoad ||
          a.changedEntries - b.changedEntries ||
          (a.employee.employeeCode < b.employee.employeeCode
            ? -1
            : a.employee.employeeCode > b.employee.employeeCode
              ? 1
              : 0) ||
          (a.employee.id < b.employee.id ? -1 : a.employee.id > b.employee.id ? 1 : 0),
      );
      const best = candidates[0];
      if (!best) return null;
      const cover: CoverAssignment = {
        processId,
        employeeId: best.employee.id,
        date,
        allocationPercent: allocation,
        origin: 'GENERATED',
      };
      chosen.push(cover);
      applyCoverToPlan(config, localEntries, localCovers, cover);
      const coverKey = key(cover.employeeId, cover.date);
      const list = coversByEmployeeDate.get(coverKey);
      if (list) list.push(cover);
      else coversByEmployeeDate.set(coverKey, [cover]);
      available = availableWithoutEmployee(
        config,
        ctx,
        localEntries,
        localCovers,
        processId,
        date,
        employee.id,
        regularByProcess,
      );
      deficit = requirement.requiredStaff - available;
    }
  }
  return chosen.length > 0 ? chosen : [];
}

interface RankedDate {
  date: DateStr;
  rowValue: number;
  teamOffs: number;
  slack: number;
  covers: CoverAssignment[];
}

function rankDate(
  config: EngineConfig,
  ctx: DayResolutionContext,
  entries: Map<string, RosterEntry>,
  covers: CoverAssignment[],
  regularByProcess: Map<string, string[]>,
  ownByEmployee: Map<string, string[]>,
  employee: Employee,
  date: string,
  extraCovers: CoverAssignment[],
): RankedDate {
  const preferred = employee.preferredWeeklyOffWeekdays.includes(weekdayIso(date)) ? 0 : 1;
  return {
    date,
    rowValue: preferred,
    teamOffs: countTeamOffs(entries, date),
    slack: remainingSlack(
      config,
      ctx,
      entries,
      covers,
      regularByProcess,
      ownByEmployee,
      employee,
      date,
      extraCovers,
    ),
    covers: extraCovers,
  };
}

function compareRanked(a: RankedDate, b: RankedDate): number {
  return (
    a.rowValue - b.rowValue ||
    a.teamOffs - b.teamOffs ||
    b.slack - a.slack ||
    (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)
  );
}

function resolveExistingEntry(
  existing: RosterState | undefined,
  employeeId: string,
  date: string,
): RosterEntry | undefined {
  return existing?.entries.find((entry) => entry.employeeId === employeeId && entry.date === date);
}

export function generate(
  config: EngineConfig,
  inputs: EngineInputs,
  options: GenerateOptions,
): GenerationResult {
  const { month, mode, existing, window } = options;
  if (!isMonthStr(month)) throw new Error('INVALID_MONTH');
  const dates = datesInMonth(month);
  if (mode === 'REPAIR_WINDOW') {
    if (!window || !isDateStr(window.from) || !isDateStr(window.to))
      throw new Error('INVALID_WINDOW');
    if (window.from > window.to) throw new Error('INVALID_WINDOW');
    if (window.from < dates[0]! || window.to > dates[dates.length - 1]!)
      throw new Error('INVALID_WINDOW');
  }

  const ctx = buildDayContext(config, inputs, dates);
  const { lockedByKey, lockedEntries } = resolveLockedFromContext(ctx);
  const entries = new Map<string, RosterEntry>();
  const covers: CoverAssignment[] = [];
  const fixedKeys = new Set<string>();
  const windowEmployees = window?.employeeIds ? new Set(window.employeeIds) : null;
  const isAffected = (employeeId: string, date: string): boolean => {
    if (mode !== 'REPAIR_WINDOW') return true;
    if (!window) return true;
    if (date < window.from || date > window.to) return false;
    if (windowEmployees && !windowEmployees.has(employeeId)) return false;
    return true;
  };

  // Step 2: locked entries rows 1-3 and 5-6.
  if (mode === 'REPAIR_WINDOW') {
    for (const employee of activeEmployees(config)) {
      for (const date of dates) {
        const k = key(employee.id, date);
        if (isAffected(employee.id, date)) {
          const locked = lockedByKey.get(k);
          if (locked)
            entries.set(k, {
              employeeId: locked.employeeId,
              date: locked.date,
              status: locked.status,
              origin: 'INPUT_LOCKED',
            });
          else {
            const existingEntry = resolveExistingEntry(existing, employee.id, date);
            if (existingEntry?.origin === 'MANUAL') entries.set(k, { ...existingEntry });
          }
        } else {
          const existingEntry = resolveExistingEntry(existing, employee.id, date);
          if (existingEntry) entries.set(k, { ...existingEntry });
          else {
            const locked = lockedByKey.get(k);
            if (locked)
              entries.set(k, {
                employeeId: locked.employeeId,
                date: locked.date,
                status: locked.status,
                origin: 'INPUT_LOCKED',
              });
          }
        }
      }
    }
    const kept = existing?.covers ?? [];
    for (const cover of kept) {
      const affected = isAffected(cover.employeeId, cover.date);
      if (cover.origin === 'MANUAL' || !affected) {
        covers.push({ ...cover });
        applyCoverToPlan(config, entries, covers, { ...cover });
      }
    }
  } else {
    for (const locked of lockedEntries) {
      entries.set(key(locked.employeeId, locked.date), {
        employeeId: locked.employeeId,
        date: locked.date,
        status: locked.status,
        origin: 'INPUT_LOCKED',
      });
    }
    if (mode === 'PRESERVE_MANUAL' && existing) {
      for (const entry of existing.entries) {
        if (entry.origin !== 'MANUAL') continue;
        const k = key(entry.employeeId, entry.date);
        if (!entries.has(k)) entries.set(k, { ...entry });
      }
      for (const cover of existing.covers) {
        if (cover.origin !== 'MANUAL') continue;
        covers.push({ ...cover });
        applyCoverToPlan(config, entries, covers, { ...cover });
      }
    }
  }

  // Step 3: fixed weekly offs for FIXED_DAYS employees.
  const fixedOffs = resolveFixedOffs(config, inputs, dates);
  for (const off of fixedOffs) {
    const k = key(off.employeeId, off.date);
    if (entries.has(k)) continue;
    if (mode === 'REPAIR_WINDOW' && !isAffected(off.employeeId, off.date)) continue;
    entries.set(k, { ...off });
  }

  // Any entry present now is fixed for flexible-off placement.
  for (const k of entries.keys()) fixedKeys.add(k);

  // Apply row 4 to existing covers for backup-only employees.
  for (const cover of covers) applyCoverToPlan(config, entries, covers, cover);

  const regularByProcess = regularAssigneesByProcess(config);
  const processMeta = activeRegularProcessMap(config);
  const activeEmployeeList = activeEmployees(config);
  const ownByEmployee = new Map(
    activeEmployeeList.map((employee) => [employee.id, ownRegularProcessIds(config, employee.id)]),
  );

  // Step 5: flexible weekly offs.
  const flexibleQuota = (employee: Employee): number =>
    employee.weeklyOffsPerWeek ?? config.settings.defaultWeeklyOffsPerWeek;
  const singleResourceMembers = new Set<string>();
  for (const model of deriveResourceModel(config)) {
    if (model.model === 'SINGLE_RESOURCE')
      for (const id of model.regularEmployeeIds) singleResourceMembers.add(id);
  }
  const flexibleEmployees = activeEmployeeList.filter(
    (employee) => employee.weeklyOffPolicy === 'FLEXIBLE' && flexibleQuota(employee) > 0,
  );
  const countFeasibleDays = (employee: Employee): number => {
    let count = 0;
    for (const date of dates) {
      if (mode === 'REPAIR_WINDOW' && !isAffected(employee.id, date)) continue;
      if (!emptyDateEligible(entries, covers, employee.id, date)) continue;
      if (
        slackFeasible(config, ctx, entries, covers, regularByProcess, ownByEmployee, employee, date)
      )
        count += 1;
    }
    return count;
  };
  const candidateCounts = new Map<string, number>();
  for (const employee of flexibleEmployees)
    candidateCounts.set(employee.id, countFeasibleDays(employee));
  flexibleEmployees.sort(
    (a, b) =>
      (candidateCounts.get(a.id) ?? 0) - (candidateCounts.get(b.id) ?? 0) ||
      (singleResourceMembers.has(a.id) ? 0 : 1) - (singleResourceMembers.has(b.id) ? 0 : 1) ||
      (a.employeeCode < b.employeeCode ? -1 : a.employeeCode > b.employeeCode ? 1 : 0) ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );

  const segments = weekSegments(dates, config.settings.weekStartsOn);
  // Covers attached while placing a flexible off, keyed by employee|date of the off.
  const offAttachedCovers = new Map<string, CoverAssignment[]>();
  for (const employee of flexibleEmployees) {
    const quota = flexibleQuota(employee);
    for (const segment of segments) {
      const required =
        segment.dates.length === 7 ? quota : Math.floor((quota * segment.dates.length) / 7);
      if (required <= 0) continue;
      let restTaken = 0;
      for (const date of segment.dates) {
        const status = entries.get(key(employee.id, date))?.status;
        if (!status) continue;
        if (
          status === 'WEEKLY_OFF' ||
          status === 'LEAVE' ||
          status === 'COMP_OFF' ||
          status === 'UNAVAILABLE'
        )
          restTaken += 1;
        else if (
          status === 'NON_OPERATING' &&
          config.settings.nonOperatingWeekdaysCountTowardWeeklyOff
        )
          restTaken += 1;
      }
      let shortfall = Math.max(0, required - restTaken);
      while (shortfall > 0) {
        const slackCandidates: RankedDate[] = [];
        for (const date of segment.dates) {
          if (mode === 'REPAIR_WINDOW' && !isAffected(employee.id, date)) continue;
          if (!emptyDateEligible(entries, covers, employee.id, date)) continue;
          if (
            !slackFeasible(
              config,
              ctx,
              entries,
              covers,
              regularByProcess,
              ownByEmployee,
              employee,
              date,
            )
          )
            continue;
          slackCandidates.push(
            rankDate(
              config,
              ctx,
              entries,
              covers,
              regularByProcess,
              ownByEmployee,
              employee,
              date,
              [],
            ),
          );
        }
        let chosen: RankedDate | undefined = slackCandidates.sort(compareRanked)[0];
        if (!chosen && config.settings.generatorUsesBackupCover) {
          const coverCandidates: RankedDate[] = [];
          for (const date of segment.dates) {
            if (mode === 'REPAIR_WINDOW' && !isAffected(employee.id, date)) continue;
            if (!emptyDateEligible(entries, covers, employee.id, date)) continue;
            const coverPlan = tryBackupCovers(
              config,
              ctx,
              entries,
              covers,
              regularByProcess,
              ownByEmployee,
              employee,
              date,
              processMeta,
            );
            if (coverPlan === null || coverPlan.length === 0) continue;
            coverCandidates.push(
              rankDate(
                config,
                ctx,
                entries,
                covers,
                regularByProcess,
                ownByEmployee,
                employee,
                date,
                coverPlan,
              ),
            );
          }
          chosen = coverCandidates.sort(compareRanked)[0];
        }
        if (!chosen) break;
        for (const cover of chosen.covers) applyCoverToPlan(config, entries, covers, cover);
        if (chosen.covers.length > 0) {
          offAttachedCovers.set(
            key(employee.id, chosen.date),
            chosen.covers.map((cover) => ({ ...cover })),
          );
        }
        entries.set(key(employee.id, chosen.date), {
          employeeId: employee.id,
          date: chosen.date,
          status: 'WEEKLY_OFF',
          origin: 'GENERATED',
        });
        shortfall -= 1;
      }
    }
  }

  // Step 6: fill remaining unset entries with WORKING.
  for (const employee of activeEmployees(config)) {
    for (const date of dates) {
      const k = key(employee.id, date);
      if (!entries.has(k)) {
        entries.set(k, { employeeId: employee.id, date, status: 'WORKING', origin: 'GENERATED' });
      }
    }
  }

  let roster: RosterState = {
    month,
    entries: sortEntries([...entries.values()], config.employees),
    covers: sortCovers(covers, config.employees),
  };

  // Step 7: validate.
  let conflicts: Conflict[] = validate(roster, config);
  let iterations = 0;
  const maxIterations = Math.max(0, config.settings.maxRepairIterations);

  // Step 8: bounded repair loop.
  while (iterations < maxIterations) {
    const quotaConflicts = conflicts.filter(
      (conflict) =>
        conflict.code === 'WEEKLY_OFF_QUOTA_VIOLATION' &&
        conflict.severity === 'ERROR' &&
        !conflict.isRollup,
    );
    if (quotaConflicts.length === 0) break;
    const beforeErrors = severityCounts(conflicts).errors;
    let applied = false;
    const employeeById = new Map(config.employees.map((employee) => [employee.id, employee]));
    const editableEntryMap = new Map(
      roster.entries
        .filter(
          (entry) =>
            !fixedKeys.has(key(entry.employeeId, entry.date)) && entry.origin === 'GENERATED',
        )
        .map((entry) => [key(entry.employeeId, entry.date), entry]),
    );

    outer: for (const violation of quotaConflicts) {
      const xId = violation.scope.employeeId;
      if (!xId) continue;
      const x = employeeById.get(xId);
      if (!x) continue;
      const others = activeEmployees(config)
        .filter(
          (employee) =>
            employee.id !== xId &&
            employee.weeklyOffPolicy === 'FLEXIBLE' &&
            sharesRegularProcess(config, xId, employee.id),
        )
        .sort(
          (a, b) =>
            (a.employeeCode < b.employeeCode ? -1 : a.employeeCode > b.employeeCode ? 1 : 0) ||
            (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
        );
      for (const other of others) {
        for (const segment of segments) {
          for (const offDate of segment.dates) {
            const otherOff = editableEntryMap.get(key(other.id, offDate));
            if (!otherOff || otherOff.status !== 'WEEKLY_OFF') continue;
            const xEntry = editableEntryMap.get(key(xId, offDate));
            if (!xEntry || xEntry.status !== 'WORKING') continue;
            for (const newDate of segment.dates) {
              if (newDate === offDate) continue;
              const target = editableEntryMap.get(key(other.id, newDate));
              if (!target || target.status !== 'WORKING') continue;
              if (
                roster.covers.some(
                  (cover) => cover.employeeId === other.id && cover.date === newDate,
                )
              )
                continue;
              const attached = offAttachedCovers.get(key(other.id, offDate)) ?? [];
              const otherOffCovers = roster.covers.filter(
                (cover) => cover.employeeId === other.id && cover.date === offDate,
              );
              const isAttached = (cover: CoverAssignment): boolean =>
                attached.some(
                  (item) =>
                    item.processId === cover.processId &&
                    item.employeeId === cover.employeeId &&
                    item.date === cover.date,
                );
              if (otherOffCovers.some((cover) => !isAttached(cover))) continue;
              const removals = otherOffCovers.filter(isAttached);
              const candidate: RosterState = {
                ...roster,
                entries: roster.entries.map((entry) => {
                  if (entry.employeeId === other.id && entry.date === offDate)
                    return { ...entry, status: 'WORKING' };
                  if (entry.employeeId === other.id && entry.date === newDate)
                    return { ...entry, status: 'WEEKLY_OFF' };
                  if (entry.employeeId === xId && entry.date === offDate)
                    return { ...entry, status: 'WEEKLY_OFF' };
                  return entry;
                }),
                covers: roster.covers.filter((cover) => !removals.includes(cover)),
              };
              const candidateConflicts = validate(candidate, config);
              if (severityCounts(candidateConflicts).errors < beforeErrors) {
                roster = candidate;
                conflicts = candidateConflicts;
                iterations += 1;
                applied = true;
                break outer;
              }
            }
          }
        }
      }
    }
    if (!applied) break;
  }

  // Step 9: final validation, suggestions, coverage and summary.
  conflicts = validate(roster, config);
  const withSuggestions = attachSuggestions(conflicts, roster, config);
  const coverage = buildCoverage(roster, config);
  const counts = severityCounts(withSuggestions);
  return {
    roster,
    conflicts: withSuggestions,
    coverage: { cells: coverage.cells, brandDays: coverage.brandDays },
    summary: {
      entries: roster.entries.length,
      covers: roster.covers.length,
      errors: counts.errors,
      warnings: counts.warnings,
      info: counts.info,
      iterations,
      mode,
    },
  };
}
