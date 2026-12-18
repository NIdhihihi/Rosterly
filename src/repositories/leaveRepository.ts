import { getPrisma } from './prisma';

export interface LeaveCreateData {
  employee: string;
  employeeId: string;
  startDate: string;
  endDate: string;
  status: string;
  reason?: string | null;
}

export async function findLeaveById(id: string) {
  return getPrisma().leave.findUnique({ where: { id } });
}

export async function findLeaveByEmployeeId(employeeId: string) {
  return getPrisma().leave.findMany({ where: { employeeId } });
}

export async function createLeave(data: LeaveCreateData) {
  return getPrisma().leave.create({ data });
}

export async function updateLeave(id: string, data: Partial<LeaveCreateData>) {
  return getPrisma().leave.update({ where: { id }, data });
}

export async function deleteLeave(id: string) {
  return getPrisma().leave.delete({ where: { id } });
}
