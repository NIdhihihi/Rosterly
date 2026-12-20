import { resolveClient, type RepoClient } from './transaction';

export interface AssignmentCreateData {
  employee: string;
  employeeId: string;
  process: string;
  processId: string;
  allocationPercent: number;
  isBackupOnly?: boolean;
}

export async function findAssignmentById(id: string, client?: RepoClient) {
  return resolveClient(client).assignment.findUnique({ where: { id } });
}

export async function findAssignmentsByEmployeeId(employeeId: string, client?: RepoClient) {
  return resolveClient(client).assignment.findMany({ where: { employeeId } });
}

export async function findAssignmentsByProcessId(processId: string, client?: RepoClient) {
  return resolveClient(client).assignment.findMany({ where: { processId } });
}

export async function findAllAssignments(client?: RepoClient) {
  return resolveClient(client).assignment.findMany();
}

export async function createAssignment(data: AssignmentCreateData, client?: RepoClient) {
  return resolveClient(client).assignment.create({ data });
}

export async function updateAssignment(
  id: string,
  data: Partial<AssignmentCreateData>,
  client?: RepoClient,
) {
  return resolveClient(client).assignment.update({ where: { id }, data });
}

export async function deleteAssignment(id: string, client?: RepoClient) {
  return resolveClient(client).assignment.delete({ where: { id } });
}
