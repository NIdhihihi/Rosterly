import { PrismaClient } from '@/generated/prisma/client';

const prisma = new PrismaClient();

export async function findCompOffById(id: string) {
  return prisma.compOff.findUnique({ where: { id } });
}

export async function findCompOffsByEmployeeId(employeeId: string) {
  return prisma.compOff.findMany({ where: { employeeId } });
}

export async function createCompOff(data: {
  employeeId: string;
  date: string;
  status: string;
  reason: string;
}) {
  return prisma.compOff.create({ data });
}

export async function updateCompOff(
  id: string,
  data: { employeeId: string; date: string; status: string; reason: string },
) {
  return prisma.compOff.update({ where: { id }, data });
}

export async function deleteCompOff(id: string) {
  return prisma.compOff.delete({ where: { id } });
}
