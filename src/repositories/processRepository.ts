import { resolveClient, type RepoClient } from './transaction';

export interface ProcessCreateData {
  brand: string;
  brandId: string;
  processType: string;
  processTypeId: string;
  calendarProfile: string;
  calendarProfileId: string;
  name: string;
  minStaffDefault: number;
  shiftStart?: string | null;
  shiftEnd?: string | null;
  isActive?: boolean;
}

export async function findProcessById(id: string, client?: RepoClient) {
  return resolveClient(client).process.findUnique({ where: { id } });
}

export async function findProcessByBrandAndName(
  brandId: string,
  name: string,
  client?: RepoClient,
) {
  return resolveClient(client).process.findUnique({ where: { brandId_name: { brandId, name } } });
}

export async function findAllProcesses(client?: RepoClient) {
  return resolveClient(client).process.findMany();
}

export async function createProcess(data: ProcessCreateData, client?: RepoClient) {
  return resolveClient(client).process.create({ data });
}

export async function updateProcess(
  id: string,
  data: Partial<ProcessCreateData>,
  client?: RepoClient,
) {
  return resolveClient(client).process.update({ where: { id }, data });
}

export async function deleteProcess(id: string, client?: RepoClient) {
  return resolveClient(client).process.delete({ where: { id } });
}
