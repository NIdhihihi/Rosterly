import { loadE2eEnv } from './env';
import { getPrisma } from '@/repositories/prisma';
import { resetDemoData } from '@/services/demoResetService';
import { generateRoster } from '@/services/rosterService';

async function main(): Promise<void> {
  loadE2eEnv();
  const command = process.argv[2];
  const prisma = getPrisma();

  if (command === 'seed' || command === 'seed-generate') {
    await prisma.rateLimitBucket.deleteMany();
    await resetDemoData('seed-dataset', 'seed-dataset');
    if (command === 'seed-generate') {
      await generateRoster({ month: '2026-12', mode: 'FULL' });
    }
  } else if (command === 'add-audit') {
    const rosterId = process.argv[3];
    const count = Number(process.argv[4]);
    const prefix = process.argv[5] ?? 'e2e';
    if (!rosterId || !Number.isInteger(count) || count < 1) {
      throw new Error('add-audit needs a roster id and a positive count');
    }
    const base = Date.now();
    await prisma.auditEntry.createMany({
      data: Array.from({ length: count }, (_, index) => ({
        id: `e2e-${prefix}-${String(index).padStart(3, '0')}`,
        rosterId,
        kind: 'E2E_TEST',
        summary: `${prefix} history entry ${index + 1}`,
        payload: '{}',
        actor: 'demo',
        createdAt: new Date(base - index * 1000),
      })),
    });
  } else {
    throw new Error(`Unknown e2e database command: ${command ?? '(none)'}`);
  }

  await prisma.$disconnect();
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'E2E database helper failed');
  process.exit(1);
});
