# Meterix / Phoenix system workflow — V1.6

## Actors

1. Business / instrument owner (`OWNER`)
2. Legal Metrology Officer (`OFFICER`)
3. Department administrator (`ADMIN`)
4. Public certificate verifier (unauthenticated public surface)

## Privileged account onboarding

- **First ADMIN:** a fresh installation generates/configures `PHOENIX_ADMIN_SETUP_CODE`; the Admin registration form can create exactly one initial administrator and the corresponding real jurisdiction/Legal Metrology Office. Once any ADMIN exists, this public bootstrap path is closed.
- **Additional ADMIN:** created only by an authenticated administrator.
- **OFFICER:** an administrator generates a single-use, expiring reference code for an assigned Legal Metrology Office. The Officer registers with that code. The code binds organization membership but does not grant verification scope by itself.
- **OWNER:** business registration remains public and creates a business organization; jurisdiction may remain pending until department assignment.

## Implemented golden path

```text
OWNER
  Register instrument
      ↓
  Create DRAFT verification application
      ↓
  Upload required application documents
      ↓
  SUBMIT
      ↓

ADMIN / authorized reviewer
  SUBMITTED → UNDER_REVIEW
      ↓
  Accept required evidence or RETURN_FOR_CORRECTION
      ↓
  READY_TO_SCHEDULE
      ↓
  Backend resolves the applicable regulatory rule pack
      ↓
  SCHEDULED
      ↓
  Assign an eligible Officer
      ↓
  ASSIGNED
      ↓

ASSIGNED OFFICER
  Start inspection
      ↓
  INSPECTION_IN_PROGRESS
      ↓
  Backend freezes the applicable regulatory inspection plan
      ↓
  Record required tests, observations, measurements and evidence
      ↓
  INSPECTION_COMPLETED
      ↓
  Server evaluator records supported results; unsupported evaluator paths require authorized review
      ↓
  PASSED or INSPECTION_FAILED
      ↓

ADMIN / authorized issuance path (if PASSED)
  Review Officer evidence, test inputs, calculated summaries and source-linked criteria
      ↓
  Confirm administrative verification with a verification note
      ↓
  CERTIFICATE_PENDING
      ↓
  CERTIFIED
      ↓

PUBLIC
  Verify certificate number / QR
      ↓
  Server validates the signed certificate snapshot/status and exposes a safe signed verification summary
```

## Current application state machine

The application workflow uses purpose-specific endpoints and guarded transitions; the browser does not receive an unrestricted "set status" endpoint.

```text
DRAFT
  ↓ submit
SUBMITTED
  ↓ begin review
UNDER_REVIEW
  ├─→ RETURNED_FOR_CORRECTION ─→ SUBMITTED
  └─→ READY_TO_SCHEDULE
          ↓ schedule
       SCHEDULED
          ↓ assign eligible officer
       ASSIGNED
          ↓ start inspection
       INSPECTION_IN_PROGRESS
          ↓ finalize captured inspection
       INSPECTION_COMPLETED
          ├─→ PASSED
          └─→ INSPECTION_FAILED

PASSED
  ↓ Admin reviews Officer evidence/calculations and confirms administrative verification
  ↓ certificate issuance starts (blocked until Admin verification exists)
CERTIFICATE_PENDING
  ↓ certificate issuance completes
CERTIFIED
```

Additional terminal/administrative states such as withdrawal, revocation or expiry are handled by their dedicated domain operations where applicable; they are not shortcuts around the protected inspection/certificate sequence above.

## Regulatory plan resolution

The frontend does not choose a legal rule pack by itself. At scheduling time the backend resolves the currently eligible rule pack from the registered instrument family. All 30 direct operational families use `ACTIVE` rule packs. Evaluation mode is independent: NAWI is server-evaluated, while the other operational families use source-linked family-specific Officer measurements plus authorized human review unless a reviewed evaluator exists.

When the Officer starts the job, Phoenix freezes the regulatory plan and stores its integrity hash. The Officer frontend renders the frozen tests rather than hard-coding legal test requirements.

## Inspection authority

The Officer performs the real physical verification and records observations/measurements. The client may display captured values, but authoritative rule evaluation remains server-side.

For rule packs with a reviewed executable evaluator (NAWI is the strongest current implementation), Phoenix calculates supported results using the frozen regulatory data. For a test family without an active reviewed evaluator, Phoenix records the test as pending evaluation rather than inventing a result. A frozen plan with no required tests cannot be finalized.

Physical verification by the authorized officer remains authoritative; Meterix/Phoenix digitizes and controls the lifecycle rather than replacing the field inspection.

## Required application evidence gate

Initial verification requires a purchase invoice and model approval for every direct instrument family. Re-verification requires the previous certificate. The server applies this policy through wildcard document requirements and blocks submission, scrutiny, scheduling and inspection when required evidence is missing/rejected or has not been accepted at the applicable stage. Frontend controls mirror this policy but are not the security boundary.

## Administrative verification gate

A passing Officer inspection is not sufficient by itself for certificate issuance. The Admin review screen loads the frozen regulatory plan, Officer test results, measurement/calculation summaries, field evidence and accepted application documents. The Admin must explicitly confirm verification with a note. Certificate issuance is server-blocked until `admin_verified_by` and `admin_verified_at` are recorded. The signed certificate snapshot includes a bounded verification summary used by the public QR verification page.
