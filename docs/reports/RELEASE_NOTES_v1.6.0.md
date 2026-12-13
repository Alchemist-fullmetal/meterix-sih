# Meterix Full-stack V1.6 — Integration Release

## Purpose

This release connects the supplied Meterix React V1.4 frontend to the Phoenix 1.0.2 frontend-independent backend and audited regulatory PostgreSQL layer.

## Frontend/backend integration changes

- Removed the active dependency on the old mini Node/JSON backend and legacy workspace controller.
- Vite `/api` proxy now targets `http://127.0.0.1:4000`.
- Login/session restore uses Phoenix JWT endpoints.
- Role workspaces load real Phoenix dashboard, instrument, application, certificate, notification, inspection and admin data.
- Business instrument registration now fetches canonical instrument definitions from the regulatory API and renders dynamic parameters.
- Protected application documents/evidence are opened with authenticated requests rather than bare browser links.
- Officer inspection uses Phoenix dynamic plan/tests/finalization/decision endpoints.
- Offline IndexedDB data is user-scoped and includes binary evidence upload retry.
- Service worker excludes `/api/*` from caching.
- Certificate/public verification uses Phoenix public certificate endpoints.

## Regulatory/backend changes included

- Phoenix API 1.0.2 with 14 application migrations.
- 18-entry official General Rules source index.
- 42 base schedule catalogue rows.
- 30 direct structurally represented instrument/measure families.
- Normalized Rules/Schedules/provisions and Rule 27 current verification-policy layer.
- Current verification-period resolver with catalogue/scope specificity.
- Dynamic regulatory inspection plan/test-result persistence.
- Regulatory seed checksum/history protection.
- Request logging, stable error envelope, notifications and readiness endpoint.


## Final privileged-access merge

- Preserved the safer one-time initial Admin bootstrap from the hardened auth build.
- Restored role-checked login and the detailed official identity fields: Employee / Service ID, phone, designation and department.
- Officer onboarding is code-only: an Admin creates an identity-bound, single-use, expiring reference code for an assigned Legal Metrology Office; direct Officer creation is rejected.
- Additional Administrators may be provisioned only by an authenticated Administrator.
- Removed the unused test-centre organization category from active contracts, API validation, UI and documentation; active organization types are now only `BUSINESS` and `LEGAL_METROLOGY_OFFICE`.
- Removed production startup seeds for operational jurisdictions and offices. Fresh production data begins empty except for regulatory/reference material.
- Fixed automatic migration coverage so migrations `013_privileged_self_registration.sql` and `014_privileged_identity_binding.sql` are applied by the backend as well as the standalone migration command.
- Added regression verifiers for organization-scope restrictions and production-data integrity.

## Verification performed in the assembly environment

`npm run verify:static` passes, including structure, TypeScript transpilation, backend contract wiring, frontend/backend integration checks, regulatory dataset checks, regulatory SQL checks, source-audit checks, standalone regulatory DB validators and source hygiene.

A clean `npm install` was attempted but timed out because the execution environment could not retrieve dependencies. No live PostgreSQL service was available. Full dependency-resolved build and live HTTP E2E must therefore be run on the target development machine; the included verification/start scripts automate that process.
