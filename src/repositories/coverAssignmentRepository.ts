import { getPrisma } from './prisma';

export interface CoverAssignmentCreateData {
  roster: string;
  rosterId: string;
  process: string;
  processId: string;
  employee: string;
  employeeId: string;
  date: string;
  allocationPercent: number;
  origin: string;
}

export async function findCoverAssignmentById(id: string) {
  return getPrisma().coverAssignment.findUnique({ where: { id } });
}

export async function findCoverAssignmentsByRosterId(rosterId: string) {
  return getPrisma().coverAssignment.findMany({ where: { rosterId } });
}

export async function findCoverAssignmentsByProcessId(processId: string) {
  return getPrisma().coverAssignment.findMany({ where: { processId } });
}

export async function createCoverAssignment(data: CoverAssignmentCreateData) {
  return getPrisma().coverAssignment.create({ data });
}

export async function updateCoverAssignment(id: string, data: Partial<CoverAssignmentCreateData>) {
  return getPrisma().coverAssignment.update({ where: { id }, data });
}

export async function deleteCoverAssignment(id: string) {
  return getPrisma().coverAssignment.delete({ where: { id } });
}
