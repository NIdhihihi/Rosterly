import { getPrisma } from './prisma';

export interface ProcessCreateData {
  brand: string;
  brandId: string;
  processType: string;
  processTypeId: string;
  calendarProfile: string;
  calendarProfileId: string;
  name: string;
  minStaffDefault: number;
  shiftStart?: string | null;
  shiftEnd?: string | null;
  isActive?: boolean;
}

export async function findProcessById(id: string) {
  return getPrisma().process.findUnique({ where: { id } });
}

export async function findProcessByBrandAndName(brandId: string, name: string) {
  return getPrisma().process.findUnique({ where: { brandId_name: { brandId, name } } });
}

export async function findAllProcesses() {
  return getPrisma().process.findMany({ where: { isActive: true } });
}

export async function createProcess(data: ProcessCreateData) {
  return getPrisma().process.create({ data });
}

export async function updateProcess(id: string, data: Partial<ProcessCreateData>) {
  return getPrisma().process.update({ where: { id }, data });
}

export async function deleteProcess(id: string) {
  return getPrisma().process.delete({ where: { id } });
}
