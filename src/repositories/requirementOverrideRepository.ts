import { getPrisma } from './prisma';

export interface RequirementOverrideCreateData {
  process: string;
  processId: string;
  scope: string;
  date?: string | null;
  weekday?: number | null;
  operates?: boolean | null;
  minStaff?: number | null;
  reason?: string | null;
}

export async function findRequirementOverrideById(id: string) {
  return getPrisma().requirementOverride.findUnique({ where: { id } });
}

export async function findRequirementOverridesByProcessId(processId: string) {
  return getPrisma().requirementOverride.findMany({ where: { processId } });
}

export async function createRequirementOverride(data: RequirementOverrideCreateData) {
  return getPrisma().requirementOverride.create({ data });
}

export async function updateRequirementOverride(
  id: string,
  data: Partial<RequirementOverrideCreateData>,
) {
  return getPrisma().requirementOverride.update({ where: { id }, data });
}

export async function deleteRequirementOverride(id: string) {
  return getPrisma().requirementOverride.delete({ where: { id } });
}
