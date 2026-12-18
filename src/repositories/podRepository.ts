import { getPrisma } from './prisma';

export interface PodCreateData {
  name: string;
  leadEmployee?: string | null;
  isActive?: boolean;
}

export async function findPodByName(name: string) {
  return getPrisma().pod.findUnique({ where: { name } });
}

export async function findPodById(id: string) {
  return getPrisma().pod.findUnique({ where: { id } });
}

export async function findAllPods() {
  return getPrisma().pod.findMany({ where: { isActive: true } });
}

export async function createPod(data: PodCreateData) {
  return getPrisma().pod.create({ data });
}

export async function updatePod(id: string, data: Partial<PodCreateData>) {
  return getPrisma().pod.update({ where: { id }, data });
}

export async function deletePod(id: string) {
  return getPrisma().pod.delete({ where: { id } });
}
