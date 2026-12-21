// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  addDays,
  daysInMonth,
  firstDayOfMonth,
  formatUtcDate,
  lastDayOfMonth,
  monthOf,
  parseUtcDate,
  todayIn,
  weekdayOf,
} from '@/lib/date';

describe('TC-47 date helpers', () => {
  it('TC-47 formats a UTC date as YYYY-MM-DD', () => {
    expect(formatUtcDate(new Date(Date.UTC(2026, 11, 20, 12, 0, 0)))).toBe('2026-12-20');
  });

  it('TC-47 parses YYYY-MM-DD into a UTC-noon date', () => {
    const date = parseUtcDate('2026-12-20');
    expect(date.getUTCFullYear()).toBe(2026);
    expect(date.getUTCMonth()).toBe(11);
    expect(date.getUTCDate()).toBe(20);
    expect(date.getUTCHours()).toBe(12);
  });

  it('TC-47 adds days across a month boundary', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
  });

  it('TC-47 derives the month string', () => {
    expect(monthOf('2026-12-20')).toBe('2026-12');
  });

  it('TC-47 computes first and last day of a month', () => {
    expect(firstDayOfMonth('2026-12')).toBe('2026-12-01');
    expect(lastDayOfMonth('2026-12')).toBe('2026-12-31');
    expect(daysInMonth('2026-02')).toBe(28);
  });

  it('TC-47 returns a weekday 1..7 (Monday-first)', () => {
    // 2026-12-20 is a Sunday
    expect(weekdayOf('2026-12-20')).toBe(7);
    // 2026-12-21 is a Monday
    expect(weekdayOf('2026-12-21')).toBe(1);
  });

  it('TC-47 returns today in the given timezone', () => {
    const value = todayIn('Asia/Kolkata');
    expect(value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
