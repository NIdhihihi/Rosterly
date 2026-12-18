import { datesInMonth, weekdayIso } from './dates';
import type {
  CalendarProfile,
  DateStr,
  EffectiveRequirement,
  EngineConfig,
  MonthStr,
  Process,
  RequirementOverride,
} from './types';

export interface RequirementIndex {
  requirements: EffectiveRequirement[];
  byProcessDate: Map<string, EffectiveRequirement>;
}

function key(processId: string, date: DateStr): string {
  return `${processId}|${date}`;
}

export function activeProcessesOf(config: EngineConfig, processId?: string): Process[] {
  const activeBrandIds = new Set(
    config.brands.filter((brand) => brand.isActive).map((brand) => brand.id),
  );
  return config.processes
    .filter((process) => process.isActive && activeBrandIds.has(process.brandId))
    .filter((process) => !processId || process.id === processId)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export function buildRequirementIndex(config: EngineConfig, dates: DateStr[]): RequirementIndex {
  const holidayDates = new Set(config.holidays.map((holiday) => holiday.date));
  const profiles = new Map(config.calendarProfiles.map((profile) => [profile.id, profile]));
  const overridesByProcess = new Map<string, RequirementOverride[]>();
  for (const override of config.overrides) {
    const list = overridesByProcess.get(override.processId);
    if (list) list.push(override);
    else overridesByProcess.set(override.processId, [override]);
  }

  const requirements: EffectiveRequirement[] = [];
  const byProcessDate = new Map<string, EffectiveRequirement>();

  for (const process of activeProcessesOf(config)) {
    const profile: CalendarProfile | undefined = profiles.get(process.calendarProfileId);
    const overrides = overridesByProcess.get(process.id) ?? [];
    for (const date of dates) {
      const weekday = weekdayIso(date);
      const dateOverride = overrides.find((item) => item.scope === 'DATE' && item.date === date);
      const weekdayOverride = overrides.find(
        (item) => item.scope === 'WEEKDAY' && item.weekday === weekday,
      );
      const isHoliday = holidayDates.has(date);
      const profileDay = profile?.days.find((day) => day.weekday === weekday);

      let operates: boolean;
      if (dateOverride && dateOverride.operates !== null) operates = dateOverride.operates;
      else if (weekdayOverride && weekdayOverride.operates !== null)
        operates = weekdayOverride.operates;
      else if (isHoliday && profile?.holidayBehaviour === 'CLOSED') operates = false;
      else operates = profileDay?.operates ?? false;

      let requiredStaff = 0;
      if (operates) {
        if (dateOverride && dateOverride.minStaff !== null) requiredStaff = dateOverride.minStaff;
        else if (weekdayOverride && weekdayOverride.minStaff !== null)
          requiredStaff = weekdayOverride.minStaff;
        else requiredStaff = process.minStaffDefault;
      }

      const requirement: EffectiveRequirement = {
        processId: process.id,
        brandId: process.brandId,
        date,
        operates,
        requiredStaff,
      };
      requirements.push(requirement);
      byProcessDate.set(key(process.id, date), requirement);
    }
  }

  requirements.sort(
    (a, b) =>
      (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) ||
      (a.processId < b.processId ? -1 : a.processId > b.processId ? 1 : 0),
  );
  return { requirements, byProcessDate };
}

export function resolveRequirements(
  config: EngineConfig,
  dates: DateStr[],
): EffectiveRequirement[] {
  const sortedDates = [...new Set(dates)].sort();
  return buildRequirementIndex(config, sortedDates).requirements;
}

export function resolveMonthRequirements(config: EngineConfig, month: MonthStr): RequirementIndex {
  return buildRequirementIndex(config, datesInMonth(month));
}

export function getRequirement(
  index: RequirementIndex,
  processId: string,
  date: DateStr,
): EffectiveRequirement | undefined {
  return index.byProcessDate.get(key(processId, date));
}
