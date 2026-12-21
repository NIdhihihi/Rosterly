import { describe, expect, it } from 'vitest';
import { assertTestDatabase } from '../setup/db';

describe('TC-30 test database guard', () => {
  it('TC-30 rejects a missing test URL, same URL or non-_test database name', () => {
    expect(() => assertTestDatabase(undefined, 'postgresql://u:p@h:5432/app')).toThrow();
    expect(() =>
      assertTestDatabase('postgresql://u:p@h:5432/app', 'postgresql://u:p@h:5432/app'),
    ).toThrow(/must not equal/);
    expect(() =>
      assertTestDatabase('postgresql://u:p@h:5432/app_dev', 'postgresql://u:p@h:5432/app'),
    ).toThrow(/_test/);
  });

  it('SEC-03 rejects a missing test URL, same URL or non-_test database name and accepts a valid one', () => {
    expect(() => assertTestDatabase(undefined, 'postgresql://u:p@h/app')).toThrow();
    expect(() =>
      assertTestDatabase('postgresql://u:p@h/app_test', 'postgresql://u:p@h/app_test'),
    ).toThrow();
    expect(() =>
      assertTestDatabase('postgresql://u:p@h/app_dev', 'postgresql://u:p@h/app'),
    ).toThrow();
    expect(() =>
      assertTestDatabase('postgresql://u:p@h/app_test', 'postgresql://u:p@h/app'),
    ).not.toThrow();
  });

  it('TC-30 accepts a distinct test database ending in _test', () => {
    expect(() =>
      assertTestDatabase('postgresql://u:p@h:5432/app_test', 'postgresql://u:p@h:5432/app'),
    ).not.toThrow();
  });
});
