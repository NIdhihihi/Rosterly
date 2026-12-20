import { resolveClient, type RepoClient } from './transaction';

export interface UnavailabilityCreateData {
  employee: string;
  employeeId: string;
  date: string;
  reason?: string | null;
}

export async function findUnavailabilityById(id: string, client?: RepoClient) {
  return resolveClient(client).unavailability.findUnique({ where: { id } });
}

export async function findUnavailabilitiesByEmployeeId(employeeId: string, client?: RepoClient) {
  return resolveClient(client).unavailability.findMany({ where: { employeeId } });
}

export async function findAllUnavailability(client?: RepoClient) {
  return resolveClient(client).unavailability.findMany();
}

export async function createUnavailability(data: UnavailabilityCreateData, client?: RepoClient) {
  return resolveClient(client).unavailability.create({ data });
}

export async function updateUnavailability(
  id: string,
  data: Partial<UnavailabilityCreateData>,
  client?: RepoClient,
) {
  return resolveClient(client).unavailability.update({ where: { id }, data });
}

export async function deleteUnavailability(id: string, client?: RepoClient) {
  return resolveClient(client).unavailability.delete({ where: { id } });
}
