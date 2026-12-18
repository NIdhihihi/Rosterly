import { getPrisma } from './prisma';

export interface UnavailabilityCreateData {
  employee: string;
  employeeId: string;
  date: string;
  reason?: string | null;
}

export async function findUnavailabilityById(id: string) {
  return getPrisma().unavailability.findUnique({ where: { id } });
}

export async function findUnavailabilitiesByEmployeeId(employeeId: string) {
  return getPrisma().unavailability.findMany({ where: { employeeId } });
}

export async function createUnavailability(data: UnavailabilityCreateData) {
  return getPrisma().unavailability.create({ data });
}

export async function updateUnavailability(id: string, data: Partial<UnavailabilityCreateData>) {
  return getPrisma().unavailability.update({ where: { id }, data });
}

export async function deleteUnavailability(id: string) {
  return getPrisma().unavailability.delete({ where: { id } });
}
