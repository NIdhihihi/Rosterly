import { getPrisma } from './prisma';

export interface RateLimitRow {
  windowStart: Date;
  count: number;
}

export async function incrementBucket(
  key: string,
  windowStart: Date,
  staleBefore: Date,
): Promise<number> {
  const prisma = getPrisma();
  const row = await prisma.rateLimitBucket.upsert({
    where: { key_windowStart: { key, windowStart } },
    create: { key, windowStart, count: 1 },
    update: { count: { increment: 1 } },
  });
  // Lazy cleanup keeps the table small without a background job.
  await prisma.rateLimitBucket.deleteMany({
    where: { key, windowStart: { lt: staleBefore } },
  });
  return row.count;
}

export async function latestBucket(key: string): Promise<RateLimitRow | null> {
  const row = await getPrisma().rateLimitBucket.findFirst({
    where: { key },
    orderBy: { windowStart: 'desc' },
  });
  if (!row) return null;
  return { windowStart: row.windowStart, count: row.count };
}

export async function setCooldown(key: string, at: Date): Promise<void> {
  const prisma = getPrisma();
  await prisma.rateLimitBucket.deleteMany({ where: { key } });
  await prisma.rateLimitBucket.create({
    data: { key, windowStart: at, count: 1 },
  });
}

export async function cleanupOldBuckets(key: string, staleBefore: Date): Promise<void> {
  await getPrisma().rateLimitBucket.deleteMany({
    where: { key, windowStart: { lt: staleBefore } },
  });
}
