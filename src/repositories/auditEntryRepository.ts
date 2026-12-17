import { PrismaClient } from '@/generated/prisma/client';

const prisma = new PrismaClient();

export async function findAuditEntryById(id: string) {
  return prisma.auditEntry.findUnique({ where: { id } });
}

export async function findAuditEntriesByEmployeeId(employeeId: string) {
  return prisma.auditEntry.findMany({ where: { employeeId } });
}

export async function createAuditEntry(data: {
  employeeId: string;
  action: string;
  details: string;
  timestamp: string;
}) {
  return prisma.auditEntry.create({ data });
}

export async function updateAuditEntry(
  id: string,
  data: { employeeId: string; action: string; details: string; timestamp: string },
) {
  return prisma.auditEntry.update({ where: { id }, data });
}

export async function deleteAuditEntry(id: string) {
  return prisma.auditEntry.delete({ where: { id } });
}
