import { PrismaClient } from '@/generated/prisma/client';

const prisma = new PrismaClient();

export async function findBrandByName(name: string) {
  return prisma.brand.findUnique({ where: { name } });
}

export async function findBrandById(id: string) {
  return prisma.brand.findUnique({ where: { id } });
}

export async function findAllBrands() {
  return prisma.brand.findMany({ where: { isActive: true } });
}

export async function createBrand(data: { name: string; isActive: boolean; notes?: string }) {
  return prisma.brand.create({ data });
}

export async function updateBrand(
  id: string,
  data: { name: string; isActive: boolean; notes?: string },
) {
  return prisma.brand.update({ where: { id }, data });
}

export async function deleteBrand(id: string) {
  return prisma.brand.delete({ where: { id } });
}
