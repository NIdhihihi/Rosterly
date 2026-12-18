import { datesInMonth } from './dates';
import { buildCoverage } from './coverage';
import { activeProcessesOf, buildRequirementIndex, getRequirement } from './requirements';
import { attachSuggestions } from './suggest';
import { validate } from './validate';
import type {
  BrandVerdict,
  Conflict,
  CoverageStatus,
  CrossBrandImpact,
  EngineConfig,
  ImpactReason,
  ImpactReport,
  MonthStr,
  RosterState,
} from './types';

function addDaysToCoverage(
  baseline: RosterState,
  hypothetical: RosterState,
  config: EngineConfig,
  month: MonthStr,
  baselineConfig: EngineConfig,
  hypotheticalConfig: EngineConfig,
): ImpactReport {
  const dates = datesInMonth(month);
  const baselineConflicts = validate(baseline, baselineConfig);
  const hypotheticalConflicts = validate(hypothetical, hypotheticalConfig);
  const baselineMap = new Map(baselineConflicts.map((conflict) => [conflict.id, conflict]));
  const hypotheticalMap = new Map(hypotheticalConflicts.map((conflict) => [conflict.id, conflict]));
  const addedRaw: Conflict[] = [];
  const removed: Conflict[] = [];
  let unchangedCount = 0;
  for (const [id, conflict] of hypotheticalMap) {
    if (baselineMap.has(id)) unchangedCount += 1;
    else addedRaw.push(conflict);
  }
  const added = attachSuggestions(addedRaw, hypothetical, hypotheticalConfig);
  for (const [id, conflict] of baselineMap) {
    if (!hypotheticalMap.has(id)) removed.push(conflict);
  }

  const baselineCoverage = buildCoverage(baseline, baselineConfig);
  const hypotheticalCoverage = buildCoverage(hypothetical, hypotheticalConfig);
  const baselineRequirements = buildRequirementIndex(baselineConfig, dates);
  const hypotheticalRequirements = buildRequirementIndex(hypotheticalConfig, dates);
  const hypotheticalProcesses = activeProcessesOf(hypotheticalConfig);
  const processById = new Map(hypotheticalProcesses.map((process) => [process.id, process]));

  const brandIds = new Set<string>();
  for (const brand of baselineConfig.brands) if (brand.isActive) brandIds.add(brand.id);
  for (const brand of hypotheticalConfig.brands) if (brand.isActive) brandIds.add(brand.id);

  const perBrandVerdicts: BrandVerdict[] = [];
  for (const brandId of [...brandIds].sort()) {
    const brand =
      hypotheticalConfig.brands.find((item) => item.id === brandId) ??
      baselineConfig.brands.find((item) => item.id === brandId);
    if (!brand) continue;
    const brandProcesses = hypotheticalProcesses.filter((process) => process.brandId === brandId);
    const newShortfalls = added.filter((conflict) => {
      if (conflict.code !== 'NO_COVERAGE' && conflict.code !== 'BELOW_MINIMUM') return false;
      if (!conflict.scope.processId) return false;
      return processById.get(conflict.scope.processId)?.brandId === brandId;
    });
    if (newShortfalls.length > 0) {
      const reasons: ImpactReason[] = newShortfalls
        .filter((conflict) => conflict.scope.date && conflict.scope.processId)
        .map((conflict) => {
          const processId = conflict.scope.processId as string;
          const date = conflict.scope.date as string;
          const before =
            baselineCoverage.cellByKey.get(`${processId}|${date}`)?.status ?? 'NOT_REQUIRED';
          const after =
            hypotheticalCoverage.cellByKey.get(`${processId}|${date}`)?.status ?? 'NOT_REQUIRED';
          return { processId, date, before, after };
        });
      perBrandVerdicts.push({ brandId, brandName: brand.name, verdict: 'BREACHED', reasons });
      continue;
    }
    const degraded: ImpactReason[] = [];
    for (const process of brandProcesses) {
      for (const date of dates) {
        const beforeRequirement = getRequirement(baselineRequirements, process.id, date);
        const afterRequirement = getRequirement(hypotheticalRequirements, process.id, date);
        const beforeStatus: CoverageStatus =
          baselineCoverage.cellByKey.get(`${process.id}|${date}`)?.status ?? 'NOT_REQUIRED';
        const afterStatus: CoverageStatus =
          hypotheticalCoverage.cellByKey.get(`${process.id}|${date}`)?.status ?? 'NOT_REQUIRED';
        const beforeOperates = beforeRequirement?.operates === true;
        const afterOperates = afterRequirement?.operates === true;
        const wentToMinimum =
          beforeOperates &&
          afterOperates &&
          beforeStatus === 'COVERED' &&
          afterStatus === 'AT_MINIMUM';
        const newlyOperatingAtMinimum =
          !beforeOperates && afterOperates && afterStatus === 'AT_MINIMUM';
        if (wentToMinimum || newlyOperatingAtMinimum) {
          degraded.push({ processId: process.id, date, before: beforeStatus, after: afterStatus });
        }
      }
    }
    perBrandVerdicts.push({
      brandId,
      brandName: brand.name,
      verdict: degraded.length > 0 ? 'DEGRADED' : 'MAINTAINED',
      reasons: degraded,
    });
  }

  const crossBrand: CrossBrandImpact[] = addedRaw
    .filter(
      (conflict) =>
        conflict.code === 'CROSS_BRAND_GAP' && conflict.scope.date && conflict.scope.employeeId,
    )
    .map((conflict) => ({
      date: conflict.scope.date as string,
      employeeId: conflict.scope.employeeId as string,
      brandIds: [...(conflict.scope.brandIds ?? [])].sort(),
    }));

  return { added, removed, unchangedCount, perBrandVerdicts, crossBrand };
}

export function analyzeImpact(
  baseline: RosterState,
  hypothetical: RosterState,
  config: EngineConfig,
  month: MonthStr,
  baselineConfig?: EngineConfig,
  hypotheticalConfig?: EngineConfig,
): ImpactReport {
  return addDaysToCoverage(
    baseline,
    hypothetical,
    config,
    month,
    baselineConfig ?? config,
    hypotheticalConfig ?? config,
  );
}
