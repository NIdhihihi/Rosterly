/**
 * Guard for test database access. Integration/e2e bootstraps call this before
 * any reset or migration. TASK-022 adds the connection helper on top of it.
 */
function databaseName(connectionString: string): string {
  try {
    return new URL(connectionString).pathname.replace(/^\//, '');
  } catch {
    return '';
  }
}

export function assertTestDatabase(
  testUrl: string | undefined,
  databaseUrl: string | undefined,
): void {
  if (!testUrl) {
    throw new Error('TEST_DATABASE_URL is required for tests');
  }
  if (databaseUrl && testUrl === databaseUrl) {
    throw new Error('TEST_DATABASE_URL must not equal DATABASE_URL');
  }
  if (!databaseName(testUrl).endsWith('_test')) {
    throw new Error('TEST_DATABASE_URL database name must end with _test');
  }
}
