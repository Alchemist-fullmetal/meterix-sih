# Phoenix Regulatory DB v0.2 — Structured Coverage

## What v0.2 means

This package moves the Legal Metrology source set beyond a catalogue-only database.

- **42 base schedule/catalogue entries** from the 2011 General Rules are represented.
- **All 25 direct base measure/weighing/measuring families** have structured SQL representation.
- **Five amendment-added instrument families** (radar, gas meters, moisture meters, evidential breath analyser, continuous electrical thermometer) are also represented.
- **30 direct instrument/measure families total** therefore have parameter/requirement/test/officer-plan data in the package.
- The 14 reference/secondary/working-standard catalogue entries and three Ninth Schedule calibration procedures also have structured representation.

## Activation policy

Structured is not the same thing as legally executable. A rule pack must pass source review, technical/metrology review, and evaluator tests before it can become `ACTIVE`. v0.2 intentionally does not bulk-promote newly extracted families to `ACTIVE`.

## Numeric depth

The package contains machine-readable numerical rule matrices for NAWI plus expanded rules for tapes, chains, measures, beam/counter scales, rail/road WIM, filling/totalizing instruments, water meters, liquid systems, taximeters, gas meters, evidential breath analysers, continuous electrical thermometers and selected amendment-linked requirements.

Complex families whose source contains large type-approval/environmental annexes are still marked for authority/technical review even where core MPE data has been structured.
