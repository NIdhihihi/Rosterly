import { PrismaClient } from '@/generated/prisma/client';

const prisma = new PrismaClient();

export async function findAssignmentById(id: string) {
  return prisma.assignment.findUnique({ where: { id } });
}

export async function findAssignmentsByEmployeeId(employeeId: string) {
  return prisma.assignment.findMany({ where: { employeeId } });
}

export async function findAssignmentsByProcessId(processId: string) {
  return prisma.assignment.findMany({ where: { processId } });
}

export async function createAssignment(data: {
  employeeId: string;
  processId: string;
  allocationPercent: number;
  isBackupOnly: boolean;
}) {
  return prisma.assignment.create({ data });
}

export async function updateAssignment(
  id: string,
  data: { employeeId: string; processId: string; allocationPercent: number; isBackupOnly: boolean },
) {
  return prisma.assignment.update({ where: { id }, data });
}

export async function deleteAssignment(id: string) {
  return prisma.assignment.delete({ where: { id } });
}
