import { resolveClient, type RepoClient } from './transaction';

export interface CalendarProfileCreateData {
  name: string;
  holidayBehaviour: string;
}

export interface CalendarProfileDayCreateData {
  calendarProfile: string;
  weekday: number;
  operates: boolean;
}

export async function findCalendarProfileById(id: string, client?: RepoClient) {
  return resolveClient(client).calendarProfile.findUnique({ where: { id } });
}

export async function findCalendarProfileByName(name: string, client?: RepoClient) {
  return resolveClient(client).calendarProfile.findUnique({ where: { name } });
}

export async function findAllCalendarProfiles(client?: RepoClient) {
  return resolveClient(client).calendarProfile.findMany();
}

export async function findCalendarProfileDays(calendarProfileId: string, client?: RepoClient) {
  return resolveClient(client).calendarProfileDay.findMany({
    where: { calendarProfile: calendarProfileId },
    orderBy: { weekday: 'asc' },
  });
}

export async function createCalendarProfile(data: CalendarProfileCreateData, client?: RepoClient) {
  return resolveClient(client).calendarProfile.create({ data });
}

export async function updateCalendarProfile(
  id: string,
  data: Partial<CalendarProfileCreateData>,
  client?: RepoClient,
) {
  return resolveClient(client).calendarProfile.update({ where: { id }, data });
}

export async function deleteCalendarProfile(id: string, client?: RepoClient) {
  return resolveClient(client).calendarProfile.delete({ where: { id } });
}

export async function createCalendarProfileDay(
  data: CalendarProfileDayCreateData,
  client?: RepoClient,
) {
  return resolveClient(client).calendarProfileDay.create({ data });
}

/** Replace all 7 day rows for a profile. Callers run this inside a transaction. */
export async function replaceCalendarProfileDays(
  calendarProfileId: string,
  days: Array<{ weekday: number; operates: boolean }>,
  client?: RepoClient,
) {
  const db = resolveClient(client);
  await db.calendarProfileDay.deleteMany({ where: { calendarProfile: calendarProfileId } });
  await db.calendarProfileDay.createMany({
    data: days.map((day) => ({
      calendarProfile: calendarProfileId,
      weekday: day.weekday,
      operates: day.operates,
    })),
  });
}

export async function deleteCalendarProfileDays(calendarProfileId: string, client?: RepoClient) {
  return resolveClient(client).calendarProfileDay.deleteMany({
    where: { calendarProfile: calendarProfileId },
  });
}
