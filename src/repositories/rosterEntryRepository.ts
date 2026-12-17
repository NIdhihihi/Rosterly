import { PrismaClient } from '@/generated/prisma/client';

const prisma = new PrismaClient();

export async function findRosterEntryById(id: string) {
  return prisma.rosterEntry.findUnique({ where: { id } });
}

export async function findRosterEntriesByRosterId(rosterId: string) {
  return prisma.rosterEntry.findMany({ where: { rosterId } });
}

export async function findRosterEntriesByEmployeeId(employeeId: string) {
  return prisma.rosterEntry.findMany({ where: { employeeId } });
}

export async function createRosterEntry(data: {
  rosterId: string;
  employeeId: string;
  date: string;
  status: string;
}) {
  return prisma.rosterEntry.create({ data });
}

export async function updateRosterEntry(
  id: string,
  data: { rosterId: string; employeeId: string; date: string; status: string },
) {
  return prisma.rosterEntry.update({ where: { id }, data });
}

export async function deleteRosterEntry(id: string) {
  return prisma.rosterEntry.delete({ where: { id } });
}
