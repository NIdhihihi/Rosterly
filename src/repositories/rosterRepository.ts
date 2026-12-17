import { PrismaClient } from '@/generated/prisma/client';

const prisma = new PrismaClient();

export async function findRosterByMonth(month: number) {
  return prisma.roster.findUnique({ where: { month } });
}

export async function findAllRosters() {
  return prisma.roster.findMany();
}

export async function createRoster(data: { month: number; year: number; status: string }) {
  return prisma.roster.create({ data });
}

export async function updateRoster(
  id: string,
  data: { month: number; year: number; status: string },
) {
  return prisma.roster.update({ where: { id }, data });
}

export async function deleteRoster(id: string) {
  return prisma.roster.delete({ where: { id } });
}
