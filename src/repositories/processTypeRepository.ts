import { PrismaClient } from '@/generated/prisma/client';

const prisma = new PrismaClient();

export async function findProcessTypeByName(name: string) {
  return prisma.processType.findUnique({ where: { name } });
}

export async function findProcessTypeById(id: string) {
  return prisma.processType.findUnique({ where: { id } });
}

export async function findAllProcessTypes() {
  return prisma.processType.findMany({ where: { isActive: true } });
}

export async function createProcessType(data: { name: string; isActive: boolean }) {
  return prisma.processType.create({ data });
}

export async function updateProcessType(id: string, data: { name: string; isActive: boolean }) {
  return prisma.processType.update({ where: { id }, data });
}

export async function deleteProcessType(id: string) {
  return prisma.processType.delete({ where: { id } });
}
