# Phoenix Regulatory Database Coverage Report — 2026-09-10

## Executive result

Phoenix has been re-audited against the Department of Consumer Affairs Legal Metrology Act & Rules page for the **Legal Metrology (General) Rules, 2011** family. The current DoCA index lists 18 principal/corrigendum/amendment entries. Phoenix indexes all 18 and now contains normalized Rules/Schedules, 42 base schedule catalogue entries, 30 direct structured instrument/measure families, amendment mappings, numeric rule data, source provenance and current Rule 27 verification policy.

The audit found several important gaps in the previous 1.0.1 database. They were corrected in Backend 1.0.2, especially verification-period resolution and Rule 27 operational policy. This makes the regulatory API safer for the new frontend.

## Coverage summary

| Layer | Coverage after 1.0.2 | Notes |
|---|---:|---|
| DoCA General Rules source-index entries | 18 / 18 | Principal rules, corrigenda and listed amendments indexed |
| Rule provisions | 31 | Rules 1–30 plus historical Rule 21A; omitted rules remain traceable |
| Schedules | 13 / 13 | Schedules I–XIII indexed |
| Base schedule catalogue | 42 / 42 | Schedule/part catalogue rows, not 42 separate SQL tables |
| Base direct measure/instrument families | 25 | Includes NAWI and base Schedule VI–VIII families |
| Amendment-added structured families | 5 | Radar, gas meter, moisture meter, breath analyser, continuous electrical thermometer |
| Direct structured families | 30 | Officer-plan structure exists; automatic evaluator coverage varies |
| NAWI Table 17 | 6 rows | Executable classification data |
| NAWI Table 20 | 12 rows | Executable MPE data |
| Additional numeric matrix seed | 58 rows | Other families; review/activation flags still apply |
| Current Rule 27 policy | 13 machine-readable rules | Scope, exemption, location, triggers, periods, gas delegation, high-capacity method |

## Defects found in the previous database and corrected

### 1. Verification-period resolver could return the wrong period

Twenty-four-month rules for several categories were attached to `regulatory_catalog_items`, but the API resolver only joined `instrument_type_id`. As a result, a family such as a beam scale could fall through to the generic 12-month row even though a more specific current catalogue rule existed.

**Correction:** `verification_period_rules` now carries explicit priority/default/condition metadata. The API matches both direct instrument type and its linked catalogue item and selects the most specific current default.

### 2. Fuel-dispenser 24-month period was not safely scoped

The 2025 Seventh Amendment makes the 24-month rule apply to petrol/diesel fuel dispensers, not automatically every measuring system for liquids other than water.

**Correction:** `FUEL_DISPENSER_SUBTYPE` is now a conditional non-default period. The frontend may explicitly resolve this scope only when the registered subtype matches. The generic family retains its default residual rule.

### 3. Storage-tank 60-month rule was missing from the consolidated current data

**Correction:** a 60-month `STORAGE_TANK` period and current policy record are now stored, anchored to the Ninth Schedule storage-tank calibration catalogue entry.

### 4. Tank-lorry 12-month rule was only implicit

**Correction:** an explicit `TANK_LORRY` 12-month period/policy record is now stored and traceable to Rule 27.

### 5. 2021 Rule 27 operational rules were not machine-readable

The official 2021 amendment changes verification scope and first-verification location rules and adds the internal-industry re-verification exemption.

**Correction:** new `regulatory.verification_obligation_rules` stores machine-readable conditions/outcomes for transaction/protection scope, internal-industry exemption, manufacture/import vs installation location rules, eligible NAWI up to 50 kg, re-installation and repair triggers.

### 6. 2026 high-capacity weighing change was only narrative

The official government explanation states that for weighing instruments with Max of one tonne and above, after successful repeatability testing, the mandatory standard-weight quantity before substitution with constant loads is one-fifth (20%) of Max.

**Correction:** this is now represented as a current policy rule, NAWI requirement and metrological-limit record and linked to the 2026 amendment. It is deliberately **not** wired as an automatic legal evaluator while the primary Gazette artifact/hash remains unresolved.

### 7. Source metadata improvements

The official DoCA URL for the 2026 continuous electrical thermometer amendment is now stored. The 2011 General Rules corrigendum publication date is recorded as 2011-04-13 based on India Code, while its exact correction text and hash remain unresolved.

## New frontend-facing regulatory endpoints

`GET /api/regulatory/source-audit` — source completeness and blocking gaps.

`GET /api/regulatory/provisions` — normalized Rules/Schedules/history.

`GET /api/regulatory/verification-policy` — current Rule 27 applicability/location/re-verification/test-method policy.

`GET /api/regulatory/instrument-types` and `/:code` — dynamic instrument definitions.

`GET /api/regulatory/instrument-types/:code/verification-period?scope=...` — corrected default/specific period resolution with conditional alternatives.

`GET /api/regulatory/rule-packs/:code` and officer-plan routes — structured requirements/tests/limits/sources.

## What is safe to do next

The new frontend can now connect to the backend for authentication, instrument definitions, applications, Officer plans, Rule 27 lifecycle policy, source status and certificates. Do not duplicate regulatory period logic or PASS/FAIL calculations in React.

## Remaining genuine legal-source gaps

Phoenix still must not claim that every Gazette clause and every instrument evaluator is legally complete. Two unresolved corrigenda remain **blocking** for source-complete automatic evaluation: the 2011 General Rules corrigendum exact delta/hash and the 2025 gas-meter corrigendum exact delta/hash. The 2026 Fourth Amendment's high-capacity effect is structured from official government material, but the exact Gazette PDF/hash and fee-schedule delta remain non-blocking source gaps. These are exposed through `/api/regulatory/source-audit` so the UI and testing cannot silently hide them.
