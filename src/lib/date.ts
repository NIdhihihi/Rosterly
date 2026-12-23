/**
 * Date helpers. Domain code never reads the clock; the UI gets "today" from
 * `todayIn(timezone)` only. All dates are `YYYY-MM-DD` strings built with
 * UTC-noon to avoid timezone shifts (RULES.md).
 */

const DAY_MS = 24 * 60 * 60 * 1000;

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** Format a UTC date as `YYYY-MM-DD`. */
export function formatUtcDate(date: Date): string {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** Parse a `YYYY-MM-DD` string into a UTC-noon Date. */
export function parseUtcDate(value: string): Date {
  const parts = value.split('-');
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  return new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
}

/** Add `days` days to a `YYYY-MM-DD` string and return `YYYY-MM-DD`. */
export function addDays(value: string, days: number): string {
  const date = parseUtcDate(value);
  date.setUTCDate(date.getUTCDate() + days);
  return formatUtcDate(date);
}

/** Return the `YYYY-MM` month for a `YYYY-MM-DD` date. */
export function monthOf(value: string): string {
  return value.slice(0, 7);
}

/** True when the value is a valid roster month inside 2020-01 ... 2035-12 (A-21). */
export function isValidMonth(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value) && value >= '2020-01' && value <= '2035-12';
}

/** First day of a `YYYY-MM` month as `YYYY-MM-DD`. */
export function firstDayOfMonth(month: string): string {
  return `${month}-01`;
}

/** Last day of a `YYYY-MM` month as `YYYY-MM-DD`. */
export function lastDayOfMonth(month: string): string {
  const parts = month.split('-');
  const year = Number(parts[0]);
  const monthNum = Number(parts[1]);
  const date = new Date(Date.UTC(year, monthNum, 0, 12, 0, 0));
  return formatUtcDate(date);
}

/** Number of days in a `YYYY-MM` month. */
export function daysInMonth(month: string): number {
  const parts = month.split('-');
  const year = Number(parts[0]);
  const monthNum = Number(parts[1]);
  return new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
}

/** Today's date as `YYYY-MM-DD` in the given IANA timezone. */
export function todayIn(timezone: string): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = parts.find((part) => part.type === 'year')?.value ?? '';
  const month = parts.find((part) => part.type === 'month')?.value ?? '';
  const day = parts.find((part) => part.type === 'day')?.value ?? '';
  return `${year}-${month}-${day}`;
}

/** Format a `YYYY-MM-DD` date as "10 Dec 2026". */
export function formatDateLabel(value: string): string {
  const date = parseUtcDate(value);
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

/** Weekday number 1 (Monday) .. 7 (Sunday) for a `YYYY-MM-DD` date. */
export function weekdayOf(value: string): number {
  const date = parseUtcDate(value);
  const jsDay = date.getUTCDay(); // 0 Sunday .. 6 Saturday
  return jsDay === 0 ? 7 : jsDay;
}

export { DAY_MS };
