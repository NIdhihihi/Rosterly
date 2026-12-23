import { datesInMonth } from './dates';
import { sortCells } from './order';
import { buildRequirementIndex, activeProcessesOf, getRequirement } from './requirements';
import type {
  BrandDay,
  CoverageCell,
  CoverageMatrix,
  CoverageStatus,
  Employee,
  EngineConfig,
  RosterState,
  ResourceModelResult,
} from './types';

export interface CoverageContext {
  dates: string[];
  activeEmployees: Employee[];
  activeProcessIds: string[];
  cells: CoverageCell[];
  cellByKey: Map<string, CoverageCell>;
  brandDays: BrandDay[];
}

export function buildCoverage(roster: RosterState, config: EngineConfig): CoverageContext {
  const dates = datesInMonth(roster.month);
  const activeEmployees = config.employees
    .filter((employee) => employee.isActive)
    .sort(
      (a, b) =>
        (a.employeeCode < b.employeeCode ? -1 : a.employeeCode > b.employeeCode ? 1 : 0) ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
  const activeEmployeeIds = new Set(activeEmployees.map((employee) => employee.id));
  const activeEmployeeById = new Map(activeEmployees.map((employee) => [employee.id, employee]));
  const processes = activeProcessesOf(config);
  const processById = new Map(processes.map((process) => [process.id, process]));
  const requirements = buildRequirementIndex(config, dates);

  const entryByKey = new Map<string, string>();
  for (const entry of roster.entries)
    entryByKey.set(`${entry.employeeId}|${entry.date}`, entry.status);

  const regularByProcess = new Map<string, Set<string>>();
  for (const assignment of config.assignments) {
    if (assignment.isBackupOnly) continue;
    if (!activeEmployeeIds.has(assignment.employeeId) || !processById.has(assignment.processId))
      continue;
    const set = regularByProcess.get(assignment.processId);
    if (set) set.add(assignment.employeeId);
    else regularByProcess.set(assignment.processId, new Set([assignment.employeeId]));
  }

  const coversByProcessDate = new Map<string, Set<string>>();
  for (const cover of roster.covers) {
    if (!activeEmployeeIds.has(cover.employeeId) || !processById.has(cover.processId)) continue;
    const key = `${cover.processId}|${cover.date}`;
    const set = coversByProcessDate.get(key);
    if (set) set.add(cover.employeeId);
    else coversByProcessDate.set(key, new Set([cover.employeeId]));
  }

  const cells: CoverageCell[] = [];
  const cellByKey = new Map<string, CoverageCell>();
  const cellByBrandDate = new Map<string, CoverageCell[]>();

  for (const process of processes) {
    const regular = regularByProcess.get(process.id) ?? new Set<string>();
    for (const date of dates) {
      const requirement = getRequirement(requirements, process.id, date);
      const required = requirement?.requiredStaff ?? 0;
      const covers = coversByProcessDate.get(`${process.id}|${date}`) ?? new Set<string>();
      const availableIds: string[] = [];
      for (const employee of activeEmployees) {
        const status = entryByKey.get(`${employee.id}|${date}`);
        if (status !== 'WORKING') continue;
        // A cover on a non-operating date is ignored for coverage (A-08).
        const covered = requirement?.operates === true && covers.has(employee.id);
        if (regular.has(employee.id) || covered) availableIds.push(employee.id);
      }
      availableIds.sort((a, b) => {
        const ca = activeEmployeeById.get(a)?.employeeCode ?? '';
        const cb = activeEmployeeById.get(b)?.employeeCode ?? '';
        return ca < cb ? -1 : ca > cb ? 1 : a < b ? -1 : a > b ? 1 : 0;
      });
      const available = availableIds.length;
      let status: CoverageStatus;
      if (required === 0) status = 'NOT_REQUIRED';
      else if (available < required) status = 'GAP';
      else if (available === required) status = 'AT_MINIMUM';
      else status = 'COVERED';

      const cell: CoverageCell = {
        processId: process.id,
        brandId: process.brandId,
        date,
        required,
        available,
        status,
        availableEmployeeIds: availableIds,
      };
      cells.push(cell);
      cellByKey.set(`${process.id}|${date}`, cell);
      const groupKey = `${process.brandId}|${date}`;
      const group = cellByBrandDate.get(groupKey);
      if (group) group.push(cell);
      else cellByBrandDate.set(groupKey, [cell]);
    }
  }

  const brandDays: BrandDay[] = [];
  const activeBrands = config.brands
    .filter((brand) => brand.isActive)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const brand of activeBrands) {
    for (const date of dates) {
      const group = cellByBrandDate.get(`${brand.id}|${date}`) ?? [];
      const operating = group.filter((cell) => {
        const requirement = getRequirement(requirements, cell.processId, date);
        return requirement?.operates === true;
      });
      const statuses = operating
        .map((cell) => cell.status)
        .filter((status) => status !== 'NOT_REQUIRED');
      let status: CoverageStatus = 'NOT_REQUIRED';
      if (statuses.includes('GAP')) status = 'GAP';
      else if (statuses.includes('AT_MINIMUM')) status = 'AT_MINIMUM';
      else if (statuses.includes('COVERED')) status = 'COVERED';
      brandDays.push({ brandId: brand.id, date, status });
    }
  }

  cells.sort((a, b) =>
    a.date < b.date
      ? -1
      : a.date > b.date
        ? 1
        : a.processId < b.processId
          ? -1
          : a.processId > b.processId
            ? 1
            : 0,
  );

  return {
    dates,
    activeEmployees,
    activeProcessIds: processes.map((process) => process.id),
    cells,
    cellByKey,
    brandDays,
  };
}

export function computeCoverage(roster: RosterState, config: EngineConfig): CoverageMatrix {
  const context = buildCoverage(roster, config);
  return { cells: sortCells(context.cells), brandDays: context.brandDays };
}

export function deriveResourceModel(config: EngineConfig): ResourceModelResult[] {
  const activeBrands = config.brands
    .filter((brand) => brand.isActive)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const activeEmployeeIds = new Set(
    config.employees.filter((employee) => employee.isActive).map((employee) => employee.id),
  );
  const activeProcesses = activeProcessesOf(config);
  const processByBrand = new Map<string, string[]>();
  for (const process of activeProcesses) {
    const list = processByBrand.get(process.brandId);
    if (list) list.push(process.id);
    else processByBrand.set(process.brandId, [process.id]);
  }
  const result: ResourceModelResult[] = [];
  for (const brand of activeBrands) {
    const brandProcessIds = new Set(processByBrand.get(brand.id) ?? []);
    const regular = new Set<string>();
    for (const assignment of config.assignments) {
      if (assignment.isBackupOnly) continue;
      if (!activeEmployeeIds.has(assignment.employeeId)) continue;
      if (!brandProcessIds.has(assignment.processId)) continue;
      regular.add(assignment.employeeId);
    }
    const regularEmployeeIds = [...regular].sort();
    const count = regularEmployeeIds.length;
    result.push({
      brandId: brand.id,
      model: count === 0 ? 'UNSTAFFED' : count === 1 ? 'SINGLE_RESOURCE' : 'MULTI_RESOURCE',
      regularEmployeeIds,
    });
  }
  return result;
}
