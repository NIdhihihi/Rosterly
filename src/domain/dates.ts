import type { DateStr, MonthStr } from './types';

/** Pure calendar helpers. No zero-argument clock reads. */

export function parseDate(date: DateStr): { year: number; month: number; day: number } {
  const [y, m, d] = date.split('-').map(Number);
  return { year: y ?? 0, month: m ?? 0, day: d ?? 0 };
}

export function formatDate(year: number, month: number, day: number): DateStr {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isDateStr(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const { year, month, day } = parseDate(value);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export function isMonthStr(value: string): boolean {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return false;
  const { year } = parseDate(`${value}-01`);
  return year >= 2020 && year <= 2035;
}

export function monthOf(date: DateStr): MonthStr {
  return date.slice(0, 7);
}

export function datesInMonth(month: MonthStr): DateStr[] {
  const { year, month: m } = parseDate(`${month}-01`);
  const days = new Date(Date.UTC(year, m, 0)).getUTCDate();
  const result: DateStr[] = [];
  for (let day = 1; day <= days; day += 1) result.push(formatDate(year, m, day));
  return result;
}

/** ISO weekday: 1 = Monday ... 7 = Sunday. */
export function weekdayIso(date: DateStr): number {
  const { year, month, day } = parseDate(date);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return weekday === 0 ? 7 : weekday;
}

export function addDays(date: DateStr, days: number): DateStr {
  const { year, month, day } = parseDate(date);
  const value = new Date(Date.UTC(year, month - 1, day + days));
  return formatDate(value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate());
}

export function minDate(a: DateStr, b: DateStr): DateStr {
  return a <= b ? a : b;
}

export function maxDate(a: DateStr, b: DateStr): DateStr {
  return a >= b ? a : b;
}

export function compareDate(a: DateStr, b: DateStr): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** First date of the week containing date, using weekStartsOn (ISO 1..7). */
export function weekStart(date: DateStr, weekStartsOn: number): DateStr {
  const start = ((weekStartsOn - 1) % 7) + 1;
  const weekday = weekdayIso(date);
  const offset = (weekday - start + 7) % 7;
  return addDays(date, -offset);
}

export interface WeekSegment {
  start: DateStr;
  dates: DateStr[];
}

/** Split month dates into week segments. Only dates inside the month count. */
export function weekSegments(monthDates: DateStr[], weekStartsOn: number): WeekSegment[] {
  const map = new Map<DateStr, DateStr[]>();
  for (const date of monthDates) {
    const start = weekStart(date, weekStartsOn);
    const list = map.get(start);
    if (list) list.push(date);
    else map.set(start, [date]);
  }
  return [...map.entries()]
    .sort(([a], [b]) => compareDate(a, b))
    .map(([start, dates]) => ({ start, dates: dates.sort(compareDate) }));
}
