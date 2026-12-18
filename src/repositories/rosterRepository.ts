import { getPrisma } from './prisma';

export interface RosterCreateData {
  month: string;
  status: string;
  revision: number;
  generatedAt?: string | null;
  publishedAt?: string | null;
}

export async function findRosterByMonth(month: string) {
  return getPrisma().roster.findUnique({ where: { month } });
}

export async function findAllRosters() {
  return getPrisma().roster.findMany();
}

export async function createRoster(data: RosterCreateData) {
  return getPrisma().roster.create({ data });
}

export async function updateRoster(id: string, data: Partial<RosterCreateData>) {
  return getPrisma().roster.update({ where: { id }, data });
}

export async function deleteRoster(id: string) {
  return getPrisma().roster.delete({ where: { id } });
}
