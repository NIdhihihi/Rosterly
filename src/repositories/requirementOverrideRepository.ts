import { resolveClient, type RepoClient } from './transaction';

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

export async function findRequirementOverrideById(id: string, client?: RepoClient) {
  return resolveClient(client).requirementOverride.findUnique({ where: { id } });
}

export async function findRequirementOverridesByProcessId(processId: string, client?: RepoClient) {
  return resolveClient(client).requirementOverride.findMany({ where: { processId } });
}

export async function findAllRequirementOverrides(client?: RepoClient) {
  return resolveClient(client).requirementOverride.findMany();
}

export async function createRequirementOverride(
  data: RequirementOverrideCreateData,
  client?: RepoClient,
) {
  return resolveClient(client).requirementOverride.create({ data });
}

export async function updateRequirementOverride(
  id: string,
  data: Partial<RequirementOverrideCreateData>,
  client?: RepoClient,
) {
  return resolveClient(client).requirementOverride.update({ where: { id }, data });
}

export async function deleteRequirementOverride(id: string, client?: RepoClient) {
  return resolveClient(client).requirementOverride.delete({ where: { id } });
}
