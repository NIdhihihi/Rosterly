import { resolveClient, type RepoClient } from './transaction';

export interface LeaveCreateData {
  employee: string;
  employeeId: string;
  startDate: string;
  endDate: string;
  status: string;
  reason?: string | null;
}

export async function findLeaveById(id: string, client?: RepoClient) {
  return resolveClient(client).leave.findUnique({ where: { id } });
}

export async function findLeaveByEmployeeId(employeeId: string, client?: RepoClient) {
  return resolveClient(client).leave.findMany({ where: { employeeId } });
}

export async function findAllLeaves(client?: RepoClient) {
  return resolveClient(client).leave.findMany();
}

export async function createLeave(data: LeaveCreateData, client?: RepoClient) {
  return resolveClient(client).leave.create({ data });
}

export async function updateLeave(id: string, data: Partial<LeaveCreateData>, client?: RepoClient) {
  return resolveClient(client).leave.update({ where: { id }, data });
}

export async function deleteLeave(id: string, client?: RepoClient) {
  return resolveClient(client).leave.delete({ where: { id } });
}
