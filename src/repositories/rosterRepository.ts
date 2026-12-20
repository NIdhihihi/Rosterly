import { resolveClient, type RepoClient } from './transaction';

export interface RosterCreateData {
  month: string;
  status: string;
  revision: number;
  generatedAt?: string | null;
  publishedAt?: string | null;
}

export async function findRosterByMonth(month: string, client?: RepoClient) {
  return resolveClient(client).roster.findUnique({ where: { month } });
}

export async function findRosterById(id: string, client?: RepoClient) {
  return resolveClient(client).roster.findUnique({ where: { id } });
}

export async function findAllRosters(client?: RepoClient) {
  return resolveClient(client).roster.findMany();
}

export async function createRoster(data: RosterCreateData, client?: RepoClient) {
  return resolveClient(client).roster.create({ data });
}

export async function updateRoster(
  id: string,
  data: Partial<RosterCreateData>,
  client?: RepoClient,
) {
  return resolveClient(client).roster.update({ where: { id }, data });
}

export async function deleteRoster(id: string, client?: RepoClient) {
  return resolveClient(client).roster.delete({ where: { id } });
}
