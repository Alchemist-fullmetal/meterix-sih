# Meterix V1.6 Final Cleanup Report

This package contains three final corrections made after the Gemini runtime verification build.

## 1. Canonical schedule metadata

`scripts/all-family-regression-verify.mjs` no longer hardcodes every instrument family as Schedule VII. The suite now reads schedule/part/heading metadata from the authenticated `/api/admin/regulatory/coverage` endpoint and asserts that all 30 direct families have canonical metadata before execution.

The existing `ALL_FAMILY_VERIFICATION_MATRIX` artifacts were metadata-corrected from the canonical catalogue/amendment seed without changing their runtime PASS/FAIL, certificate, QR, or test-count evidence. Future executions regenerate the matrix from live canonical coverage.

`artifacts/family_summary.json` is now a concise post-seed-250 operational summary (30 ACTIVE, 1 server-evaluated, 29 authorized-human-review). The older detailed pre-activation snapshot is preserved as `family_summary_pre_activation_snapshot.json` so historical evidence is not silently discarded.

## 2. Untouched fresh-database audit/QR proof

Added `npm run verify:clean-runtime`. It:

1. provisions `phoenix_test_fresh` from migrations/seeds,
2. asserts the fresh audit ledger starts with zero events,
3. starts the API with one fixed `AUDIT_CHAIN_SECRET` for the entire run,
4. keeps strict regulatory seed hashes enabled,
5. runs the existing QR/certificate regression, which also verifies `/audit/integrity`,
6. tears the temporary database down, and
7. refuses to run if a packaged `scripts/repair_audit_chain.cjs` exists.

No audit-history repair utility is included in this release package.

## 3. Portable ZIP packaging

The final ZIP is generated with standard `/` archive path separators for Windows/Linux/macOS/CI portability. Runtime folders, `.env`, dependencies, build output, caches, and secrets are excluded.

## Verification note

Static/source checks and syntax checks were rerun after these edits in the ChatGPT working environment. PostgreSQL is not installed in that environment, so `verify:clean-runtime` was added for the final Windows/PostgreSQL execution rather than falsely claiming it ran here. The previous Gemini runtime results remain the source of evidence for the already-executed runtime suites.

## Final cleanup verification executed here

After the edits above, `npm run verify:static` passed completely, including source transpile, backend/frontend contract checks, auth and organization-scope checks, production-data integrity, regulatory source/SQL validation, 42-entry/30-family structural coverage, source hygiene, and the new report-consistency validator.

`node --check` also passed for the modified all-family, fresh-DB, clean-runtime, and report-consistency scripts.
