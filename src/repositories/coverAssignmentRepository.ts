import { PrismaClient } from '@/generated/prisma/client';

const prisma = new PrismaClient();

export async function findCoverAssignmentById(id: string) {
  return prisma.coverAssignment.findUnique({ where: { id } });
}

export async function findCoverAssignmentsByRosterId(rosterId: string) {
  return prisma.coverAssignment.findMany({ where: { rosterId } });
}

export async function findCoverAssignmentsByProcessId(processId: string) {
  return prisma.coverAssignment.findMany({ where: { processId } });
}

export async function createCoverAssignment(data: {
  rosterId: string;
  processId: string;
  employeeId: string;
  date: string;
}) {
  return prisma.coverAssignment.create({ data });
}

export async function updateCoverAssignment(
  id: string,
  data: { rosterId: string; processId: string; employeeId: string; date: string },
) {
  return prisma.coverAssignment.update({ where: { id }, data });
}

export async function deleteCoverAssignment(id: string) {
  return prisma.coverAssignment.delete({ where: { id } });
}
