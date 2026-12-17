import { PrismaClient } from '@/generated/prisma/client';

const prisma = new PrismaClient();

export async function findProcessById(id: string) {
  return prisma.process.findUnique({ where: { id } });
}

export async function findProcessByBrandAndName(brandId: string, name: string) {
  return prisma.process.findUnique({ where: { brandId, name } });
}

export async function findAllProcesses() {
  return prisma.process.findMany({ where: { isActive: true } });
}

export async function createProcess(data: {
  name: string;
  brandId: string;
  isActive: boolean;
  allocationPercent?: number;
}) {
  return prisma.process.create({ data });
}

export async function updateProcess(
  id: string,
  data: { name: string; brandId: string; isActive: boolean; allocationPercent?: number },
) {
  return prisma.process.update({ where: { id }, data });
}

export async function deleteProcess(id: string) {
  return prisma.process.delete({ where: { id } });
}
