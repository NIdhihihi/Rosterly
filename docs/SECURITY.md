# SECURITY.md

> Owns: threat model, accepted risks, security controls and the pre-submission security checklist.
> Scope: the deployed demo (public URL, no login, fictional seed data), the repository and the deployment pipeline.
> Status: design finalised. Phase 1 controls are implemented (headers, env guard, logger, rate limiter, health endpoints). API-level controls follow in Phase 4. Section 9 is the checklist for TASK-074.

---

## 1. Context and trust boundaries

| Item | Value |
|---|---|
| Exposure | Public URL on Vercel. No login (ADR-005). |
| Data | Fictional seed data only: names, brands, leaves. No real personal data. |
| Actors | Operations manager, pod lead, employee, assessor — all have the same access in v1. |
| Assets | Database, configuration, roster state, demo reset control, deployment secrets (`DATABASE_URL`, `DIRECT_DATABASE_URL`, `DEMO_RESET_TOKEN`, `TEST_DATABASE_URL`). |
| Entry points | Browser UI, `/api/v1/*`, `/api/health*`, `/api/admin/demo-reset`, GitHub repo, Vercel preview deployments. |

The browser is **untrusted**: anyone can call the API directly. The server validates every input. The database and Vercel environment variables are trusted. Anything committed to GitHub is public.

**Design constraint:** every visitor has manager powers. This is acceptable only because the workspace contains fictional demo data and can be reset. README and the UI banner must say so.

---

## 2. Accepted risk: open demo workspace (ADR-005)

**Risk:** any visitor can edit or delete configuration, approve leave, generate, publish and break the demo for the next visitor.

**Why accepted:** the assessment requires a public URL with no setup and no login. Adding accounts would take time from the scheduling core and add password/session risk of its own. The data is fictional.

**Mitigations that must exist:**
1. README, the approach note and a permanent UI banner state: "Open demo workspace. Data is fictional and anyone with the link can change it."
2. No real personal data anywhere. No analytics, no error-tracking SaaS, no session recording.
3. Records are retired with `is_active = false`; hard delete is allowed only when nothing references the record. A visitor can still deactivate or rename things, but the seed reset restores a clean state.
4. The demo reset is an **operator command**, not a UI button: `POST /api/admin/demo-reset` with `Authorization: Bearer <DEMO_RESET_TOKEN>`. An assessor never needs it; the owner runs it (or a `npm run demo:reset` script) before a demo. The token never reaches the browser.
5. Rate limits on expensive and reset endpoints (section 5).
6. No login placeholder, no admin secret, no hidden "edit mode" flag in the client bundle.

Residual risk: accepted and recorded in `DECISIONS.md`.

---

## 3. Threat table

| # | Threat | Control | Verified by |
|---|---|---|---|
| T1 | Visitor tampers with demo data | Fictional data; reset command; banner explains; deactivate instead of delete | SEC-02, manual |
| T2 | Attacker brute-forces reset token or wipes data | Token ≥ 32 chars from env; bearer header only; constant-time compare on hashes; fail startup if missing; 5 attempts / 15 min / IP; 60 s global cooldown; single transaction; audit entry; token never in client | TC-34, SEC-02, SEC-04 |
| T3 | Script spams generate/validate to burn CPU or DB | DB-backed fixed-window limits on heavy, mutate, read buckets; body size limit; batch limit; generation bound `maxRepairIterations` | SEC-04, TC-49 |
| T4 | Tests wipe the production database | `TEST_DATABASE_URL` must differ from `DATABASE_URL` and end in `_test`; guard in env schema and test bootstrap; no `migrate reset` outside test | TC-30, SEC-03 |
| T5 | XSS through names, reasons or explanations | React escaping; no `dangerouslySetInnerHTML`; conflict text built as plain text; CSP | SEC-07, SEC-01 |
| T6 | SQL injection | Prisma parameterized queries only; no raw SQL with interpolation; sort fields allowlisted | code review |
| T7 | CSV formula injection or CSV header injection | Prefix `= + - @`, tab, CR with `'`; RFC 4180 quoting; filename from validated month only; `text/csv`, `nosniff`, `no-store` | SEC-06, E2E-07 |
| T8 | Client-side trust of UI validation | Zod parsing in every route handler; explicit field mapping (no mass assignment); database CHECK constraints | TC-22, TC-45, TC-49 |
| T9 | Leaks through error messages, logs or health endpoints | Standard error shape; generic 500 + request id; no bodies or secrets in logs; health returns component status only; no `x-powered-by` | TC-29, SEC-05, SEC-09 |
| T10 | Secrets in git history, preview URLs or the demo video | `.gitignore`; secret scan over full history; `.env.example` has no values; env vars only in Vercel; blur before recording; rotate if exposed | SEC-08, checklist |
| T11 | Lost update / race between two edits or with reset | `expectedRevision` on roster mutations inside a transaction; reset takes the same advisory lock as generate | TC-40, TC-34 |
| T12 | Missing browser protections | Security headers and CSP (section 6); no wildcard CORS; JSON content type required for mutations | SEC-01, TC-49 |
| T13 | Vulnerable dependency or supply-chain attack | Lockfile + `npm ci`; `npm audit --omit=dev --audit-level=high` in CI; Dependabot; small dependency list; pinned actions; minimal workflow permissions | checklist, CI |
| T14 | Audit trail altered or removed | No update/delete in repository or API; append-only | TC-46 |
| T15 | PII exposure via logs/audit | Logs hold ids/paths only; audit holds what the UI already shows (manager access in v1) | SEC-05 |

---

## 4. Demo reset specification

- Endpoint: `POST /api/admin/demo-reset`. Header `Authorization: Bearer <token>`. Body optional `{ "dataset": "seed-dataset" }` (default `SEED_DATASET`).
- Disabled when `DEMO_RESET_ENABLED` is not `true` → 403 `FORBIDDEN`.
- Startup fails if `DEMO_RESET_ENABLED=true` and `DEMO_RESET_TOKEN` is missing or shorter than 32 characters. Generate with `openssl rand -hex 24` (48 characters).
- Token check: `sha256(provided)` and `sha256(expected)` compared with `crypto.timingSafeEqual`. Never `===` on raw strings.
- Token only in the header. Never in query, path, body, HTML or logs.
- Wrong or missing token → 403 with a generic message. No detail about whether the token was near-correct.
- Rate limit: 5 attempts per 15 minutes per IP hash; when exceeded → 429 with `Retry-After`. A global cooldown of 60 s after a successful reset → 429 inside the cooldown.
- Reset runs in one transaction: delete all rows in dependency order for rosters (audit, covers, entries, rosters) and config/availability, then insert the seed dataset, then write one `audit_entry`? Audit rows belong to a roster; write a system audit row with `roster_id = null` (allow null) kind `DEMO_RESET` with counts, or log the event with request id and skip the audit row. Keep it simple: make `audit_entry.roster_id` nullable and allow one `DEMO_RESET` row with `roster_id = null`, shown nowhere in the UI. Any failure rolls back.
- Take a Postgres advisory lock (`pg_advisory_xact_lock` constant key, e.g. 421001) at the start of reset and of `generate`/mutations so reset cannot interleave with a generation. Since repositories are the only layer using Prisma, the lock call lives in a repository method with a fixed constant key (no user input).
- An operator helper script `scripts/demo-reset.ts` (`npm run demo:reset`) calls the endpoint or service with the token from `.env.local`; this is the documented way to restore data before a demo. A UI button is **not** provided.
- In the demo video, never show the token or `.env.local`.

---

## 5. Rate limits and input limits

Architecture section 7.6 defines the buckets: heavy 20/min, mutate 120/min, read 300/min, reset 5/15 min + 60 s cooldown. Keys are `sha256(ip + ":" + bucket)`; the raw IP is not stored. `x-forwarded-for` first value from Vercel; hash of `"unknown"` if absent. `APP_ENV=test` disables the limiter unless a test option enables it.

Limits: JSON body 100 KB (413 `PAYLOAD_TOO_LARGE`); entry batch 1–500; page size 50 default, 100 max; month range 2020-01…2035-12; allocation 1–100; min staff 0–100; quota 0–7; `maxRepairIterations` 0–1000; `suggestionsPerConflict` 0–20; same-day shifts only; string lengths (name ≤ 120, code ≤ 30, reason ≤ 500, notes ≤ 2000).

If the rate-limit store fails, log an error and allow the request (fail-open). The app must stay usable for the assessor.

---

## 6. HTTP security headers

Set in `next.config.ts` `headers()` for `/:path*`:

| Header | Value |
|---|---|
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains; preload` |
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` |
| `Content-Security-Policy` | `default-src 'self'; script-src 'self' ...; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'` |

CSP notes:
- Next.js App Router may need a nonce for inline scripts. If a strict `script-src 'self'` breaks hydration, add a middleware nonce (`x-nonce` request header, `script-src 'self' 'nonce-<value>' 'strict-dynamic'`). If time is short, ship the CSP in report-only mode first and enforce before submission; record the status in the README.
- Never add `'unsafe-eval'` in production.
- `X-Powered-By` disabled via `poweredByHeader: false`.
- API responses: `Cache-Control: no-store`.
- CORS: no headers are set; same-origin only. Never add `Access-Control-Allow-Origin: *`.

---

## 7. Logging, errors and privacy

- JSON logs: `time`, `level`, `msg`, `requestId`, `method`, `path`, `status`, `durationMs`, `code`, entity ids. Never request bodies, response bodies, query values, tokens or connection strings.
- Request id: accept `x-request-id` only if it matches `^[A-Za-z0-9-]{8,64}$`; otherwise generate a UUID. Echo it in the response.
- `redact()` removes keys matching `password|token|secret|authorization|cookie|database_url` and caps strings at 200 characters.
- Unexpected errors: log message and stack with request id; respond 500 `INTERNAL` with a generic message and the request id.
- `LOG_LEVEL=debug` rejected when `APP_ENV=production`.
- Health: `/api/health/live` → `{ status: "ok" }` only, no database call. `/api/health` → `{ status, components: { database: "ok" | "error" } }` only; 503 when the database is down.
- Privacy: fictional data only; no analytics or error-tracking service; audit entries expose only what the UI already shows.

---

## 8. Repository, CI and deployment

- `.gitignore`: `.env`, `.env.*` (except `.env.example`), `node_modules`, `.next`, `coverage`, `playwright-report`, `test-results`.
- `.env.example`: keys and comments only.
- Secret scan with gitleaks (pinned version) in pre-commit and CI over full history. If a secret was ever committed: rotate it first; clean history only if needed and tell the owner.
- GitHub Actions: `permissions: contents: read`; pin actions to a version tag or SHA; never `pull_request_target`; no production secrets in workflows.
- CI: `npm ci` → lint → typecheck → unit → integration (service Postgres, `app_test`) → build → `npm audit --omit=dev --audit-level=high` → secret scan. Dependabot for updates.
- Preview and production use separate databases and credentials. Preview data is seed data only. Preview URLs are public unless deployment protection is enabled on the hosting plan; do not put anything sensitive in preview.
- Migrations: `prisma migrate deploy` only; backward-compatible changes; never `db push` in preview/production; never `migrate reset` outside the guarded test database.
- Production backups on; restore tested once (TASK-084); billing alerts on.
- Only `NEXT_PUBLIC_APP_URL` may use the `NEXT_PUBLIC_` prefix.

---

## 9. Security checklist for TASK-074

Run in a fresh session against the built app and the repository. Tick with evidence (file, header, test name or command output).

**Secrets and repository**
- [ ] `.env` files ignored; `.env.example` holds no real values.
- [ ] Secret scan over full git history is clean.
- [ ] No tokens, passwords, DB URLs or personal links in docs, README, screenshots, PR descriptions or the demo video.
- [ ] CI workflow uses minimal `permissions`; no secrets exposed to fork PRs; actions pinned.
- [ ] Dependabot (or equivalent) is on; `npm audit --omit=dev --audit-level=high` passes.

**Access and abuse**
- [ ] README and UI banner state that the demo has no login and uses fictional data.
- [ ] Demo reset: POST only, bearer header, hashed constant-time compare, startup fails if enabled without a ≥ 32-character token, rate limited, cooldown, transactional, advisory lock, token absent from client bundle and logs. No reset button in the UI.
- [ ] Rate limits implemented for heavy, mutate, read and reset buckets; 429 with `Retry-After`.
- [ ] Body size limit, batch limit, page limit and string length limits enforced.
- [ ] Test bootstrap refuses a non-test database; `TEST_DATABASE_URL` not set in production.
- [ ] Preview and production databases and credentials are separate; backups on; restore tested.

**Input and output**
- [ ] Every handler parses input with Zod (strict) and builds explicit objects; no mass assignment.
- [ ] Month, date, weekday, UUID, numeric and enum values validated; bad input → 400 standard shape, no stack trace.
- [ ] Roster mutations require `expectedRevision`; stale → 409, nothing saved.
- [ ] Error responses use the single shape; unexpected errors → 500 with generic message and request id.
- [ ] Limits: month 2020-01…2035-12; no-active-employees generate → 400.
- [ ] CSV export neutralises formulas; headers set correctly.
- [ ] No `dangerouslySetInnerHTML`; markup in names or reasons renders as text.
- [ ] Sort fields allowlisted; malformed cursor → 400.

**Headers and transport**
- [ ] HTTPS only; HSTS set.
- [ ] `X-Content-Type-Options`, `X-Frame-Options`/`frame-ancestors`, `Referrer-Policy`, `Permissions-Policy` set.
- [ ] CSP enforcing (or report-only with a dated plan to enforce before submission); no `unsafe-eval`.
- [ ] `X-Powered-By` absent; API responses `Cache-Control: no-store`.
- [ ] No wildcard CORS.

**Logging and monitoring**
- [ ] Structured logs with request id; client request id sanitized; response echoes `x-request-id`.
- [ ] No bodies, tokens or DB URLs in logs; redaction tested with fake secrets.
- [ ] `LOG_LEVEL=debug` rejected in production.
- [ ] Health endpoints return component status only.

**UI**
- [ ] No token or secret in page source or API responses to the browser.
- [ ] Demo banner visible and not dismissible.
- [ ] Error messages are plain words and never echo raw server errors.

---

## 10. Open items and revisit points

- **Authentication and roles** are deferred (README Q8). If the tool moves beyond a demo, add accounts, roles, per-pod permissions and approval before any real data is entered.
- **CSP enforcement** depends on the Next.js nonce setup; check on preview first.
- **Rate-limit fail-open** is a deliberate availability trade-off. Revisit if the app is ever used with real data.
- **Token rotation:** rotate `DEMO_RESET_TOKEN` if it appears in any shared screen, chat or recording.
- All risk acceptances are also listed in `DECISIONS.md` (ADR-005, ADR-013, ADR-014).
