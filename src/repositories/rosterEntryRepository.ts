import { resolveClient, type RepoClient } from './transaction';

export interface RosterEntryCreateData {
  roster: string;
  rosterId: string;
  employee: string;
  employeeId: string;
  date: string;
  status: string;
  origin: string;
}

export async function findRosterEntryById(id: string, client?: RepoClient) {
  return resolveClient(client).rosterEntry.findUnique({ where: { id } });
}

export async function findRosterEntriesByRosterId(rosterId: string, client?: RepoClient) {
  return resolveClient(client).rosterEntry.findMany({ where: { rosterId } });
}

export async function findRosterEntriesByEmployeeId(employeeId: string, client?: RepoClient) {
  return resolveClient(client).rosterEntry.findMany({ where: { employeeId } });
}

export async function createRosterEntry(data: RosterEntryCreateData, client?: RepoClient) {
  return resolveClient(client).rosterEntry.create({ data });
}

export async function updateRosterEntry(
  id: string,
  data: Partial<RosterEntryCreateData>,
  client?: RepoClient,
) {
  return resolveClient(client).rosterEntry.update({ where: { id }, data });
}

export async function deleteRosterEntry(id: string, client?: RepoClient) {
  return resolveClient(client).rosterEntry.delete({ where: { id } });
}

export async function deleteRosterEntriesByRosterId(rosterId: string, client?: RepoClient) {
  return resolveClient(client).rosterEntry.deleteMany({ where: { rosterId } });
}

export async function createManyRosterEntries(data: RosterEntryCreateData[], client?: RepoClient) {
  if (data.length === 0) return { count: 0 };
  return resolveClient(client).rosterEntry.createMany({ data });
}
