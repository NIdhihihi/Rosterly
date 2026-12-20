import { resolveClient, type RepoClient } from './transaction';

export interface BrandCreateData {
  name: string;
  isActive?: boolean;
  notes?: string | null;
}

export async function findBrandByName(name: string, client?: RepoClient) {
  return resolveClient(client).brand.findUnique({ where: { name } });
}

export async function findBrandById(id: string, client?: RepoClient) {
  return resolveClient(client).brand.findUnique({ where: { id } });
}

export async function findAllBrands(client?: RepoClient) {
  return resolveClient(client).brand.findMany();
}

export async function createBrand(data: BrandCreateData, client?: RepoClient) {
  return resolveClient(client).brand.create({ data });
}

export async function updateBrand(id: string, data: Partial<BrandCreateData>, client?: RepoClient) {
  return resolveClient(client).brand.update({ where: { id }, data });
}

export async function deleteBrand(id: string, client?: RepoClient) {
  return resolveClient(client).brand.delete({ where: { id } });
}
