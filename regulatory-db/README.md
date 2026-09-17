# Phoenix Regulatory Database v0.2

Structured PostgreSQL representation of the Legal Metrology (General) Rules source family used by Phoenix.

## Scope

v0.2 contains the 42-entry base schedule catalogue, deeply structured data for all 25 direct base measure/weighing/measuring families, five amendment-added instrument families, standards/reference records, calibration procedures, verification-period rules, source/version provenance, tests, parameters and machine-readable metrological criteria.

The mature reference implementation remains **NAWI**. Other families are structurally ready for dynamic Officer UI generation and contain growing numerical matrices, but they are deliberately **not automatically ACTIVE** until source/technical review and evaluator tests are complete.

## Load

With PostgreSQL/psql available:

```bash
psql "$DATABASE_URL" -f build_all.sql
```

Windows: run `LOAD_DATABASE.bat` after setting `DATABASE_URL`.

## Validate without PostgreSQL

```bash
python tests/validate_source_data.py
python tests/validate_v02_coverage.py
python tests/static_sql_check.py
```

or double-click `TEST_DATA.bat`.

## Important files

- `build_all.sql` — ordered PostgreSQL loader
- `migrations/005_structured_extraction.sql` — detailed extraction schema
- `migrations/006_special_periods_and_provenance.sql` — special period/provenance schema
- `seed/160_base_instrument_rulepacks.sql` — 24 non-NAWI base direct families
- `seed/165_numeric_rule_matrices.sql` — detailed numeric matrices
- `seed/170_amendment_instrument_rulepacks.sql` — amendment-added instrument families
- `seed/177_verified_quantitative_expansion.sql` — gas/EBA/CET/taximeter quantitative expansion
- `source_data/direct_instrument_coverage_v02.csv` — direct-family coverage report
- `source_data/source_manifest_v02.json` — canonical source index

## Safety of regulatory execution

`STRUCTURED`/`NUMERIC_STRUCTURED` data is suitable for review, UI generation and testing. Only a reviewed and explicitly activated rule pack should control statutory PASS/FAIL decisions.
