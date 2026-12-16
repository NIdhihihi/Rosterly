# BUILD_LOG.md — Work log

> A short record of each work block: what changed, what was checked, and what is next.
> The work order lives in `docs/TASKS.md`. This file does not define rules.
> New entries go at the top, newest first.

---

## 2026-12-16 — Phase 0 close and repository setup

**Deadline decided:** Thursday 17 Dec 2026, 23:59 IST. No HR confirmation (A-13 updated). The submission email must go out before this time.

**Done**
- TASK-003: deadline recorded in `docs/ASSUMPTIONS.md` A-13; PRD header, `RULES.md` section 15 and `docs/TASKS.md` schedule updated to match.
- TASK-010: git repository started on `main`, remote `origin` set to `https://github.com/NIdhihihi/Rosterly.git`.
- `.gitignore` added (`.env*` except `.env.example`, build output, test output, local tooling).
- `env.example` renamed to `.env.example` to match the docs.
- Empty folder layout from `ARCHITECTURE.md` section 3 created with `.gitkeep` files: `src/{app,components,features,services,domain,repositories,lib,types,utils}`, `prisma/`, `seed/`, `tests/{unit,integration,e2e,fixtures,static}`, `scripts/`.
- This build log added and listed in `PRD.md` section 11.

**Checks**
- `git status` shows only the intended files.
- No code exists yet, so no lint, typecheck or tests were run.

**Not done / not checked**
- Branch protection on `main` and the first push are manual owner steps.
- Hosting (TASK-016) is not set up.

**Next unchecked task:** TASK-011 — scaffold the Next.js app with strict TypeScript, ESLint + Prettier and layer import rules.
