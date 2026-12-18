import { getPrisma } from './prisma';

export interface CalendarProfileCreateData {
  name: string;
  holidayBehaviour: string;
}

export interface CalendarProfileDayCreateData {
  calendarProfile: string;
  weekday: number;
  operates: boolean;
}

export async function findCalendarProfileById(id: string) {
  return getPrisma().calendarProfile.findUnique({ where: { id } });
}

export async function findCalendarProfileByName(name: string) {
  return getPrisma().calendarProfile.findUnique({ where: { name } });
}

export async function findAllCalendarProfiles() {
  return getPrisma().calendarProfile.findMany();
}

export async function findCalendarProfileDays(calendarProfileId: string) {
  return getPrisma().calendarProfileDay.findMany({
    where: { calendarProfile: calendarProfileId },
    orderBy: { weekday: 'asc' },
  });
}

export async function createCalendarProfile(data: CalendarProfileCreateData) {
  return getPrisma().calendarProfile.create({ data });
}

export async function updateCalendarProfile(id: string, data: Partial<CalendarProfileCreateData>) {
  return getPrisma().calendarProfile.update({ where: { id }, data });
}

export async function deleteCalendarProfile(id: string) {
  return getPrisma().calendarProfile.delete({ where: { id } });
}

export async function createCalendarProfileDay(data: CalendarProfileDayCreateData) {
  return getPrisma().calendarProfileDay.create({ data });
}

/** Replace all 7 day rows for a profile. Callers run this inside a transaction. */
export async function replaceCalendarProfileDays(
  calendarProfileId: string,
  days: Array<{ weekday: number; operates: boolean }>,
) {
  const prisma = getPrisma();
  await prisma.calendarProfileDay.deleteMany({ where: { calendarProfile: calendarProfileId } });
  await prisma.calendarProfileDay.createMany({
    data: days.map((day) => ({
      calendarProfile: calendarProfileId,
      weekday: day.weekday,
      operates: day.operates,
    })),
  });
}

export async function deleteCalendarProfileDays(calendarProfileId: string) {
  return getPrisma().calendarProfileDay.deleteMany({
    where: { calendarProfile: calendarProfileId },
  });
}
