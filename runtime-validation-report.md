# Runtime Validation Report

**Generated**: 2026-12-20
**Target**: Rosterly

## Summary

| Step              | Status | Exit Code | Details                                                                |
| ----------------- | ------ | --------: | ---------------------------------------------------------------------- |
| Startup           | PASS   |       n/a | Next.js local server ready on port 3000; health endpoints returned 200 |
| API smoke         | PASS   |         0 | 4 Playwright API/browser suites passed                                 |
| Unit tests        | PASS   |         0 | 122 tests passed                                                       |
| Integration tests | PASS   |         0 | 12 passed; 33 database suites skipped by the existing guarded setup    |
| E2E               | PASS   |         0 | 4 Playwright tests passed                                              |
| Production build  | PASS   |         0 | Next.js build completed                                                |

**Overall**: PASS

## Environment

- Docker: unavailable; this project does not require Docker for live database-backed validation.
- Node.js: available, version 24.11.1.
- Playwright: available; Chromium and Chrome Headless Shell installed successfully.
- Infra tier: fallback embedded/shared hosted PostgreSQL via the local `DATABASE_URL`; no Docker.
- Browser tier: primary Playwright.

## Issues Found

| Severity | Description                                                        | Result                                                                        |
| -------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| HIGH     | The 375 px roster page had document width 546 px.                  | Fixed by wrapping the roster toolbar on mobile. Verified at 375 px after fix. |
| MEDIUM   | Failed migration used `DROP INDEX` instead of an idempotent drop.  | Changed to `DROP INDEX IF EXISTS`; migrations are up to date.                 |
| LOW      | Full lint initially scanned generated modernization runtime files. | Added `.github/modernize/.runtime/**` to ESLint ignores.                      |

## Endpoint Evidence

- Health: `/api/health` and `/api/health/live` returned 200.
- Canonical config/read endpoints returned 200, including `/api/v1/comp-offs`.
- Unknown API resources returned 404.
- Generated roster routes returned 200/201.
- Validate route accepts POST and returns 200.
- Pod create/read/update/delete returned 201/200/204/404 and passed cleanup.
