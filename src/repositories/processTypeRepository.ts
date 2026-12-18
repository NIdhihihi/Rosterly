import { getPrisma } from './prisma';

export interface ProcessTypeCreateData {
  name: string;
  isActive?: boolean;
}

export async function findProcessTypeByName(name: string) {
  return getPrisma().processType.findUnique({ where: { name } });
}

export async function findProcessTypeById(id: string) {
  return getPrisma().processType.findUnique({ where: { id } });
}

export async function findAllProcessTypes() {
  return getPrisma().processType.findMany({ where: { isActive: true } });
}

export async function createProcessType(data: ProcessTypeCreateData) {
  return getPrisma().processType.create({ data });
}

export async function updateProcessType(id: string, data: Partial<ProcessTypeCreateData>) {
  return getPrisma().processType.update({ where: { id }, data });
}

export async function deleteProcessType(id: string) {
  return getPrisma().processType.delete({ where: { id } });
}
