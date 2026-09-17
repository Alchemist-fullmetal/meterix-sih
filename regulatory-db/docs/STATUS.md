# Current status — v0.1

Implemented now:
- normalized PostgreSQL schema for regulatory documents, sections, catalogue, parameters, rule packs, tests, tolerances, verification periods, standards, amendments, imports and reviews
- official base schedule catalogue: 42 schedule/part entries from Schedules I-IX
- 25 executable/inspectable measure/instrument types from Schedules VI-VIII catalogued
- Legal Metrology General Rules source registry plus currently known amendment titles from the official DoCA index
- NAWI parameter model
- NAWI Table 17 classification rows
- NAWI Table 20 MPE rows
- current Phoenix NAWI test-plan model
- Rule 27 mapping needed by the current NAWI prototype plus the 2025 beam-scale/counter-machine period change
- officer-facing database view
- source trace queries

Not yet claimed complete:
- full clause-by-clause extraction of every schedule item
- full amendment consolidation for every instrument family
- authority review/approval
- executable rule packs for all instrument types
- direct integration into the main Phoenix application

The safety rule is deliberate: only reviewed/active data should eventually drive server PASS/FAIL decisions.
