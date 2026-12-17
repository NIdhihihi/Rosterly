import { PrismaClient } from '@/generated/prisma/client';

const prisma = new PrismaClient();

export async function findRequirementOverrideById(id: string) {
  return prisma.requirementOverride.findUnique({ where: { id } });
}

export async function findRequirementOverridesByProcessId(processId: string) {
  return prisma.requirementOverride.findMany({ where: { processId } });
}

export async function createRequirementOverride(data: {
  process: string;
  scope: string;
  weekday?: number;
  date?: string;
  operates?: boolean;
  minStaff?: number;
  reason: string;
}) {
  return prisma.requirementOverride.create({ data });
}

export async function updateRequirementOverride(
  id: string,
  data: {
    process: string;
    scope: string;
    weekday?: number;
    date?: string;
    operates?: boolean;
    minStaff?: number;
    reason: string;
  },
) {
  return prisma.requirementOverride.update({ where: { id }, data });
}

export async function deleteRequirementOverride(id: string) {
  return prisma.requirementOverride.delete({ where: { id } });
}
