# Meterix Full-stack V1.6

Meterix is a Legal Metrology verification lifecycle application with a React/Vite frontend connected to the Phoenix 1.0.2 NestJS/PostgreSQL backend and its audited Legal Metrology regulatory SQL layer.

This package replaces the small V1.4 JSON/Node backend. The active frontend now talks to the Phoenix API on port `4000`; the old `server/`, `data/db.json`, and legacy workspace controller are not used.

## What is included

- React 19 + Vite 7 + TypeScript frontend
- NestJS 10 + TypeScript API
- PostgreSQL operational database
- Regulatory PostgreSQL schema and versioned regulatory source/rule seeds
- Business, Admin/Department, and Officer workspaces
- Dynamic instrument registration fields from the regulatory database
- Verification applications, document scrutiny, scheduling, assignment, and inspections
- Dynamic Officer inspection plans and test capture
- Offline IndexedDB queue for structured field updates and evidence files
- Certificate generation, public QR verification, revocation, and audit chain
- Regulatory source-audit, provisions, Rule 27 policy, verification-period, and coverage APIs

## Regulatory source status

The database source index tracks the 18 Legal Metrology (General) Rules entries currently listed by the Department of Consumer Affairs, including the 2011 Rules/corrigendum, 2012/2016/2021/2022 amendments, the seven 2025 entries, and the four 2026 entries. The normalized database also represents Rules/provisions, Schedules I-XIII, the 42 base schedule catalogue rows, 30 direct structured instrument/measure families, NAWI Table 17/Table 20, current Rule 27 verification-period policy, and later instrument-family amendments.

Regulatory safety is intentional: `STRUCTURED` or `REVIEWED` material is not automatically treated as legally executable. Only eligible `ACTIVE` packs may drive protected certificate decisions. Source gaps remain visible through `GET /api/regulatory/source-audit`.

See:

- `docs/REGULATORY_AUDIT_2026-09-10.md`
- `docs/REGULATORY_DB_COVERAGE_REPORT_2026-09-10.md`
- `docs/FRONTEND_API_CONTRACT.md`

## Project structure

```text
Meterix_Fullstack_V1_6/
├── apps/
│   ├── web/                 React/Vite frontend
│   └── api/                 NestJS backend
│       ├── migrations/      Operational + regulatory integration migrations
│       ├── regulatory/      Regulatory seed/import SQL
│       ├── src/             API services/controllers
│       └── test/            Backend integration tests
├── packages/
│   ├── contracts/           Shared frontend/backend contracts
│   └── core/                Shared domain logic
├── regulatory-db/           Standalone normalized regulatory SQL package
├── data/regulatory/         Reference source data used by validators
├── docs/                     API, regulatory, security and E2E documentation
├── infra/docker-compose.yml PostgreSQL local-development service
├── START_METERIX.bat        Windows local setup/start helper
├── STOP_METERIX.bat         Safe stale-Meterix port cleanup helper
├── VERIFY_METERIX.bat       Windows verification helper
└── package.json
```

## Local development

Requirements:

- Node.js 20+ (Node.js 22 recommended)
- npm
- PostgreSQL 15+ or Docker Desktop

On Windows, the simplest path is:

```text
START_METERIX.bat
```

The script creates `.env` from `.env.example` if necessary, installs dependencies, safely reclaims ports `4000`/`5173` only when the listeners positively identify as an existing Meterix API/web instance, starts PostgreSQL with Docker when Docker is available, applies migrations, then starts the API and frontend. Unknown processes using those ports are never terminated automatically.

Manual setup:

```bash
copy .env.example .env
npm install
docker compose -f infra/docker-compose.yml up -d postgres
npm run migrate
npm run dev
```

Open:

```text
Frontend: http://127.0.0.1:5173
API:      http://127.0.0.1:4000/api
Health:   http://127.0.0.1:4000/api/health
Ready:    http://127.0.0.1:4000/api/health/readiness
```

Vite proxies `/api/*` to port `4000`, so `VITE_API_BASE_URL` should normally remain blank during local development.

## Administrator and Officer registration

A fresh database does not silently create privileged users. `START_METERIX.bat` creates a cryptographically random `PHOENIX_ADMIN_SETUP_CODE` in the root `.env` when that setting is blank. On the landing page choose **Department / Admin → Register admin**, enter the one-time setup code plus the real department/jurisdiction/office details, and create the first administrator. The API accepts this flow only while the database contains zero `ADMIN` users.

The existing CLI bootstrap remains available as an alternative: fill the `PHOENIX_BOOTSTRAP_ADMIN_*`, `PHOENIX_BOOTSTRAP_JURISDICTION_*`, and `PHOENIX_BOOTSTRAP_OFFICE_*` values, then run:

```bash
npm run bootstrap:admin
```

After an administrator exists, additional administrators are created from the authenticated Admin workspace. Officers can self-register only with a single-use, time-limited **Officer registration code** generated by an administrator for an assigned Legal Metrology Office. The code is bound to the officer's official identity, the server stores only its hash, it is single-use/expiring, and using it does not bypass organization verification-scope controls. Officers cannot be created through the direct administrator-provisioning action.

Test accounts are opt-in only and require `PHOENIX_TEST_FIXTURES=1`.

## Frontend integration rules

The frontend should not hard-code legal instrument logic. The intended flow is:

```text
GET /api/regulatory/instrument-types
        ↓
GET /api/regulatory/instrument-types/:code
        ↓
render parameter definitions
        ↓
POST /api/instruments
```

Officer inspection screens should use the frozen backend plan and dynamic tests:

```text
GET  /api/applications/:id/inspection/plan
GET  /api/applications/:id/inspection/tests
PATCH /api/applications/:id/inspection/tests/:testCode
POST /api/applications/:id/inspection/finalize-dynamic
```

The frontend must never invent role, organization, jurisdiction, applicable rule pack, assigned officer, certificate validity, or authoritative PASS/FAIL.

## Verification

Static/source/regulatory/frontend integration verification:

```bash
npm run verify:static
```

After dependencies are installed:

```bash
npm run typecheck
npm run build
```

With a real PostgreSQL database and explicitly seeded local test accounts:

```bash
npm run test:integration
```

For the final untouched-fresh-database QR + audit-chain proof (creates and removes `phoenix_test_fresh`):

```bash
npm run verify:clean-runtime
```

This clean-runtime verifier starts with zero audit events, uses one fixed audit secret for the whole run, keeps regulatory seed-hash checks strict, runs the existing QR/certificate regression including `/api/audit/integrity`, and then tears the temporary database down. It does not repair or rewrite an existing audit ledger.

See `docs/E2E_TESTING.md` for the full golden-path test.

## Important release note

The immediately preceding Gemini/Windows run completed dependency install, typecheck, build, active-pack verification, fresh-DB and upgrade regressions, negative tests, all-family lifecycle tests, QR regression, `npm test`, and release verification. During final cleanup in the ChatGPT Linux working environment, `verify:static` was rerun successfully after the schedule/report fixes, but Windows-only embedded PostgreSQL dependencies prevent a clean-runtime PostgreSQL rerun here. The new `verify:clean-runtime` command exists specifically to prove QR + audit-chain behavior on an untouched fresh database without any audit-history repair.
