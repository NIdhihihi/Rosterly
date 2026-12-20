import { AppError } from './errors';

export interface CursorValue {
  sortValue: string | number;
  id: string;
}

function toBase64Url(value: string): string {
  return Buffer.from(value, 'utf8').toString('base64url');
}

function fromBase64(raw: string): string | null {
  try {
    // Accept base64url and standard base64 inputs.
    const normalized = raw.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    return Buffer.from(padded, 'base64').toString('utf8');
  } catch {
    return null;
  }
}

export function encodeCursor(value: CursorValue): string {
  return toBase64Url(JSON.stringify(value));
}

export function decodeCursor(raw: string): CursorValue {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    throw new AppError('VALIDATION_ERROR', 'Invalid cursor.');
  }
  const json = fromBase64(raw.trim());
  if (json === null) {
    throw new AppError('VALIDATION_ERROR', 'Invalid cursor.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new AppError('VALIDATION_ERROR', 'Invalid cursor.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new AppError('VALIDATION_ERROR', 'Invalid cursor.');
  }
  const obj = parsed as { sortValue?: unknown; id?: unknown };
  if (typeof obj.id !== 'string') {
    throw new AppError('VALIDATION_ERROR', 'Invalid cursor.');
  }
  if (
    obj.sortValue !== undefined &&
    typeof obj.sortValue !== 'string' &&
    typeof obj.sortValue !== 'number'
  ) {
    throw new AppError('VALIDATION_ERROR', 'Invalid cursor.');
  }
  if (obj.sortValue === undefined) {
    throw new AppError('VALIDATION_ERROR', 'Invalid cursor.');
  }
  return { sortValue: obj.sortValue, id: obj.id };
}

export interface CursorParams {
  limit: number;
  cursor?: string;
  sort?: string;
}

/**
 * Parse and validate limit/cursor/sort query values.
 * limit default 50, max 100; cursor is opaque; malformed cursor → 400.
 */
export function parseCursorParams(params: {
  limit?: string | number | null;
  cursor?: string | null;
  sort?: string | null;
  sortAllowlist?: readonly string[];
}): CursorParams {
  let limit = 50;
  if (params.limit !== undefined && params.limit !== null && params.limit !== '') {
    const value = Number(params.limit);
    if (!Number.isInteger(value) || value < 1 || value > 100) {
      throw new AppError('VALIDATION_ERROR', 'limit out of range');
    }
    limit = value;
  }

  let cursor: string | undefined;
  if (params.cursor !== undefined && params.cursor !== null && params.cursor !== '') {
    decodeCursor(params.cursor);
    cursor = params.cursor;
  }

  let sort: string | undefined;
  if (params.sort !== undefined && params.sort !== null && params.sort !== '') {
    sort = params.sort;
    if (params.sortAllowlist && !params.sortAllowlist.includes(sort)) {
      throw new AppError('VALIDATION_ERROR', 'sort field not allowed');
    }
  }

  return { limit, cursor, sort };
}
