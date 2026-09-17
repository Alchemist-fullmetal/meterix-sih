# Merge plan into Phoenix (later, after UI work stabilizes)

This package is intentionally standalone for now.

When the Phoenix UI is frozen, merge by:

1. Add these migrations after Phoenix's existing migrations.
2. Keep `rule_profiles` temporarily as a compatibility/cache table.
3. Introduce `RegulatoryRepository` in the NestJS API.
4. Resolve rule packs from `instrument_types -> rule_packs` instead of JSON files.
5. Generate Officer inspection sections from `test_definitions` and `test_input_definitions`.
6. Resolve server-side MPE from `tolerance_rules`.
7. Freeze the selected rule-pack version and source references into `inspections.rule_snapshot_json`.
8. Certificate issuance continues to use the frozen inspection snapshot, not the latest active rule pack.
9. Only rule packs with `status='ACTIVE'` may be used for real evaluation. `DRAFT` / `STRUCTURED` / `REVIEWED` remain non-executable until explicitly activated.

Do not delete the CSV/JSON source artifacts during the first merge. Keep them as import fixtures/provenance until PostgreSQL parity tests pass.
