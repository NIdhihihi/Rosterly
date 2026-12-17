import { PrismaClient } from '@/generated/prisma/client';

const prisma = new PrismaClient();

export async function findLeaveById(id: string) {
  return prisma.leave.findUnique({ where: { id } });
}

export async function findLeaveByEmployeeId(employeeId: string) {
  return prisma.leave.findMany({ where: { employeeId } });
}

export async function createLeave(data: {
  employeeId: string;
  from: string;
  to: string;
  reason: string;
}) {
  return prisma.leave.create({ data });
}

export async function updateLeave(
  id: string,
  data: { employeeId: string; from: string; to: string; reason: string },
) {
  return prisma.leave.update({ where: { id }, data });
}

export async function deleteLeave(id: string) {
  return prisma.leave.delete({ where: { id } });
}
