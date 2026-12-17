import { PrismaClient } from '@/generated/prisma/client';

const prisma = new PrismaClient();

export async function findPodByName(name: string) {
  return prisma.pod.findUnique({ where: { name } });
}

export async function findPodById(id: string) {
  return prisma.pod.findUnique({ where: { id } });
}

export async function findAllPods() {
  return prisma.pod.findMany({ where: { isActive: true } });
}

export async function createPod(data: { name: string; leadEmployee: string; isActive: boolean }) {
  return prisma.pod.create({ data });
}

export async function updatePod(
  id: string,
  data: { name: string; leadEmployee: string; isActive: boolean },
) {
  return prisma.pod.update({ where: { id }, data });
}

export async function deletePod(id: string) {
  return prisma.pod.delete({ where: { id } });
}
