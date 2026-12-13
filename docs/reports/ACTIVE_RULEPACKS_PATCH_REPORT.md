# Meterix V1.6 — ACTIVE Operational Rule-Pack Patch

This patch is intentionally narrow. It starts from `Meterix_Fullstack_V1_6_RELEASE_CANDIDATE` and adds a new immutable reconciliation seed rather than modifying historical seeds.

## Change

- Added `250_activate_operational_rulepacks_20260917.sql` in both regulatory seed locations.
- Added seed 250 to the API seed loader and standalone `regulatory-db/build_all.sql`.
- `ACTIVE` now means the direct family is operational in the Meterix Officer inspection lifecycle.
- Automatic evaluation remains independently controlled by `rule_pack_coverage.server_evaluator_ready`.
- Expected release state after seed 250: **30 ACTIVE direct families = 1 server-evaluated + 29 authorized-human-review**.
- Non-instrument catalogue entries (standards, balances, weights-only entries, calibration procedures) are not promoted.
- Updated fresh/upgrade DB verifiers to require 30 ACTIVE / 0 STRUCTURED operational packs and 21 total applied seeds after upgrade.
- Added `npm run verify:active-packs` for direct PostgreSQL proof.
- Admin Regulatory Library now labels the operational-pack KPI as `SQL status ACTIVE`.

## Integrity constraints intentionally preserved

The patch does **not** modify `legal_status`, `requires_authority_review`, `server_evaluator_ready`, evaluator formulas, or historical seeds 100–240. Human-review packs therefore become operationally ACTIVE without being misrepresented as automatically evaluated or authority-approved.

## Final live verification required

Run on Windows/PostgreSQL before calling the build final:

1. `npm run verify:db-fresh`
2. `npm run verify:db-upgrade`
3. `npm run verify:active-packs`
4. `npm run verify:all-families`
5. `npm run verify:negative-tests`
6. `npm run verify:qr-regression`
7. `npm run verify:release`

Then query `regulatory.rule_packs`, `regulatory.rule_pack_coverage`, and `regulatory.instrument_types` to confirm the 30/1/29 split.
