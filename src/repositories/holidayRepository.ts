import { PrismaClient } from '@/generated/prisma/client';

const prisma = new PrismaClient();

export async function findHolidayByDate(date: string) {
  return prisma.holiday.findUnique({ where: { date } });
}

export async function findHolidayById(id: string) {
  return prisma.holiday.findUnique({ where: { id } });
}

export async function findAllHolidays() {
  return prisma.holiday.findMany();
}

export async function createHoliday(data: { date: string; name: string }) {
  return prisma.holiday.create({ data });
}

export async function updateHoliday(id: string, data: { date: string; name: string }) {
  return prisma.holiday.update({ where: { id }, data });
}

export async function deleteHoliday(id: string) {
  return prisma.holiday.delete({ where: { id } });
}
