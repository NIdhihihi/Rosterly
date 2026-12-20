import { getPrisma } from './prisma';
import { resolveClient, type RepoClient } from './transaction';

export interface EmployeeCreateData {
  fullName: string;
  employeeCode: string;
  podId?: string | null;
  isActive?: boolean;
  weeklyOffPolicy: string;
  fixedWeeklyOffWeekdays: string;
  weeklyOffsPerWeek?: number | null;
  preferredWeeklyOffWeekdays: string;
}

export async function findEmployeeByCode(employeeCode: string, client?: RepoClient) {
  return resolveClient(client).employee.findUnique({ where: { employeeCode } });
}

export async function findEmployeeById(id: string, client?: RepoClient) {
  return resolveClient(client).employee.findUnique({ where: { id } });
}

export async function findActiveEmployees(client?: RepoClient) {
  return resolveClient(client).employee.findMany({ where: { isActive: true } });
}

export async function findAllEmployees(client?: RepoClient) {
  return resolveClient(client).employee.findMany();
}

export async function createEmployee(data: EmployeeCreateData, client?: RepoClient) {
  return resolveClient(client).employee.create({ data });
}

export async function updateEmployee(
  id: string,
  data: Partial<EmployeeCreateData>,
  client?: RepoClient,
) {
  return resolveClient(client).employee.update({ where: { id }, data });
}

export async function deleteEmployee(id: string, client?: RepoClient) {
  return resolveClient(client).employee.delete({ where: { id } });
}

// Local alias kept so this module never calls getPrisma() directly.
void getPrisma;
