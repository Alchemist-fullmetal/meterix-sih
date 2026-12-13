# Meterix Regulatory Execution Upgrade — 2026-09-14

## Goal
Expand the runtime from a NAWI-centric execution path to a catalogue-wide inspection workflow without inventing statutory tolerances.

## Implemented changes

- Structured/Reviewed rule packs can now be selected for scheduling and Officer inspection plans; ACTIVE status is no longer required merely to schedule/assign/start an inspection.
- Officer assignment is jurisdiction-based. Instrument-specific `verification_scopes` no longer block assignment for a structured family. The selected Officer must still be an active Officer in an active Legal Metrology Office in the same jurisdiction.
- Dynamic inspection capture now supports an explicit authorized-human-review fallback when no automatic evaluator is activated.
- A generic rule evaluator was added with reusable operators: BOOLEAN_REQUIRED, ENUM_MATCH, RANGE, MIN, MAX, ABS_ERROR_LE, PERCENT_ERROR_LE, plus represented extension operators and manual-review modes.
- Added migration `015_regulatory_execution_layer.sql` and regulatory seed `230_execution_modes_20260914.sql` to classify each test as dedicated automatic evaluation, manual observation, or manual review without fabricating legal values.
- Structured/Reviewed packs may now receive an authorized Officer/Admin PASS/FAIL decision after dynamic inspection completion.
- Certificate issuance now accepts a structured/reviewed pack only after an explicit `AUTHORIZED_HUMAN_REVIEW` PASS. ACTIVE automatic packs remain eligible through their automatic path.
- QR generation is generic for every certificate. `PUBLIC_VERIFY_BASE_URL` / `FRONTEND_PUBLIC_URL` overrides are preferred; when unset in local development, Meterix attempts to use the machine's LAN IPv4 address so a phone on the same network can open the verification page.
- Existing NAWI dedicated evaluation remains unchanged.
- Added `REGULATORY_COVERAGE_MATRIX.csv` covering the 30 direct structured measure/instrument families.

## Important safety rule

This upgrade does not mark all structured rule packs ACTIVE and does not invent numerical criteria. Where a source-reviewed automatic evaluator does not exist, the workflow completes through Officer evidence + authorized human review. That means the system can run the full application/assignment/inspection/certificate/QR lifecycle while keeping the distinction between automatic calculation and human statutory judgement.

## Validation performed

- TypeScript source transpile check passed after changes.
- Structure verification passed.
- Backend contract verification passed.
- Frontend/backend integration verification passed.
- Auth registration and auth-flow regression verification passed.
- Organization-scope verification passed.
- Regulatory dataset verification passed.
- Integrated regulatory SQL verification passed.
- General Rules source-audit validation passed.
- Regulatory DB source, v0.2 coverage, and static SQL package checks passed.
- Source hygiene verification passed.
- Generic evaluator smoke tests passed for BOOLEAN_REQUIRED, MAX, ABS_ERROR_LE, PERCENT_ERROR_LE and MANUAL_REVIEW.
- Full `verify:static` loop passed 3 consecutive times.

## Environment limitation

A fresh `npm install` was attempted in this execution environment but the network install timed out before dependencies were available. Therefore a dependency-resolved full workspace `npm run typecheck` / browser E2E run could not be truthfully completed here. Source transpilation and all repository-owned static/regulatory integration verifiers were run successfully.
