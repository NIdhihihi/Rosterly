import { getPrisma } from './prisma';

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

export async function findEmployeeByCode(employeeCode: string) {
  return getPrisma().employee.findUnique({ where: { employeeCode } });
}

export async function findEmployeeById(id: string) {
  return getPrisma().employee.findUnique({ where: { id } });
}

export async function findActiveEmployees() {
  return getPrisma().employee.findMany({ where: { isActive: true } });
}

export async function createEmployee(data: EmployeeCreateData) {
  return getPrisma().employee.create({ data });
}

export async function updateEmployee(id: string, data: Partial<EmployeeCreateData>) {
  return getPrisma().employee.update({ where: { id }, data });
}

export async function deleteEmployee(id: string) {
  return getPrisma().employee.delete({ where: { id } });
}
