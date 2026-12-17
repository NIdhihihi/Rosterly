import { PrismaClient } from '@/generated/prisma/client';

const prisma = new PrismaClient();

export async function findUnavailabilityById(id: string) {
  return prisma.unavailability.findUnique({ where: { id } });
}

export async function findUnavailabilitiesByEmployeeId(employeeId: string) {
  return prisma.unavailability.findMany({ where: { employeeId } });
}

export async function createUnavailability(data: {
  employeeId: string;
  date: string;
  reason: string;
}) {
  return prisma.unavailability.create({ data });
}

export async function updateUnavailability(
  id: string,
  data: { employeeId: string; date: string; reason: string },
) {
  return prisma.unavailability.update({ where: { id }, data });
}

export async function deleteUnavailability(id: string) {
  return prisma.unavailability.delete({ where: { id } });
}
