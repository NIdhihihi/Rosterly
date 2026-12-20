import { resolveClient, type RepoClient } from './transaction';

export interface CompOffCreateData {
  employee: string;
  employeeId: string;
  date: string;
  status: string;
  reason?: string | null;
}

export async function findCompOffById(id: string, client?: RepoClient) {
  return resolveClient(client).compOff.findUnique({ where: { id } });
}

export async function findCompOffsByEmployeeId(employeeId: string, client?: RepoClient) {
  return resolveClient(client).compOff.findMany({ where: { employeeId } });
}

export async function findAllCompOffs(client?: RepoClient) {
  return resolveClient(client).compOff.findMany();
}

export async function createCompOff(data: CompOffCreateData, client?: RepoClient) {
  return resolveClient(client).compOff.create({ data });
}

export async function updateCompOff(
  id: string,
  data: Partial<CompOffCreateData>,
  client?: RepoClient,
) {
  return resolveClient(client).compOff.update({ where: { id }, data });
}

export async function deleteCompOff(id: string, client?: RepoClient) {
  return resolveClient(client).compOff.delete({ where: { id } });
}
