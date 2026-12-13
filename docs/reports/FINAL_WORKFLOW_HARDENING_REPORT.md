# Meterix V1.6 — Document, Family-Model, Admin Verification & QR Hardening

## Implemented

1. **Required documents for every direct family**
   - Migration `018_document_and_admin_verification_gate.sql` adds global document requirements.
   - INITIAL: Purchase Invoice + Model Approval.
   - REVERIFICATION: Previous Certificate.
   - Backend blocks submit/review/schedule/start-inspection when evidence requirements are not satisfied.
   - Business request/wizard UI now marks required documents and prevents verification submission when they are missing.

2. **Wrong-instrument test protection**
   - Start-inspection, frozen-plan access and test-save paths compare canonical instrument type with the frozen regulatory plan and reject mismatches.
   - `verify:family-semantic` audits the 29 family-specific models / 98 quantitative tests / 327 explicit inputs for generic fallback or obvious cross-family contamination.

3. **Admin verification review after Officer PASS**
   - New Admin review endpoint/UI shows accepted documents, Officer decision, all dynamic test inputs, calculated measurement evidence, source-linked criteria and evidence files.
   - Admin verification requires an explicit note and is written to the inspection/audit chain.
   - Certificate issuance is blocked until the Admin verification gate is complete.

4. **Signed verification summary in QR/public certificate page**
   - Certificate snapshot includes Admin verifier/time plus bounded test/evidence summary and key calculations.
   - Public `/verify/:certificateNumber` page shows that signed summary without exposing private uploaded documents.
   - QR remains a URL to the authoritative verification record so revocation/expiry remain live.

## Verification

`npm run verify:static` passes with 18 migrations, 30 ACTIVE direct packs, 29 family-specific non-NAWI models, 98 quantitative tests and 327 explicit input definitions. New static verifiers:

- `npm run verify:workflow-gates`
- `npm run verify:family-semantic`

The runtime negative suite was extended so a WATER_METERS INITIAL application with no documents must remain DRAFT and receive HTTP 400 on submission. QR/all-family/integration flows were updated to perform Admin verification before certificate issuance and verify the signed public verification summary.

## Final live Windows/PostgreSQL commands

```text
npm install
npm run typecheck
npm run build
npm run verify:db-fresh
npm run verify:negative-tests
npm run verify:all-families
npm run verify:qr-regression
npm run test
```

The clean ChatGPT container could run the complete static/source/regulatory suite. Full TypeScript workspace typecheck could not be completed here because the clean ZIP contains no dependencies and the package install did not finish in this environment; therefore no live/runtime PASS is claimed here.
