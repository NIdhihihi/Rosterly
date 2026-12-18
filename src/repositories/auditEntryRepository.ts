import { getPrisma } from './prisma';

export interface AuditEntryCreateData {
  roster?: string | null;
  rosterId?: string | null;
  kind: string;
  summary: string;
  payload: string;
  actor: string;
}

export async function findAuditEntryById(id: string) {
  return getPrisma().auditEntry.findUnique({ where: { id } });
}

export async function findAuditEntriesByRosterId(rosterId: string) {
  return getPrisma().auditEntry.findMany({ where: { rosterId } });
}

export async function findAllAuditEntries() {
  return getPrisma().auditEntry.findMany();
}

export async function createAuditEntry(data: AuditEntryCreateData) {
  return getPrisma().auditEntry.create({ data });
}

export async function updateAuditEntry(id: string, data: Partial<AuditEntryCreateData>) {
  return getPrisma().auditEntry.update({ where: { id }, data });
}

export async function deleteAuditEntry(id: string) {
  return getPrisma().auditEntry.delete({ where: { id } });
}
