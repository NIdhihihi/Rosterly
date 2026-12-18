import { getPrisma } from './prisma';

export interface AssignmentCreateData {
  employee: string;
  employeeId: string;
  process: string;
  processId: string;
  allocationPercent: number;
  isBackupOnly?: boolean;
}

export async function findAssignmentById(id: string) {
  return getPrisma().assignment.findUnique({ where: { id } });
}

export async function findAssignmentsByEmployeeId(employeeId: string) {
  return getPrisma().assignment.findMany({ where: { employeeId } });
}

export async function findAssignmentsByProcessId(processId: string) {
  return getPrisma().assignment.findMany({ where: { processId } });
}

export async function createAssignment(data: AssignmentCreateData) {
  return getPrisma().assignment.create({ data });
}

export async function updateAssignment(id: string, data: Partial<AssignmentCreateData>) {
  return getPrisma().assignment.update({ where: { id }, data });
}

export async function deleteAssignment(id: string) {
  return getPrisma().assignment.delete({ where: { id } });
}
