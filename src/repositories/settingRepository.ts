import { resolveClient, type RepoClient } from './transaction';

export interface SettingCreateData {
  key: string;
  value: string;
}

export async function findSettingByKey(key: string, client?: RepoClient) {
  return resolveClient(client).setting.findUnique({ where: { key } });
}

export async function findAllSettings(client?: RepoClient) {
  return resolveClient(client).setting.findMany();
}

export async function createSetting(data: SettingCreateData, client?: RepoClient) {
  return resolveClient(client).setting.create({ data });
}

export async function updateSetting(
  key: string,
  data: Partial<SettingCreateData>,
  client?: RepoClient,
) {
  return resolveClient(client).setting.update({ where: { key }, data });
}

export async function deleteSetting(key: string, client?: RepoClient) {
  return resolveClient(client).setting.delete({ where: { key } });
}
