import { resolveClient, type RepoClient } from './transaction';

export interface ProcessTypeCreateData {
  name: string;
  isActive?: boolean;
}

export async function findProcessTypeByName(name: string, client?: RepoClient) {
  return resolveClient(client).processType.findUnique({ where: { name } });
}

export async function findProcessTypeById(id: string, client?: RepoClient) {
  return resolveClient(client).processType.findUnique({ where: { id } });
}

export async function findAllProcessTypes(client?: RepoClient) {
  return resolveClient(client).processType.findMany();
}

export async function createProcessType(data: ProcessTypeCreateData, client?: RepoClient) {
  return resolveClient(client).processType.create({ data });
}

export async function updateProcessType(
  id: string,
  data: Partial<ProcessTypeCreateData>,
  client?: RepoClient,
) {
  return resolveClient(client).processType.update({ where: { id }, data });
}

export async function deleteProcessType(id: string, client?: RepoClient) {
  return resolveClient(client).processType.delete({ where: { id } });
}
