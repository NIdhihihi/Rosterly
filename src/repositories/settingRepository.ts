import { getPrisma } from './prisma';

export interface SettingCreateData {
  key: string;
  value: string;
}

export async function findSettingByKey(key: string) {
  return getPrisma().setting.findUnique({ where: { key } });
}

export async function findAllSettings() {
  return getPrisma().setting.findMany();
}

export async function createSetting(data: SettingCreateData) {
  return getPrisma().setting.create({ data });
}

export async function updateSetting(key: string, data: Partial<SettingCreateData>) {
  return getPrisma().setting.update({ where: { key }, data });
}

export async function deleteSetting(key: string) {
  return getPrisma().setting.delete({ where: { key } });
}
