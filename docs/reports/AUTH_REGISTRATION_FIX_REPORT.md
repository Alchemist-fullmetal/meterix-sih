# Meterix privileged registration fix report

## Scope

This release corrects privileged-account onboarding in the integrated Meterix frontend and Phoenix backend. The access modal now supports Business, Admin, and Officer registration instead of exposing registration only to Business users.

## Registration model

### Business

Business registration continues to use the existing public business-registration endpoint and workflow.

### Initial Admin

A fresh installation can create exactly one initial department administrator from the registration UI.

- Endpoint: `POST /api/auth/register-admin`
- The request requires `PHOENIX_ADMIN_SETUP_CODE`.
- `START_METERIX.bat` runs the setup-code generator. If the value is blank in `.env`, the generator creates a cryptographically random `ADM-...` setup code and writes it to `.env`.
- The initial-admin claim is protected by the `system_bootstrap_state` database table and a transaction, so parallel requests cannot create multiple bootstrap administrators.
- After an Admin exists, public Admin registration is closed. Additional Admin accounts remain an authenticated Admin operation.
- The initial Admin creates or reuses the requested jurisdiction and Legal Metrology Office according to backend validation.

### Officer

Officer self-registration is invite/reference-code based.

1. An authenticated Admin opens the Officers area.
2. The Admin selects an active assigned Legal Metrology Office, enters the officer's full official identity (name, official email, Employee / Service ID, phone, designation and department), chooses an expiry period, and generates a registration code.
3. Endpoint: `POST /api/admin/officer-invites`.
4. The plaintext reference code is returned once to the Admin. The database stores only its SHA-256 hash.
5. The Officer selects Officer in the access modal, chooses Register officer, and enters the code, the same official identity fields, and a password.
6. Endpoint: `POST /api/auth/register-officer`.
7. The backend verifies the invite is valid, unused, unrevoked, unexpired, in an authorized organization, and bound to the exact official identity supplied by the administrator.
8. Successful registration atomically consumes the invite. Reuse is rejected.

Reference codes use the human-readable `OFF-XXXX-XXXX-XXXX-XXXX` format and are generated with Node's cryptographic random-number generator.

## Database changes

Migration `013_privileged_self_registration.sql` adds:

- `system_bootstrap_state` for the one-time initial-admin claim.
- `officer_registration_invites` for hashed, expiring, single-use Officer registration codes.

Migration `014_privileged_identity_binding.sql` adds identity binding plus `privileged_user_profiles`. The invite table records organization, creating Admin, full intended official identity, expiry, use and revocation metadata without persisting the plaintext code.

## Frontend changes

The Meterix access modal now contains an account-type selector for:

- Business
- Admin
- Officer

Its registration form changes according to the selected account type.

The Admin Officers workspace now supports:

- generating an Officer registration code;
- selecting the authorized Legal Metrology Office;
- mandatory full official-identity binding;
- 24-hour, 72-hour, or 7-day expiry;
- displaying the full generated code once;
- copying the generated code;
- viewing invite metadata/status;
- revoking an unused active invite;
- provisioning additional administrators directly; Officer accounts cannot bypass the registration-code path.

## Security controls

The implementation includes:

- cryptographically generated Admin setup and Officer reference codes;
- hash-only storage of Officer reference codes;
- time-limited Officer invites;
- single-use consumption;
- transactional row locking during Officer registration;
- replay rejection;
- mandatory full official-identity binding;
- jurisdiction and organization validation;
- rate limiting on public privileged-registration attempts;
- timing-safe comparison of the Admin setup code;
- permanent closure of public Admin registration after initial bootstrap;
- authorization checks for invite creation/listing/revocation.

## Verification completed in this environment

The following checks completed successfully after the changes:

- `node scripts/source-transpile-check.cjs`: PASS for 35 TypeScript source files.
- `npm run verify:auth`: PASS for Business/Admin/Officer registration wiring, initial-Admin bootstrap, and single-use Officer reference-code flow.
- `npm run verify:static`: PASS for project structure, TypeScript source transpilation, backend contract, frontend/backend integration, privileged-registration verification, regulatory dataset, regulatory SQL, regulatory source audit, regulatory database validation, and source hygiene.
- Admin setup-code generator: PASS. A temporary `.env` was used to confirm a correctly formatted random code is generated on first run and remains stable on a second run. The temporary `.env` was removed afterward and is not part of the release.
- Syntax checks for the new/updated `.mjs` scripts: PASS.

The existing NAWI regulatory validation also remained green, including the Class III 30 kg fixture and its derived MPE boundary points.

## Live runtime requirement

A complete browser-to-NestJS-to-PostgreSQL account-creation run could not be executed inside this build environment because package installation could not reach `registry.npmjs.org` (`EAI_AGAIN`/network timeout) and no PostgreSQL server, `psql`, Docker, or Podman is available here.

The live integration test source has been expanded to cover Admin invite creation, Officer registration using the generated code, replay rejection, role authorization, and the existing application/inspection/certificate workflow. On a machine with Node dependencies and PostgreSQL available, run the normal startup/migrations and then `npm run test:integration` for the database-backed HTTP regression run.

## Ports

Default local development ports remain:

- Meterix React/Vite frontend: `5173`
- Phoenix NestJS API: `4000`
- PostgreSQL: `5432`

The frontend proxies `/api` requests to the Phoenix API during local development.
