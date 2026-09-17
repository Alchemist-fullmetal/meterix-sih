# Meterix / Phoenix data model — V1.6

Meterix V1.6 uses PostgreSQL for operational records and a normalized, versioned regulatory schema for Legal Metrology source/rule data. The operational schema is created by the ordered migrations in `apps/api/migrations/`; regulatory source/rule seeds are applied and tracked separately.

## Core operational entities

### `organizations`

Represents an organization participating in the lifecycle. Current organization types are business organizations and Legal Metrology Offices.

Important fields include organization identity/address, type, jurisdiction assignment/status, active state and timestamps.

### `users`

Authenticated users belong to an organization and use one of the application roles:

- `OWNER`
- `OFFICER`
- `ADMIN`

Passwords are stored as bcrypt hashes. API authorization is enforced from the authenticated server-side user/organization/jurisdiction context rather than trusting role or jurisdiction values supplied by the browser.

### `officer_registration_invites`

Stores administrator-issued Officer registration invitations. The plaintext reference code is never persisted: PostgreSQL stores a SHA-256 hash, target organization, creator, optional intended email, expiry, use/revocation state and timestamps. The code is single-use and consumed atomically with Officer account creation. Registration still depends on the linked organization being active, assigned to a jurisdiction and separately authorized for instrument verification scopes.

### `jurisdictions` and verification scopes

Organizations and officers are constrained by server-derived jurisdiction and authorization scope. Verification scopes describe which authorized organization may verify which instrument family and for what effective period.

### `instruments`

Stores the stable identity and installation context of a weighing/measuring instrument, including business ownership, manufacturer/model/serial, location, canonical `regulatory_type_code`, and structured regulatory parameters.

For NAWI, compatibility fields include maximum capacity, minimum capacity, verification scale interval (`e`), scale interval (`d`) and accuracy class. The API validates regulatory parameters server-side and rejects duplicate serial numbers case-insensitively.

### `applications`

One initial-verification or re-verification workflow for an instrument. Important data includes instrument, verification type, guarded workflow status, jurisdiction, schedule, assigned officer, resolved rule-pack code/version, optimistic-concurrency version and timestamps.

The current workflow includes:

`DRAFT`, `SUBMITTED`, `UNDER_REVIEW`, `RETURNED_FOR_CORRECTION`, `READY_TO_SCHEDULE`, `SCHEDULED`, `ASSIGNED`, `INSPECTION_IN_PROGRESS`, `INSPECTION_COMPLETED`, `PASSED`, `INSPECTION_FAILED`, `CERTIFICATE_PENDING`, and `CERTIFIED`, with additional administrative/terminal states where applicable.

### application documents

Application documents are stored as file metadata plus a storage key and SHA-256 digest. The binary is handled through the configured storage abstraction. The server verifies the stored hash when protected content is read. Document checklist/review state is application-specific.

### `inspections`

Stores the field inspection record for an application, including Officer, start/completion timestamps, notes/GPS, result/decision metadata, frozen regulatory plan JSON and integrity hash, rule-pack status, and evaluator readiness metadata.

A frozen regulatory plan must contain required tests before a dynamic inspection may be finalized.

### dynamic inspection test results

Individual required tests are persisted with test code/name/type, evaluation mode, captured inputs, evaluation result, notes, source locator, timestamps and capturing user. A test may be `PASS`, `FAIL`, `RECORDED`, `NOT_APPLICABLE`, or `PENDING_EVALUATION` according to the active evaluator path.

For supported executable NAWI rules, authoritative calculation occurs on the API. For rule families without an active reviewed evaluator, Phoenix preserves the observation for authorized review instead of fabricating PASS/FAIL.

### evidence

Inspection evidence is linked to the application/inspection with its evidence kind, metadata, capture time/GPS where supplied, file integrity information and storage reference. Offline evidence uploads use idempotency keys to avoid duplicate creation after reconnect.

### `certificates`

Certificates are issued only through the protected post-inspection workflow. The record includes unique certificate number, application/instrument relationship, issue/validity/status data, authoritative server signature and revocation information where applicable.

Public verification reads the authoritative server record and validates status/signature. The public surface exposes only the intended verification subset rather than private application/evidence data.

### notifications and audit/request logs

Workflow actions create notifications where applicable and append traceability/audit records. Audit data identifies actor, action, entity, structured details, request context and timestamp. API request logging is also exposed to authorized administration tools.

## Regulatory schema

The regulatory database is not a single hard-coded demo profile. It stores a versioned source corpus and normalized machine-readable structures, including:

- official source documents/metadata and source-audit status
- provisions/rules/schedules and source locators
- instrument type catalogue and parameter definitions
- rule packs with status/version/effective dates
- document requirements
- inspection test definitions and required inputs
- NAWI classification (Table 17) data
- NAWI MPE/tolerance (Table 20) data
- verification-period/current-policy rules
- authorization/reference-standard/source-gap/review metadata

Regulatory status is deliberately separated from executable authority. `STRUCTURED` or `REVIEWED` content is not automatically a legally executable pack. Protected legal decisions require an eligible `ACTIVE` pack; structured preview is an explicit development mode and cannot issue a legal certificate.

## Data authority boundaries

The React frontend never reads SQL directly and never becomes the source of truth for role, organization, jurisdiction, rule-pack selection, officer eligibility, certificate validity or authoritative PASS/FAIL.

```text
React/Vite frontend
        ↓ HTTP/JSON
NestJS API
        ↓
PostgreSQL operational + regulatory data
        ↓
server-side workflow / evaluator / certificate logic
```

Offline IndexedDB data is a client-side field-work cache/queue only. On reconnect, Phoenix validates authorization, version/conflict/idempotency rules before accepting the synchronized data into PostgreSQL.
