import fs from 'node:fs';
import path from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import * as dataset from '../seed/seed-dataset';

function loadLocalEnv(): void {
  if (process.env.DATABASE_URL) return;
  // Minimal .env.local reader for operator scripts. Never commit real values.
  const file = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(file)) return;
  const text = fs.readFileSync(file, 'utf8');
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const index = trimmed.indexOf('=');
    if (index <= 0) continue;
    const key = trimmed.slice(0, index).trim();
    const value = trimmed
      .slice(index + 1)
      .trim()
      .replace(/^"(.*)"$/, '$1');
    if (!process.env[key]) process.env[key] = value;
  }
}

async function main(): Promise<void> {
  loadLocalEnv();
  const connectionString = process.env.DATABASE_URL ?? process.env.DIRECT_DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is required to seed');
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

  await prisma.$transaction(
    async (tx) => {
      await tx.coverAssignment.deleteMany();
      await tx.rosterEntry.deleteMany();
      await tx.auditEntry.deleteMany();
      await tx.roster.deleteMany();
      await tx.unavailability.deleteMany();
      await tx.compOff.deleteMany();
      await tx.leave.deleteMany();
      await tx.requirementOverride.deleteMany();
      await tx.assignment.deleteMany();
      await tx.process.deleteMany();
      await tx.holiday.deleteMany();
      await tx.calendarProfileDay.deleteMany();
      await tx.calendarProfile.deleteMany();
      await tx.brand.deleteMany();
      await tx.processType.deleteMany();
      await tx.pod.updateMany({ data: { leadEmployee: null } });
      await tx.employee.deleteMany();
      await tx.pod.deleteMany();
      await tx.setting.deleteMany();

      await tx.setting.createMany({
        data: Object.entries(dataset.settings).map(([key, value]) => ({
          key,
          value: JSON.stringify(value),
        })),
      });
      await tx.processType.createMany({
        data: dataset.processTypes.map((row) => ({
          id: row.id,
          name: row.name,
          isActive: row.isActive,
        })),
      });
      await tx.calendarProfile.createMany({
        data: dataset.calendarProfiles.map((row) => ({
          id: row.id,
          name: row.name,
          holidayBehaviour: row.holidayBehaviour,
        })),
      });
      await tx.calendarProfileDay.createMany({
        data: dataset.calendarProfiles.flatMap((profile) =>
          profile.days.map((day, index) => ({
            id: `${profile.id}-d${index + 1}`,
            calendarProfile: profile.id,
            weekday: day.weekday,
            operates: day.operates,
          })),
        ),
      });
      await tx.brand.createMany({
        data: dataset.brands.map((row) => ({
          id: row.id,
          name: row.name,
          isActive: row.isActive,
          notes: row.notes ?? null,
        })),
      });
      await tx.pod.createMany({
        data: dataset.pods.map((row) => ({
          id: row.id,
          name: row.name,
          leadEmployee: null,
          isActive: row.isActive,
        })),
      });
      await tx.employee.createMany({
        data: dataset.employees.map((row) => ({
          id: row.id,
          fullName: row.fullName,
          employeeCode: row.employeeCode,
          podId: row.podId,
          isActive: row.isActive,
          weeklyOffPolicy: row.weeklyOffPolicy,
          fixedWeeklyOffWeekdays: JSON.stringify(row.fixedWeeklyOffWeekdays),
          weeklyOffsPerWeek: row.weeklyOffsPerWeek,
          preferredWeeklyOffWeekdays: JSON.stringify(row.preferredWeeklyOffWeekdays),
        })),
      });
      for (const row of dataset.pods) {
        if (!row.leadEmployeeId) continue;
        await tx.pod.update({ where: { id: row.id }, data: { leadEmployee: row.leadEmployeeId } });
      }
      await tx.process.createMany({
        data: dataset.processes.map((row) => ({
          id: row.id,
          brand: row.brandId,
          brandId: row.brandId,
          processType: row.processTypeId,
          processTypeId: row.processTypeId,
          calendarProfile: row.calendarProfileId,
          calendarProfileId: row.calendarProfileId,
          name: row.name,
          minStaffDefault: row.minStaffDefault,
          shiftStart: row.shiftStart,
          shiftEnd: row.shiftEnd,
          isActive: row.isActive,
        })),
      });
      await tx.requirementOverride.createMany({
        data: dataset.requirementOverrides.map((row) => ({
          id: row.id,
          process: row.processId,
          processId: row.processId,
          scope: row.scope,
          date: row.date,
          weekday: row.weekday,
          operates: row.operates,
          minStaff: row.minStaff,
          reason: row.reason,
        })),
      });
      await tx.assignment.createMany({
        data: dataset.assignments.map((row) => ({
          id: row.id,
          employee: row.employeeId,
          employeeId: row.employeeId,
          process: row.processId,
          processId: row.processId,
          allocationPercent: row.allocationPercent,
          isBackupOnly: row.isBackupOnly,
        })),
      });
      await tx.holiday.createMany({
        data: dataset.holidays.map((row) => ({ date: row.date, name: row.name })),
      });
      await tx.leave.createMany({
        data: dataset.leaves.map((row) => ({
          id: row.id,
          employee: row.employeeId,
          employeeId: row.employeeId,
          startDate: row.startDate,
          endDate: row.endDate,
          status: row.status,
          reason: row.reason || null,
        })),
      });
      await tx.compOff.createMany({
        data: dataset.compOffs.map((row) => ({
          id: row.id,
          employee: row.employeeId,
          employeeId: row.employeeId,
          date: row.date,
          status: row.status,
          reason: row.reason || null,
        })),
      });
      await tx.unavailability.createMany({
        data: dataset.unavailabilities.map((row) => ({
          id: row.id,
          employee: row.employeeId,
          employeeId: row.employeeId,
          date: row.date,
          reason: row.reason || null,
        })),
      });
    },
    { timeout: 60000, maxWait: 10000 },
  );

  await prisma.$disconnect();
  console.log('Seed complete: seed-dataset');
}

main().catch((error: unknown) => {
  console.error('Seed failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
