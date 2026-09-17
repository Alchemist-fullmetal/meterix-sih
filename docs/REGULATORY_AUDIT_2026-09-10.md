# Phoenix Regulatory Audit — 2026-09-10

## Scope

This audit compares Phoenix's regulatory database against the Department of Consumer Affairs Legal Metrology Act & Rules index, specifically the **Legal Metrology (General) Rules, 2011** source family and the corrigenda/amendments currently listed on that official page. The official page was last updated 2026-08-29 and lists 18 General Rules entries.

Phoenix does not store every Gazette page verbatim as an executable rule. It stores source metadata/provenance, normalized Rule/Schedule indexes, instrument/catalogue definitions, structured requirements/tests/numeric criteria, verification-period policy and explicit unresolved-source gaps. Only reviewed/active rule material may influence protected backend decisions.

## Audit result

The source index is normalized to all 18 listed General Rules entries. Rules 1–30 plus Rule 21A are represented as provisions, Schedules I–XIII are represented, amendment effects are queryable, and Rules 16, 21 and 21A remain historically traceable as omitted after the 2026 Third Amendment.

The 2026-09-10 completion pass also added a machine-readable **current Rule 27 policy layer** because the previous database had important lifecycle rules only in narrative source sections. It now represents verification scope, the internal-industry re-verification exemption, first-verification location rules, re-verification after repair/re-installation, current 24/60/12-month policy classes, gas-meter Rule 27A delegation, and the 2026 high-capacity weighing substitution method.

## Concrete defects found and fixed

| Finding | Previous state | 1.0.2 correction |
|---|---|---|
| 24-month catalogue periods | Stored against catalogue rows but API resolver joined only `instrument_type_id`, so some families could incorrectly fall through to 12 months | Resolver now matches both instrument type and its catalogue item and applies priority/specificity |
| Fuel dispenser period | A 24-month subtype row could be mistaken for the whole liquids-other-than-water family | Marked conditional/non-default and exposed as an alternative; explicit scope can select it |
| Storage tanks | Rule 27 60-month class absent from consolidated current data | Added explicit 60-month storage-tank policy and period row anchored to Ninth Schedule storage-tank calibration catalogue data |
| Tank lorry | Residual 12-month class existed only implicitly | Added explicit current tank-lorry period/policy record |
| Rule 27 applicability | 2021 amendment text existed only as source narrative | Added normalized `verification_obligation_rules` conditions/outcomes |
| 2026 high-capacity weighing amendment | Only high-level narrative mapping | Added structured 20%/one-fifth standard-weight rule after successful repeatability, linked to NAWI rule-pack details; automatic execution remains gated |
| 2026 continuous thermometer source | Canonical DoCA PDF URL absent from index record | Added official DoCA PDF URL |
| 2011 corrigendum metadata | Entry existed with no date | Added 2011-04-13 publication date cross-checked against India Code; exact delta/hash remains unresolved |
| Source completeness reporting | Counted sources/provisions/gaps only | Audit API now also reports verification-policy row counts and whether the 2026 high-capacity method is structured |

## Current database status for frontend integration

Frontend discovery is ready to use the backend for source lists, Rules/Schedules, instrument types, dynamic parameter definitions, officer plans, verification periods, Rule 27 policy and source-gap reporting. The frontend must not hardcode legal periods or decide PASS/FAIL itself.

The database deliberately distinguishes `STRUCTURED`/`REVIEWED` from `ACTIVE`/automatic-evaluator-ready. NAWI remains the mature automatic evaluator reference implementation; other instrument families can expose structured officer plans without falsely claiming authority-approved automatic legal evaluation.

## Remaining genuine source gaps

1. **2011 General Rules corrigendum:** official index entry and publication date are known, but the exact corrected text/notification metadata and verified source-file SHA-256 have not been captured. This remains blocking for claiming source-complete consolidation.
2. **2025 gas-meter corrigendum:** the official index confirms the corrigendum exists, but its exact legal delta and verified source-file SHA-256 remain unresolved. Automatic gas-meter evaluation therefore remains explicitly disabled.
3. **2026 Fourth Amendment primary Gazette artifact:** the official DoCA index confirms the amendment and official PIB material confirms the high-capacity 20% effect. The exact Gazette PDF binary/hash and exact Twelfth Schedule fee delta are not yet archived in this package. The 20% method is structured for display/review but not treated as a source-complete automatic legal evaluator.
4. **Full verbatim Schedule text:** Phoenix intentionally does not claim a paragraph-for-paragraph copy of every Gazette page. Instrument-specific numeric/executable coverage still varies and is exposed through rule-pack coverage flags.

## Frontend rule

Use `GET /api/regulatory/source-audit` as the source-completeness truth endpoint and `GET /api/regulatory/verification-policy` for current Rule 27 lifecycle policy. If a source gap is marked blocking, do not hide it or present the affected automatic evaluator as legally complete.
