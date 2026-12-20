export type ClassValue = string | false | null | undefined;

/** Joins class names and drops empty values. No dependency needed. */
export function cn(...values: ClassValue[]): string {
  return values.filter((value): value is string => Boolean(value)).join(' ');
}
