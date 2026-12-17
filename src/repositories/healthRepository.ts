import { getPrisma } from './prisma';

/** Return true when the database answers a trivial query. */
export async function checkDatabase(): Promise<boolean> {
  try {
    await getPrisma().$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}
