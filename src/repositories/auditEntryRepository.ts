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

// Append-only: no update or delete functions exist for audit entries.
export async function createAuditEntry(data: AuditEntryCreateData) {
  return getPrisma().auditEntry.create({ data });
}
