# Phoenix Backend 1.0.2 — Frontend API Contract

Base URL in local development: `http://localhost:4000/api`

Authentication uses `Authorization: Bearer <accessToken>` on protected routes. Public routes are explicitly marked below. The backend derives the authenticated user's role, organization and jurisdiction; the frontend must not invent or override those values.

## Response conventions

Successful JSON responses are returned directly. Errors use the stable envelope:

```json
{
  "statusCode": 400,
  "code": "BAD_REQUEST",
  "message": "Human-readable explanation",
  "details": null,
  "requestId": "uuid-or-client-request-id",
  "path": "/api/...",
  "timestamp": "2026-09-09T00:00:00.000Z"
}
```

Every HTTP response includes `X-Request-Id`. Clients may send a safe `X-Request-Id` value and Phoenix will preserve it for tracing.

## Authentication

| Method | Route | Access | Purpose |
|---|---|---|---|
| POST | `/auth/register-business` | Public | Register a business organization and owner account |
| POST | `/auth/register-admin` | Public, first-admin only | Register the initial department administrator using `PHOENIX_ADMIN_SETUP_CODE` |
| POST | `/auth/register-officer` | Public with invite | Register an Officer using a single-use admin-generated reference code |
| POST | `/auth/login` | Public | Obtain JWT access token |
| GET | `/auth/me` | Authenticated | Current server-derived user/role/org/jurisdiction |
| POST | `/admin/users` | ADMIN | Directly create OFFICER or additional ADMIN users |
| POST | `/admin/officer-invites` | ADMIN | Generate a single-use Officer registration code |
| GET | `/admin/officer-invites` | ADMIN | List invite metadata/status; never returns the full code |
| PATCH | `/admin/officer-invites/:id/revoke` | ADMIN | Revoke an unused Officer registration code |

### Login request

```json
{ "email": "owner@example.com", "password": "..." }
```

### Business registration request

```json
{
  "organizationName": "Example Traders",
  "address": "Street, City",
  "district": "Hyderabad",
  "state": "Telangana",
  "displayName": "Business Owner",
  "email": "owner@example.com",
  "password": "strong-password"
}
```

A newly registered organization can remain `PENDING_ASSIGNMENT` until an ADMIN assigns a Legal Metrology jurisdiction.

### Initial administrator registration

The first administrator may be created from the Admin registration form only when the database contains zero `ADMIN` users and the request includes the server-configured `PHOENIX_ADMIN_SETUP_CODE`. Local `START_METERIX.bat` generates a cryptographically random setup code into `.env` if the setting is blank. Once the first administrator exists, `/auth/register-admin` refuses all further self-registration; additional administrators are created from the authenticated Admin workspace.

### Officer registration code flow

1. An ADMIN creates or selects an assigned Legal Metrology Office in the same jurisdiction.
2. The ADMIN calls `POST /admin/officer-invites` (the UI exposes this as **Officer registration code**). The request binds the code to one officer's full official identity: name, official email, Employee / Service ID, phone, designation and department.
3. The API returns the full code once. Only its SHA-256 hash is retained in PostgreSQL.
4. The Officer opens **Register officer**, enters the code, the same official identity fields and password, and calls `POST /auth/register-officer`.
5. The backend atomically checks that the invite is active, unexpired, unused, jurisdiction-valid, organization-valid and an exact identity match, creates the `OFFICER` user with a persisted privileged profile, and consumes the invite.

Codes are single-use, expire after 1–168 hours (72 hours by default), can be revoked by an administrator, and do not themselves grant instrument verification scope; the Officer's organization must separately have an active verification scope before field work can be assigned.

## Health

| Method | Route | Access |
|---|---|---|
| GET | `/health` | Public |
| GET | `/health/readiness` | Public |

`/health/readiness` returns success only when both PostgreSQL and the regulatory SQL layer are ready. A regulatory-layer failure is a non-ready (`503`) condition rather than a successful readiness response.

## Dashboard and global search

| Method | Route | Access |
|---|---|---|
| GET | `/dashboard` | Authenticated |
| GET | `/search?q=...` | Authenticated |

Dashboard data is role-scoped by the backend.

## Instruments

| Method | Route | Access |
|---|---|---|
| GET | `/instruments` | Authenticated |
| GET | `/instruments/:id` | Authenticated/authorized |
| POST | `/instruments` | OWNER |

For a new frontend, fetch the regulatory definition before rendering a registration form:

1. `GET /regulatory/instrument-types`
2. User selects a family.
3. `GET /regulatory/instrument-types/:code`
4. Render the returned parameter definitions.
5. Submit `regulatoryTypeCode` and `regulatoryParameters` together with common instrument identity fields.

NAWI retains typed compatibility fields (`capacityValue`, `capacityUnit`, `minimumCapacityValue`, `verificationScaleInterval`, `scaleInterval`, `accuracyClass`) because its server evaluator is mature.

## Applications

| Method | Route | Access | Purpose |
|---|---|---|---|
| GET | `/applications` | Authenticated | Role-scoped list |
| GET | `/applications/:id` | Authorized | Application detail |
| POST | `/applications` | OWNER, ADMIN | Create DRAFT |
| PATCH | `/applications/:id/submit` | OWNER, ADMIN | Submit draft/correction |
| PATCH | `/applications/:id/review` | OFFICER, ADMIN | Begin scrutiny |
| PATCH | `/applications/:id/review/return` | OFFICER, ADMIN | Return for correction |
| PATCH | `/applications/:id/review/approve` | OFFICER, ADMIN | Mark ready to schedule |
| PATCH | `/applications/:id/schedule` | OFFICER, ADMIN | Schedule and resolve rule pack |
| PATCH | `/applications/:id/assign` | ADMIN | Assign eligible officer |

### Create application

```json
{ "instrumentId": "INST-...", "verificationType": "INITIAL" }
```

`verificationType` is `INITIAL` or `REVERIFICATION`.

### Schedule

```json
{ "scheduledFor": "2026-09-12T10:30:00.000Z" }
```

New clients should normally omit `ruleProfileCode` and `ruleProfileVersion`; Phoenix resolves the applicable pack server-side from the instrument family.

## Application documents

| Method | Route | Access |
|---|---|---|
| GET | `/applications/:id/documents` | Authorized |
| GET | `/applications/:id/document-checklist` | Authorized |
| POST | `/applications/:id/documents` | OWNER, ADMIN |
| POST | `/applications/:id/documents/base64` | OWNER, ADMIN; legacy compatibility |
| PATCH | `/applications/:id/documents/:documentId/review` | OFFICER, ADMIN |
| GET | `/applications/:id/documents/:documentId/content` | Authorized |

Multipart upload field name is `file`; `kind` is submitted beside it. Maximum application document size is 10 MiB.

## Officers

| Method | Route | Access |
|---|---|---|
| GET | `/officers?applicationId=:id` | OFFICER, ADMIN |

When `applicationId` is supplied, only officers with an effective verification scope for that application/instrument/jurisdiction are returned.

## Inspection and offline work

| Method | Route | Access | Purpose |
|---|---|---|---|
| GET | `/applications/:id/offline-job` | OFFICER | Download field job payload |
| POST | `/applications/:id/inspection/start` | OFFICER | Freeze inspection/rule snapshot |
| GET | `/applications/:id/inspection` | OFFICER, ADMIN | Current inspection |
| GET | `/applications/:id/inspection/plan` | OFFICER, ADMIN | Frozen or preview regulatory plan |
| GET | `/applications/:id/inspection/tests` | OFFICER, ADMIN | Dynamic test results |
| PATCH | `/applications/:id/inspection/tests/:testCode` | OFFICER | Save dynamic test inputs/result |
| POST | `/applications/:id/inspection/finalize-dynamic` | OFFICER | Finish dynamic data capture |
| POST | `/applications/:id/inspection/decision` | OFFICER, ADMIN | Authorized PASS/FAIL decision where required |
| POST | `/applications/:id/inspection/complete` | OFFICER | Mature NAWI evaluator compatibility endpoint |
| POST | `/applications/:id/inspection/sync` | OFFICER | Idempotent offline structured sync |
| POST | `/applications/:id/inspection/evidence` | OFFICER | Multipart image evidence upload |
| GET | `/applications/:id/inspection/evidence/:evidenceId/content` | Authorized |

### Dynamic test save

```json
{
  "inputs": { "OBSERVED_VALUE": 10.003 },
  "observation": "RECORDED",
  "notes": "Optional field note",
  "capturedAt": "2026-09-12T10:31:00.000Z"
}
```

The frontend must render fields from the frozen inspection plan and must not compute authoritative legal PASS/FAIL by itself.

## Regulatory data

| Method | Route | Access |
|---|---|---|
| GET | `/regulatory/sources` | Authenticated |
| GET | `/regulatory/source-audit` | Authenticated |
| GET | `/regulatory/provisions?type=RULE&current=true` | Authenticated |
| GET | `/regulatory/verification-policy?kind=...&current=true` | Authenticated |
| GET | `/regulatory/instrument-types` | Authenticated |
| GET | `/regulatory/instrument-types/:code` | Authenticated |
| GET | `/regulatory/instrument-types/:code/officer-plan?preview=true` | Authenticated |
| GET | `/regulatory/instrument-types/:code/verification-period?scope=...` | Authenticated |
| GET | `/regulatory/rule-packs/:code?version=...&preview=true` | Authenticated |
| GET | `/regulatory/rule-packs/:code/officer-plan?version=...&preview=true` | Authenticated |
| GET | `/admin/regulatory/coverage` | ADMIN |

`preview=true` may expose STRUCTURED/REVIEWED material for UI inspection. Only ACTIVE rule packs are eligible for legal certificate issuance.

`/regulatory/source-audit` is the frontend/admin truth endpoint for source completeness. It reports the 18 canonical General Rules source entries, rule/schedule indexing totals, current unresolved source gaps and whether any gap blocks automatic legal evaluation. Do not hide a blocking source gap in the UI.

`/regulatory/provisions` exposes the normalized General Rules index. `type` may be `RULE`, `SCHEDULE`, `FORM`, `REGISTER`, `FEE`, `FORMAT` or `CHAPTER`. By default `current=true` excludes omitted/superseded provisions. Use `current=false` when rendering regulatory history; this is how Rules 16, 21 and 21A remain historically traceable after their 2026 omission.

`/regulatory/verification-policy` exposes the machine-readable current Rule 27 policy layer. `kind` may be `VERIFICATION_SCOPE`, `REVERIFICATION_EXEMPTION`, `FIRST_VERIFICATION_LOCATION`, `REVERIFICATION_TRIGGER`, `PERIOD_POLICY`, `SPECIAL_PERIOD_POLICY` or `TEST_METHOD`. Use it to drive frontend explanations/eligibility hints; it is not a substitute for the backend's legal measurement evaluator.

Verification-period resolution now prefers a catalogue-specific current rule over the generic residual rule. The family endpoint returns the selected default plus conditional `alternatives`. For example, `LIQUIDS_OTHER_THAN_WATER` defaults to the residual period while the petrol/diesel fuel-dispenser 24-month rule is exposed as a conditional alternative. Pass `?scope=FUEL_DISPENSER_SUBTYPE` only when the registered subtype actually matches that condition.

Rule 27 current-policy data also preserves the 60-month storage-tank class, the residual 12-month class (including tank lorry), the 2021 internal-industry re-verification exemption, first-verification location rules, repair/re-installation triggers, and the 2026 high-capacity weighing substitution method. The latter remains source-gated for automatic execution until the primary Gazette artifact is archived/hash-verified.

## Certificates

| Method | Route | Access |
|---|---|---|
| GET | `/certificates` | Authenticated/role-scoped |
| GET | `/certificates/:certificateNumber` | Authorized |
| POST | `/applications/:id/certificate` | ADMIN |
| PATCH | `/certificates/:certificateNumber/revoke` | ADMIN |
| GET | `/certificates/:certificateNumber/verify` | Public |
| GET | `/certificates/:certificateNumber/qr` | Public |
| GET | `/certificates/:certificateNumber/pdf` | Public |

The public verification route is authoritative. Do not infer validity solely from the PDF or QR contents.

## Notifications

| Method | Route | Access |
|---|---|---|
| GET | `/notifications` | Authenticated |
| GET | `/notifications?unread=true` | Authenticated |
| PATCH | `/notifications/:id/read` | Authenticated/owned |
| PATCH | `/notifications/read-all` | Authenticated |

Notifications are scoped to the current user and/or their organization.

## Admin jurisdiction and audit

| Method | Route | Access |
|---|---|---|
| GET | `/admin/jurisdictions` | ADMIN |
| GET | `/admin/organizations/pending-jurisdiction` | ADMIN |
| PATCH | `/admin/organizations/:id/jurisdiction` | ADMIN |
| GET | `/admin/api-requests?limit=100&status=500&requestId=...` | ADMIN |
| GET | `/audit` | ADMIN |
| GET | `/audit/integrity` | ADMIN |

## Frontend integration rules

- Never send a role selector as authority. Role comes from `/auth/me` or login response.
- Never invent `organizationId`, `jurisdictionId`, assigned officer, rule-pack status, or PASS/FAIL authority.
- Treat HTTP `409` as a concurrency/sync conflict and refresh the affected record.
- Preserve the `X-Request-Id` shown by Phoenix in bug reports.
- Use the application `version` value for workflows/offline synchronization where required.
- Render regulatory forms from backend definitions; do not hardcode all instrument families into React.
- Public verification pages may call the public certificate endpoints without a token.
