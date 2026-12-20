import { createHash, timingSafeEqual } from 'node:crypto';
import { getEnv } from './env';

export const APP_NAME = 'Rosterly';

/** Public base URL from the only NEXT_PUBLIC variable. */
export function appUrl(): string {
  return getEnv().NEXT_PUBLIC_APP_URL;
}

function hashToken(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

/**
 * Compare an incoming bearer token with the configured one.
 * Hashes first so the compare is constant time for equal-length inputs.
 */
export function isResetTokenValid(provided: string | null): boolean {
  const expected = getEnv().DEMO_RESET_TOKEN;
  if (!expected) return false;
  if (!provided) return false;
  return timingSafeEqual(hashToken(provided), hashToken(expected));
}
