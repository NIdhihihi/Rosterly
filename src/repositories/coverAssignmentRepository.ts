import { resolveClient, type RepoClient } from './transaction';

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

export async function findCoverAssignmentById(id: string, client?: RepoClient) {
  return resolveClient(client).coverAssignment.findUnique({ where: { id } });
}

export async function findCoverAssignmentsByRosterId(rosterId: string, client?: RepoClient) {
  return resolveClient(client).coverAssignment.findMany({ where: { rosterId } });
}

export async function findCoverAssignmentsByProcessId(processId: string, client?: RepoClient) {
  return resolveClient(client).coverAssignment.findMany({ where: { processId } });
}

export async function createCoverAssignment(data: CoverAssignmentCreateData, client?: RepoClient) {
  return resolveClient(client).coverAssignment.create({ data });
}

export async function updateCoverAssignment(
  id: string,
  data: Partial<CoverAssignmentCreateData>,
  client?: RepoClient,
) {
  return resolveClient(client).coverAssignment.update({ where: { id }, data });
}

export async function deleteCoverAssignment(id: string, client?: RepoClient) {
  return resolveClient(client).coverAssignment.delete({ where: { id } });
}

export async function deleteCoverAssignmentsByRosterId(rosterId: string, client?: RepoClient) {
  return resolveClient(client).coverAssignment.deleteMany({ where: { rosterId } });
}

export async function createManyCoverAssignments(
  data: CoverAssignmentCreateData[],
  client?: RepoClient,
) {
  if (data.length === 0) return { count: 0 };
  return resolveClient(client).coverAssignment.createMany({ data });
}
