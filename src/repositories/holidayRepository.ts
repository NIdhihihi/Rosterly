import { getPrisma } from './prisma';

export interface HolidayCreateData {
  date: string;
  name: string;
}

export async function findHolidayByDate(date: string) {
  return getPrisma().holiday.findUnique({ where: { date } });
}

export async function findAllHolidays() {
  return getPrisma().holiday.findMany();
}

export async function createHoliday(data: HolidayCreateData) {
  return getPrisma().holiday.create({ data });
}

export async function updateHoliday(date: string, data: Partial<HolidayCreateData>) {
  return getPrisma().holiday.update({ where: { date }, data });
}

export async function deleteHoliday(date: string) {
  return getPrisma().holiday.delete({ where: { date } });
}
