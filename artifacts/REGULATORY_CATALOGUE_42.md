# Legal Metrology (General) Rules, 2011 — Statutory 42-Entry Catalogue Matrix

## Executive Summary

- **Statutory Source**: Legal Metrology (General) Rules, 2011 (LMGR 2011), Schedules I through IX.
- **Total Statutory Entries**: **42 entries**.
- **Direct Inspectable Commercial Families from LMGR 2011**: **25 families** (Schedules VI, VII, VIII).
- **Reference / Secondary / Working Standards & Balances**: **14 entries** (Schedules I, II, III, IV, V).
- **Calibration Procedures**: **3 entries** (Schedule IX: Vehicle Tanks, Vertical Tanks, Capacity Tables).
- **Subsequent Amendment Additions (2025–2026)**: **5 modern commercial families** (Radar Speed, Gas Meters, Moisture Meters, Evidential Breath Analysers, Continuous Electrical Thermometers).
- **Total Commercial Families in Meterix Registry**: **30 families** (25 base + 5 amendments).
- **Operational SQL Status**: All 30 direct inspectable families are promoted to `ACTIVE` by reconciliation seed `250_activate_operational_rulepacks_20260917.sql`; 1 remains server-evaluated and 29 require authorized human review. Non-instrument standards/procedures are not promoted.
- **Evaluation Architecture**:
  - **Automatic Evaluator**: 1 family (`NAWI` algorithmic MPE evaluator).
  - **Authorized Human Review**: 29 families (structured officer tests + authorized regulatory decision).

## Schedule Distribution

| Schedule | Title / Domain | Entries | Commercial Inspectable | Type of Items |
|---|---|---|---|---|
| First Schedule | Reference Standards | 2 | 0 | Weights & Metre Bar |
| Second Schedule | Secondary Standards | 3 | 0 | Weights, Metre Bar & Capacity Measures |
| Third Schedule | Working Standards | 3 | 0 | Weights, Metre Bar & Capacity Measures |
| Fourth Schedule | Standard Balances | 3 | 0 | Reference, Secondary & Working Balances |
| Fifth Schedule | Commercial Weights | 3 | 0 | Non-carat, Carat & High-capacity test weights |
| Sixth Schedule | Measures | 9 | 9 | Liquid capacity, Dispensing, Liquor, Tapes, Chains |
| Seventh Schedule | Weighing Instruments | 7 | 7 | NAWI, Beam scales, Counter, Hopper, Rail, Axle |
| Eighth Schedule | Measuring Instruments | 9 | 9 | Volumetric, Bulk, Water, Liquids, Clinical, Taximeter, CNG |
| Ninth Schedule | Calibration Procedures | 3 | 0 | Vehicle tanks, Vertical oil tanks & Capacity tables |
| **Total** | **Base LMGR 2011 Catalogue** | **42** | **25** | **Statutory Base Dataset** |

## Complete 42-Item Catalogue Matrix

| # | ID | Code | Instrument / Measure Name | Schedule | Kind | Direct Family | Pack Code | Evaluation Architecture |
|---|---|---|---|---|---|---|---|---|
| 1 | `CAT_8_1` | `VOLUMETRIC_CONTAINER_FILLING` | Volumetric Container Filling Machines | Eighth Schedule | MEASURING_INSTRUMENT | Yes | `LMGR_VOLUMETRIC_CONTAINER_FILLING` | Authorized Human Review (Officer Observed) |
| 2 | `CAT_8_2` | `BULK_METERS` | Bulk Meters | Eighth Schedule | MEASURING_INSTRUMENT | Yes | `LMGR_BULK_METERS` | Authorized Human Review (Officer Observed) |
| 3 | `CAT_8_3` | `WATER_METERS` | Water Meters | Eighth Schedule | MEASURING_INSTRUMENT | Yes | `LMGR_WATER_METERS` | Authorized Human Review (Officer Observed) |
| 4 | `CAT_8_4` | `LIQUIDS_OTHER_THAN_WATER` | Measuring Systems for Liquids Other than Water | Eighth Schedule | MEASURING_INSTRUMENT | Yes | `LMGR_LIQUIDS_OTHER_THAN_WATER` | Authorized Human Review (Officer Observed) |
| 5 | `CAT_8_9` | `CNG_MEASURING_SYSTEM` | Compressed Gaseous Fuel (CNG) Measuring Systems for Vehicles | Eighth Schedule | MEASURING_INSTRUMENT | Yes | `LMGR_CNG_MEASURING_SYSTEM` | Authorized Human Review (Officer Observed) |
| 6 | `CAT_8_5` | `VOLUMETRIC_CONTAINER_LIQUID_DEVICE` | Volumetric Container Type Liquid Measuring Device | Eighth Schedule | MEASURING_INSTRUMENT | Yes | `LMGR_VOLUMETRIC_CONTAINER_LIQUID_DEVICE` | Authorized Human Review (Officer Observed) |
| 7 | `CAT_8_6` | `CLINICAL_THERMOMETER` | Clinical Thermometer | Eighth Schedule | MEASURING_INSTRUMENT | Yes | `LMGR_CLINICAL_THERMOMETER` | Authorized Human Review (Officer Observed) |
| 8 | `CAT_8_7` | `SPHYGMOMANOMETER` | Manometers for Measuring Arterial Blood Pressure (Sphygmomanometers) | Eighth Schedule | MEASURING_INSTRUMENT | Yes | `LMGR_SPHYGMOMANOMETER` | Authorized Human Review (Officer Observed) |
| 9 | `CAT_8_8` | `TAXIMETER` | Taximeter | Eighth Schedule | MEASURING_INSTRUMENT | Yes | `LMGR_TAXIMETER` | Authorized Human Review (Officer Observed) |
| 10 | `CAT_5_1` | `WEIGHTS_OTHER_THAN_CARAT` | Weights (Other than Carat Weights) | Fifth Schedule | WEIGHT_STANDARD | No | — | Standards / Lab Cal |
| 11 | `CAT_5_2` | `CARAT_WEIGHTS` | Carat Weights | Fifth Schedule | WEIGHT_STANDARD | No | — | Standards / Lab Cal |
| 12 | `CAT_5_3` | `HIGH_CAPACITY_TEST_WEIGHTS` | Standard Weights for Testing High Capacity Weighing Machines | Fifth Schedule | WEIGHT_STANDARD | No | — | Standards / Lab Cal |
| 13 | `CAT_1_1` | `REF_STANDARD_WEIGHTS` | Reference Standard Weights | First Schedule | REFERENCE_STANDARD | No | — | Standards / Lab Cal |
| 14 | `CAT_1_2` | `REF_STANDARD_METRE_BAR` | Reference Standard Metre Bar | First Schedule | REFERENCE_STANDARD | No | — | Standards / Lab Cal |
| 15 | `CAT_4_1` | `REFERENCE_STANDARD_BALANCES` | Reference Standard Balances | Fourth Schedule | STANDARD_BALANCE | No | — | Standards / Lab Cal |
| 16 | `CAT_4_2` | `SECONDARY_STANDARD_BALANCES` | Secondary Standard Balances | Fourth Schedule | STANDARD_BALANCE | No | — | Standards / Lab Cal |
| 17 | `CAT_4_3` | `WORKING_STANDARD_BALANCES` | Working Standard Balances | Fourth Schedule | STANDARD_BALANCE | No | — | Standards / Lab Cal |
| 18 | `CAT_9_1` | `CAL_VEHICLE_TANKS` | Calibration of Vehicle Tanks for Petroleum Products and Other Liquids | Ninth Schedule | CALIBRATION_PROCEDURE | No | — | Standards / Lab Cal |
| 19 | `CAT_9_2` | `CAL_VERTICAL_OIL_TANKS` | Method for Calibration of Vertical Oil Storage Tanks | Ninth Schedule | CALIBRATION_PROCEDURE | No | — | Standards / Lab Cal |
| 20 | `CAT_9_3` | `CAPACITY_TABLE_VERTICAL_TANKS` | Method for Computation of Capacity Tables for Vertical Oil Storage Tanks | Ninth Schedule | CALIBRATION_PROCEDURE | No | — | Standards / Lab Cal |
| 21 | `CAT_2_1` | `SECONDARY_STANDARD_WEIGHTS` | Secondary Standard Weights | Second Schedule | SECONDARY_STANDARD | No | — | Standards / Lab Cal |
| 22 | `CAT_2_2` | `SECONDARY_STANDARD_METRE_BAR` | Secondary Standard Metre Bar | Second Schedule | SECONDARY_STANDARD | No | — | Standards / Lab Cal |
| 23 | `CAT_2_3` | `SECONDARY_STANDARD_CAPACITY` | Secondary Standard Capacity Measures | Second Schedule | SECONDARY_STANDARD | No | — | Standards / Lab Cal |
| 24 | `CAT_7_A` | `NAWI` | Non-Automatic Weighing Instruments | Seventh Schedule | WEIGHING_INSTRUMENT | Yes | `LMGR2011_NAWI` | **Automatic Algorithmic (MPE Engine)** |
| 25 | `CAT_7_B1` | `BEAM_SCALES` | Beam Scales | Seventh Schedule | WEIGHING_INSTRUMENT | Yes | `LMGR_BEAM_SCALES` | Authorized Human Review (Officer Observed) |
| 26 | `CAT_7_B2` | `COUNTER_MACHINES` | Counter Machines | Seventh Schedule | WEIGHING_INSTRUMENT | Yes | `LMGR_COUNTER_MACHINES` | Authorized Human Review (Officer Observed) |
| 27 | `CAT_7_C` | `AUTOMATIC_RAIL_WEIGHBRIDGE` | Automatic Rail Weighbridge | Seventh Schedule | WEIGHING_INSTRUMENT | Yes | `LMGR_AUTOMATIC_RAIL_WEIGHBRIDGE` | Authorized Human Review (Officer Observed) |
| 28 | `CAT_7_D` | `AUTOMATIC_GRAVIMETRIC_FILLING` | Automatic Gravimetric Filling Instruments | Seventh Schedule | WEIGHING_INSTRUMENT | Yes | `LMGR_AUTOMATIC_GRAVIMETRIC_FILLING` | Authorized Human Review (Officer Observed) |
| 29 | `CAT_7_E` | `TOTALIZING_HOPPER_WEIGHERS` | Discontinuous Totalizing Automatic Weighing Instruments (Totalizing Hopper Weighers) | Seventh Schedule | WEIGHING_INSTRUMENT | Yes | `LMGR_TOTALIZING_HOPPER_WEIGHERS` | Authorized Human Review (Officer Observed) |
| 30 | `CAT_7_F` | `ROAD_VEHICLE_IN_MOTION` | Automatic Instruments for Weighing Road Vehicles in Motion and Measuring Axle Loads | Seventh Schedule | WEIGHING_INSTRUMENT | Yes | `LMGR_ROAD_VEHICLE_IN_MOTION` | Authorized Human Review (Officer Observed) |
| 31 | `CAT_6_1` | `LIQUID_CAPACITY_MEASURES` | Liquid Capacity Measures | Sixth Schedule | MEASURE | Yes | `LMGR_LIQUID_CAPACITY_MEASURES` | Authorized Human Review (Officer Observed) |
| 32 | `CAT_6_2` | `DISPENSING_MEASURES` | Dispensing Measures | Sixth Schedule | MEASURE | Yes | `LMGR_DISPENSING_MEASURES` | Authorized Human Review (Officer Observed) |
| 33 | `CAT_6_3` | `LIQUOR_MEASURES` | Liquor Measures | Sixth Schedule | MEASURE | Yes | `LMGR_LIQUOR_MEASURES` | Authorized Human Review (Officer Observed) |
| 34 | `CAT_6_4` | `LENGTH_MEASURES_NON_FLEXIBLE` | Length Measures (Non-Flexible) | Sixth Schedule | MEASURE | Yes | `LMGR_LENGTH_MEASURES_NON_FLEXIBLE` | Authorized Human Review (Officer Observed) |
| 35 | `CAT_6_9` | `OIL_QUANTITY_TAPES` | Tapes for Use in Measurement of Oil Quantities | Sixth Schedule | MEASURE | Yes | `LMGR_OIL_QUANTITY_TAPES` | Authorized Human Review (Officer Observed) |
| 36 | `CAT_6_5` | `FOLDING_SCALES` | Folding Scales | Sixth Schedule | MEASURE | Yes | `LMGR_FOLDING_SCALES` | Authorized Human Review (Officer Observed) |
| 37 | `CAT_6_6` | `FABRIC_PLASTIC_TAPES` | Fabric or Plastic Tape Measures | Sixth Schedule | MEASURE | Yes | `LMGR_FABRIC_PLASTIC_TAPES` | Authorized Human Review (Officer Observed) |
| 38 | `CAT_6_7` | `STEEL_TAPE_MEASURES` | Steel Tape Measures | Sixth Schedule | MEASURE | Yes | `LMGR_STEEL_TAPE_MEASURES` | Authorized Human Review (Officer Observed) |
| 39 | `CAT_6_8` | `SURVEYING_CHAINS` | Surveying Chains | Sixth Schedule | MEASURE | Yes | `LMGR_SURVEYING_CHAINS` | Authorized Human Review (Officer Observed) |
| 40 | `CAT_3_1` | `WORKING_STANDARD_WEIGHTS` | Working Standard Weights | Third Schedule | WORKING_STANDARD | No | — | Standards / Lab Cal |
| 41 | `CAT_3_2` | `WORKING_STANDARD_METRE_BAR` | Working Standard Metre Bar | Third Schedule | WORKING_STANDARD | No | — | Standards / Lab Cal |
| 42 | `CAT_3_3` | `WORKING_STANDARD_CAPACITY` | Working Standard Capacity Measures | Third Schedule | WORKING_STANDARD | No | — | Standards / Lab Cal |

## Modern Amendment Families (Expanding Commercial Registry to 30 Direct Families)

The following 5 modern families were introduced via Ministry Amendments (2025–2026) and bring total direct inspectable families to 30:

1. `RADAR_SPEED` — Radar Equipment for Measuring Speed of Vehicles (Eighth Schedule Amendment)
2. `GAS_METERS` — Gas Meters (Eighth Schedule Amendment)
3. `MOISTURE_METERS` — Moisture Meters for Cereal Grains and Oilseeds (Eighth Schedule Amendment)
4. `EVIDENTIAL_BREATH_ANALYSER` — Evidential Breath Analyser (Eighth Schedule Amendment)
5. `CONTINUOUS_ELECTRICAL_THERMOMETER` — Clinical Electrical Thermometers for Continuous Measurement (Eighth Schedule Amendment)

Combined total: **42 base statutory catalogue entries + 5 amendment families = 47 total regulatory items**, of which **30 are direct commercial families** (1 Automatic + 29 Authorized Human Review).
