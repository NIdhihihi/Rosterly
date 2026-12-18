import { getPrisma } from './prisma';

export interface RosterEntryCreateData {
  roster: string;
  rosterId: string;
  employee: string;
  employeeId: string;
  date: string;
  status: string;
  origin: string;
}

export async function findRosterEntryById(id: string) {
  return getPrisma().rosterEntry.findUnique({ where: { id } });
}

export async function findRosterEntriesByRosterId(rosterId: string) {
  return getPrisma().rosterEntry.findMany({ where: { rosterId } });
}

export async function findRosterEntriesByEmployeeId(employeeId: string) {
  return getPrisma().rosterEntry.findMany({ where: { employeeId } });
}

export async function createRosterEntry(data: RosterEntryCreateData) {
  return getPrisma().rosterEntry.create({ data });
}

export async function updateRosterEntry(id: string, data: Partial<RosterEntryCreateData>) {
  return getPrisma().rosterEntry.update({ where: { id }, data });
}

export async function deleteRosterEntry(id: string) {
  return getPrisma().rosterEntry.delete({ where: { id } });
}
