import { resolveClient, type RepoClient } from './transaction';

export interface PodCreateData {
  name: string;
  leadEmployee?: string | null;
  isActive?: boolean;
}

export async function findPodByName(name: string, client?: RepoClient) {
  return resolveClient(client).pod.findUnique({ where: { name } });
}

export async function findPodById(id: string, client?: RepoClient) {
  return resolveClient(client).pod.findUnique({ where: { id } });
}

export async function findAllPods(client?: RepoClient) {
  return resolveClient(client).pod.findMany();
}

export async function createPod(data: PodCreateData, client?: RepoClient) {
  return resolveClient(client).pod.create({ data });
}

export async function updatePod(id: string, data: Partial<PodCreateData>, client?: RepoClient) {
  return resolveClient(client).pod.update({ where: { id }, data });
}

export async function deletePod(id: string, client?: RepoClient) {
  return resolveClient(client).pod.delete({ where: { id } });
}
