# Meterix frontend + Phoenix backend integration report — 2026-09-10

## Result

The supplied Meterix React V1.4 frontend has been migrated away from its small Node/JSON backend and connected to Phoenix Backend 1.0.2. The final source tree contains one React/Vite frontend, one NestJS API, shared contracts/core packages, PostgreSQL migrations, and the normalized regulatory SQL package.

## Frontend integration completed

- Vite development and preview proxies point `/api` to port 4000.
- Authentication uses Phoenix JWT login/register/me endpoints.
- Session restore reloads organization and regulatory instrument definitions.
- Business, Officer and Admin workspaces load role-scoped Phoenix API data.
- Instrument registration fetches canonical regulatory type/parameter definitions.
- Application document/evidence viewing uses authenticated fetches.
- Officer inspection uses frozen dynamic plans, dynamic test-result endpoints, authorized decisions and offline synchronization.
- IndexedDB offline stores are scoped by user and include queued binary evidence uploads.
- Service worker never caches `/api/*`.
- Certificate verification uses public Phoenix certificate verify/QR/PDF endpoints.

## Backend/regulatory layer included

- 12 application/database migrations.
- Request tracing/logging and stable error envelopes.
- Notifications and readiness endpoint.
- Regulatory source/provision/policy APIs.
- 18 canonical General Rules source-index entries matching the Department of Consumer Affairs General Rules list audited on 2026-09-10.
- 42 base schedule catalogue rows.
- 30 direct instrument/measure families structurally represented.
- NAWI Table 17 and Table 20 executable reference implementation.
- Current Rule 27 verification-period/policy resolution and amendment mappings.
- Dynamic inspection-plan/test-result persistence for frontend-driven field workflows.

## Regulatory safety

The package intentionally does not equate database presence with authority-approved automatic evaluation. Structured/reviewed rule material can drive discovery and Officer plans, while automatic certificate decisions remain gated by rule-pack status/evaluator readiness. Source completeness and unresolved gaps are available through `/api/regulatory/source-audit`.

## Verification completed in the assembly environment

`npm run verify:static` passed and covered:

- full-stack structure
- TypeScript syntax/transpilation across active source files
- backend route/contract wiring
- frontend/backend integration checks
- source hygiene
- regulatory source data
- regulatory SQL integration
- 18-source General Rules audit
- Rule 27 policy audit
- standalone regulatory database validators

The environment did not provide a live PostgreSQL service and dependency download timed out during `npm install`, therefore a dependency-resolved build and live HTTP golden-path E2E are not claimed here. Run `VERIFY_METERIX.bat` and the steps in `docs/E2E_TESTING.md` on the target machine.
