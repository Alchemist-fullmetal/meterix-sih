# Meterix V1.6 — Quantitative Officer Test Expansion

This build adds source-linked quantitative capture to the 29 non-NAWI operational families without pretending that they all have a dedicated automatic statutory evaluator.

## What changed

- Added immutable seed `260_quantitative_officer_inputs_20260917.sql` in both regulatory seed locations.
- Every non-NAWI **non-checklist** test now receives structured numeric Officer input fields (reference/observed, repeatability readings, eccentricity readings, leakage readings, etc., based on its existing test type).
- The frozen Officer plan now embeds the existing source-reviewed `metrological_limit_rules` and `tolerance_rules` beside each test.
- Officer UI now shows the actual source-reviewed acceptance criterion/condition/limit/source locator on the test card.
- Officer UI calculates a measurement summary (difference, absolute difference, percent error, repeatability spread where applicable) before save.
- The API persists that derived measurement summary in `evaluation_json` as evidence.
- Non-NAWI final legal decisions remain **AUTHORIZED_HUMAN_REVIEW** unless a reviewed automatic evaluator exists. No new statutory limit has been invented by this patch.

## Important scope

This closes the previous “generic PASS/FAIL-only test card” gap. It does **not** claim NAWI-style automatic legal adjudication for all families. Where the source data contains piecewise/class/flow-dependent limits, the Officer sees those exact criteria and records the quantitative measurements used for the authorized decision.
