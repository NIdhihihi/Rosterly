import { PrismaClient } from '@/generated/prisma/client';

const prisma = new PrismaClient();

export async function findSettingByKey(key: string) {
  return prisma.setting.findUnique({ where: { key } });
}

export async function findAllSettings() {
  return prisma.setting.findMany();
}

export async function createSetting(data: { key: string; value: string }) {
  return prisma.setting.create({ data });
}

export async function updateSetting(id: string, data: { key: string; value: string }) {
  return prisma.setting.update({ where: { id }, data });
}

export async function deleteSetting(id: string) {
  return prisma.setting.delete({ where: { id } });
}
