import { resolveClient, type RepoClient } from './transaction';

export interface HolidayCreateData {
  date: string;
  name: string;
}

export async function findHolidayByDate(date: string, client?: RepoClient) {
  return resolveClient(client).holiday.findUnique({ where: { date } });
}

export async function findAllHolidays(client?: RepoClient) {
  return resolveClient(client).holiday.findMany();
}

export async function createHoliday(data: HolidayCreateData, client?: RepoClient) {
  return resolveClient(client).holiday.create({ data });
}

export async function updateHoliday(
  date: string,
  data: Partial<HolidayCreateData>,
  client?: RepoClient,
) {
  return resolveClient(client).holiday.update({ where: { date }, data });
}

export async function deleteHoliday(date: string, client?: RepoClient) {
  return resolveClient(client).holiday.delete({ where: { date } });
}
