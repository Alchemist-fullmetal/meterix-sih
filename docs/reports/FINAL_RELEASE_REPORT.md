# Meterix V1.6 Combined Release Report

## Final architecture choice

This package uses the hardened authentication build as the base and merges the stronger identity and login validation from the earlier registration build.

Active organization types are limited to:

- `BUSINESS`
- `LEGAL_METROLOGY_OFFICE`

Officer onboarding uses one identity-bound reference-code path. An authenticated Administrator creates the code for a specific Legal Metrology Office and enters the Officer's official name, official email, Employee / Service ID, phone number, designation and department. The code is cryptographically random, stored as a SHA-256 hash, expires, can be revoked, is consumed once, and is checked under a database row lock during registration.

The first Administrator uses the one-time server setup code. Once an Administrator exists, public Admin bootstrap is closed. Additional Administrators can be provisioned only from an authenticated Admin workspace and must provide the same official identity fields.

## Production-data policy

Normal application startup does not create operational jurisdictions, Legal Metrology Offices, users, applications, inspections, certificates, dashboard counts or business records. Regulatory/reference material is seeded separately because it is part of the rule engine rather than operational user data.

The optional local test-account script remains disabled unless `PHOENIX_TEST_FIXTURES=1` is explicitly set, and the script refuses to run when `NODE_ENV=production`.

## Important fixes included

- Restored role-checked login using `expectedRole`.
- Added Employee / Service ID, official phone, designation and department to privileged identities.
- Added `014_privileged_identity_binding.sql` and included migrations 013 and 014 in automatic backend migration startup.
- Bound Officer reference codes to the complete official identity rather than only an email address.
- Removed the direct Officer-account provisioning bypass; Officers must use the reference-code flow.
- Limited managed verification organizations to Legal Metrology Offices.
- Removed hard-coded production jurisdiction and office startup records.
- Added test-fixture privileged profiles so integration fixtures match the production schema.
- Updated the PostgreSQL HTTP integration test for role mismatch, code replay, complete identity binding and direct-Officer bypass rejection.
- Added organization-scope and production-data integrity regression verifiers.

## Verification completed in the assembly environment

Passed:

- `npm run verify:structure`
- `npm run verify:source` — 35 TypeScript/TSX source files transpiled successfully
- `npm run verify:contract`
- `npm run verify:frontend`
- `npm run verify:auth`
- `npm run verify:organization-scope`
- production-data integrity verification
- regulatory dataset verification
- regulatory SQL verification
- regulatory source audit
- regulatory database Python validators
- SQL package static check — 29 SQL files
- source hygiene verification
- `git diff --check`
- package JSON parsing
- initial-Admin setup-code generation and second-run stability check

## Verification limitation

A fresh dependency install was attempted in the assembly environment, but access to the npm registry timed out. This environment also does not provide PostgreSQL or Docker. Therefore a dependency-resolved `npm run build` and the real PostgreSQL HTTP integration suite could not be executed here.

On the Windows machine used for the presentation, `START_METERIX.bat` performs dependency installation, starts PostgreSQL when Docker is available, runs migrations, runs the static verification suite, and launches the API and frontend. `VERIFY_METERIX.bat` additionally runs typecheck and production builds after dependencies are available.

## Recommended presentation flow

1. Run `START_METERIX.bat`.
2. On a fresh database, use **Department / Admin → Register admin** with the generated `PHOENIX_ADMIN_SETUP_CODE` from `.env` and real department/jurisdiction/office details.
3. From the Admin workspace, create or select an assigned Legal Metrology Office.
4. Generate an Officer registration code with the Officer's official identity.
5. Log out, choose **Officer → Register officer**, enter the same identity plus the one-time code, and create the account.
6. Register a Business account using actual presentation data, then create an instrument/application and continue the real backend workflow.

Do not run `npm run seed:test-accounts` for the presentation unless you intentionally want the isolated local fixture environment.
