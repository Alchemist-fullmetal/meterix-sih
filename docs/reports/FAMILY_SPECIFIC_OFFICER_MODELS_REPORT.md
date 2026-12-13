# Meterix V1.6 — Family-Specific Officer Measurement Models

## What changed

The non-NAWI Officer workflow no longer relies on the generic seed-260 pattern (`Reference / standard value`, `Observed / indicated value`) for quantitative tests.

A new immutable regulatory seed is applied after seed 260:

- `270_family_specific_officer_models_20260917.sql`

It replaces the generic quantitative input definitions for new/future frozen inspection plans with explicit per-family/per-test fields.

## Coverage

- 29 non-NAWI direct instrument families
- 98 quantitative tests
- 327 explicit measurement fields
- 0 generic seed-260 reference/observed labels retained in the final seed-270 model
- NAWI remains on its existing dedicated automatic MPE path

Examples include:

- Water meters: upstream/downstream pressure, flow rate, reference volume, meter volume, starting flow, water temperature.
- Gas meters: low/mid/high flow points, reference/meter volumes, WME evidence, pressure loss, repeatability, temperature, durability.
- Clinical/electrical thermometers: reference temperature, indicated temperature, stability readings, environment, response time, electrical influence.
- Sphygmomanometers: reference/display pressure, leakage hold, deflation rate evidence, rapid exhaust time, hysteresis, durability.
- Radar speed meters: reference speed, indicated speed, target distance, sensitivity/detection evidence, EMC influence.
- Taximeters: reference/indicated distance, time, expected/displayed fare, electrical influence.
- Beam/counter/automatic weighing systems: standard mass/load, indication, sensitivity, shift/eccentricity, static/in-motion results and influence tests.
- Length/capacity measures: reference and measured intervals/capacities, tension/temperature where relevant.

The complete 98-test matrix is in:

- `artifacts/FAMILY_SPECIFIC_OFFICER_MODEL_MATRIX.csv`
- `artifacts/FAMILY_SPECIFIC_OFFICER_MODEL_MATRIX.md`

## Important regulatory boundary

The SQL database contains the instrument catalogue, family-specific test definitions, source locators, structured parameters, many numerical matrices/tolerances, test steps and reviewed metrological criteria. It does **not** contain a fully machine-executable legal formula for every quantitative test in every family.

Therefore this change does not fabricate missing statutory formulas.

- Where a reviewed automatic evaluator/rule already exists, Meterix may determine PASS/FAIL automatically.
- NAWI retains its dedicated server evaluator.
- Other families now collect instrument-specific quantitative evidence and display the source-reviewed criteria, but tests without a reviewed machine-executable evaluator remain subject to authorized Officer/human determination.

This distinction is intentional and prevents generic measurement forms from being mistaken for legally complete automated evaluators.

## Calculation evidence

Input definitions now carry semantic roles through `constraints_json`. The Officer UI and API use the frozen test model to calculate evidence summaries such as:

- observed minus reference
- absolute difference
- percentage error where a non-zero reference exists
- repeatability/range spread
- offset versus reference-position difference
- before/after influence difference
- initial/final difference

These summaries are evidence. They do not override the displayed statutory criterion when no reviewed automatic evaluator exists.

## Frozen-plan behavior

Inspection plans are frozen when the inspection begins. Existing inspections frozen before seed 270 can continue to show their older seed-260 input model. Create a **new inspection after seed 270 is applied** to see the family-specific measurement fields.

## Verification

`npm run verify:family-specific-officer` verifies:

- all 29 non-NAWI families are represented
- all 98 quantitative tests have a seed-270 model
- at least 300 explicit input definitions are present (current: 327)
- generic seed-260 labels are not inserted by seed 270
- API and regulatory-db seed copies match
- API persists semantic measurement summaries
- Officer UI renders instrument-specific measurements

The complete static/regulatory verification suite passes in the packaged source environment. Live PostgreSQL seed execution, typecheck and production build should still be rerun on Windows because the repository intentionally includes a Windows-only embedded PostgreSQL dependency.
