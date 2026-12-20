import { resolveClient, type RepoClient } from './transaction';

export interface AuditEntryCreateData {
  roster?: string | null;
  rosterId?: string | null;
  kind: string;
  summary: string;
  payload: string;
  actor: string;
}

export async function findAuditEntryById(id: string, client?: RepoClient) {
  return resolveClient(client).auditEntry.findUnique({ where: { id } });
}

export async function findAuditEntriesByRosterId(rosterId: string, client?: RepoClient) {
  return resolveClient(client).auditEntry.findMany({ where: { rosterId } });
}

export async function findAllAuditEntries(client?: RepoClient) {
  return resolveClient(client).auditEntry.findMany();
}

// Append-only: no update or delete functions exist for audit entries.
export async function createAuditEntry(data: AuditEntryCreateData, client?: RepoClient) {
  return resolveClient(client).auditEntry.create({ data });
}
