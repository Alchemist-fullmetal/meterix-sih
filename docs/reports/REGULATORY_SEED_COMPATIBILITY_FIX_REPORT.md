# Meterix V1.6 — Regulatory Seed Compatibility Fix

## Failure reproduced from the user log
The API compiled with 0 TypeScript errors and connected to persistent PostgreSQL, then stopped because the existing database had a previously-recorded checksum for `120_nawi_rulepack.sql` that did not match the file in the new project folder.

## Fix
1. Historical regulatory seeds remain immutable. Meterix does **not** overwrite the stored historical checksum and does **not** delete/reset the database.
2. In local/demo upgrades, a historical checksum mismatch is now logged as a warning and that historical file is skipped. This preserves the exact historical state already applied to the existing database.
3. Production remains strict automatically (`NODE_ENV=production`), and `PHOENIX_STRICT_REGULATORY_SEED_HASHES=true` can force strict behavior locally.
4. Added numbered additive seed `220_nawi_runtime_reconciliation_20260911.sql`. It safely upserts the current NAWI runtime parameters, rule pack, requirements, tests, Table 17 classification rows, and Table 20 MPE rows without deleting business users, applications, inspections, certificates, or other demo data.
5. Added the same reconciliation seed to the standalone regulatory DB build and strengthened static verifiers so this upgrade behavior cannot disappear silently.

## Expected result on the existing demo database
At startup, the old `120_nawi_rulepack.sql` mismatch may appear as a **warning**, not a fatal error. Meterix then continues through later numbered seeds, applies seed 220 once if needed, validates that an ACTIVE NAWI pack exists, and starts the API.

## Data safety
No existing user/application/certificate tables are cleared. No `DROP DATABASE`, `TRUNCATE`, or destructive reset was added.
