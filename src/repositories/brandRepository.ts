import { getPrisma } from './prisma';

export interface BrandCreateData {
  name: string;
  isActive?: boolean;
  notes?: string | null;
}

export async function findBrandByName(name: string) {
  return getPrisma().brand.findUnique({ where: { name } });
}

export async function findBrandById(id: string) {
  return getPrisma().brand.findUnique({ where: { id } });
}

export async function findAllBrands() {
  return getPrisma().brand.findMany({ where: { isActive: true } });
}

export async function createBrand(data: BrandCreateData) {
  return getPrisma().brand.create({ data });
}

export async function updateBrand(id: string, data: Partial<BrandCreateData>) {
  return getPrisma().brand.update({ where: { id }, data });
}

export async function deleteBrand(id: string) {
  return getPrisma().brand.delete({ where: { id } });
}
