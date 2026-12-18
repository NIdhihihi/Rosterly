import { getPrisma } from './prisma';

export interface CompOffCreateData {
  employee: string;
  employeeId: string;
  date: string;
  status: string;
  reason?: string | null;
}

export async function findCompOffById(id: string) {
  return getPrisma().compOff.findUnique({ where: { id } });
}

export async function findCompOffsByEmployeeId(employeeId: string) {
  return getPrisma().compOff.findMany({ where: { employeeId } });
}

export async function createCompOff(data: CompOffCreateData) {
  return getPrisma().compOff.create({ data });
}

export async function updateCompOff(id: string, data: Partial<CompOffCreateData>) {
  return getPrisma().compOff.update({ where: { id }, data });
}

export async function deleteCompOff(id: string) {
  return getPrisma().compOff.delete({ where: { id } });
}
