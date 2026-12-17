import { checkDatabase } from '@/repositories/healthRepository';

export interface HealthStatus {
  ok: boolean;
  database: 'ok' | 'error';
}

/** Report component health without leaking details. */
export async function getHealthStatus(): Promise<HealthStatus> {
  const databaseOk = await checkDatabase();
  return { ok: databaseOk, database: databaseOk ? 'ok' : 'error' };
}
