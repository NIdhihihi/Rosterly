import { Prisma } from '@/generated/prisma/client';
import { getPrisma } from './prisma';

/** Fixed constant key for pg_advisory_xact_lock. Never derived from user input. */
export const APP_ADVISORY_LOCK_KEY = 421001;

/** Run work in one interactive transaction. */
export async function withTransaction<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return getPrisma().$transaction(fn, { timeout: 60000, maxWait: 10000 });
}

/**
 * Run work in one transaction that holds the app-wide advisory lock.
 * Used by generate, mutations and demo reset so they cannot interleave.
 */
export async function withAdvisoryLock<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return withTransaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(${APP_ADVISORY_LOCK_KEY})`;
    return fn(tx);
  });
}
