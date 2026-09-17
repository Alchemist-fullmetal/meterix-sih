SET LOCAL search_path TO regulatory, public;

INSERT INTO instrument_categories (id,code,name,description) VALUES
('CAT_STANDARD','STANDARD','Reference and working standards','Reference, secondary and working standards used in legal metrology.'),
('CAT_MEASURE','MEASURE','Measures','Physical measures specified by the General Rules.'),
('CAT_WEIGHING','WEIGHING','Weighing instruments','Weighing instruments governed principally by the Seventh Schedule.'),
('CAT_MEASURING','MEASURING','Measuring instruments','Measuring instruments governed principally by the Eighth Schedule.'),
('CAT_CALIBRATION','CALIBRATION','Calibration procedures','Calibration procedures specified by the Ninth Schedule.')
ON CONFLICT (id) DO NOTHING;

-- Base schedule catalogue from the Legal Metrology (General) Rules, 2011.
-- These 42 rows are schedule/part catalogue items; they are not all commercial instrument types.
INSERT INTO regulatory_catalog_items
(id,category_id,code,name,item_kind,schedule_no,heading,part,source_document_id,coverage_status)
VALUES
('CAT_1_1','CAT_STANDARD','REF_STANDARD_WEIGHTS','Reference Standard Weights','REFERENCE_STANDARD','First Schedule',NULL,'Part I','LMGR2011','CATALOGUED'),
('CAT_1_2','CAT_STANDARD','REF_STANDARD_METRE_BAR','Reference Standard Metre Bar','REFERENCE_STANDARD','First Schedule',NULL,'Part II','LMGR2011','CATALOGUED'),
('CAT_2_1','CAT_STANDARD','SECONDARY_STANDARD_WEIGHTS','Secondary Standard Weights','SECONDARY_STANDARD','Second Schedule',NULL,'Part I','LMGR2011','CATALOGUED'),
('CAT_2_2','CAT_STANDARD','SECONDARY_STANDARD_METRE_BAR','Secondary Standard Metre Bar','SECONDARY_STANDARD','Second Schedule',NULL,'Part II','LMGR2011','CATALOGUED'),
('CAT_2_3','CAT_STANDARD','SECONDARY_STANDARD_CAPACITY','Secondary Standard Capacity Measures','SECONDARY_STANDARD','Second Schedule',NULL,'Part III','LMGR2011','CATALOGUED'),
('CAT_3_1','CAT_STANDARD','WORKING_STANDARD_WEIGHTS','Working Standard Weights','WORKING_STANDARD','Third Schedule',NULL,'Part I','LMGR2011','CATALOGUED'),
('CAT_3_2','CAT_STANDARD','WORKING_STANDARD_METRE_BAR','Working Standard Metre Bar','WORKING_STANDARD','Third Schedule',NULL,'Part II','LMGR2011','CATALOGUED'),
('CAT_3_3','CAT_STANDARD','WORKING_STANDARD_CAPACITY','Working Standard Capacity Measures','WORKING_STANDARD','Third Schedule',NULL,'Part III','LMGR2011','CATALOGUED'),
('CAT_4_1','CAT_STANDARD','REFERENCE_STANDARD_BALANCES','Reference Standard Balances','STANDARD_BALANCE','Fourth Schedule',NULL,'Part I','LMGR2011','CATALOGUED'),
('CAT_4_2','CAT_STANDARD','SECONDARY_STANDARD_BALANCES','Secondary Standard Balances','STANDARD_BALANCE','Fourth Schedule',NULL,'Part II','LMGR2011','CATALOGUED'),
('CAT_4_3','CAT_STANDARD','WORKING_STANDARD_BALANCES','Working Standard Balances','STANDARD_BALANCE','Fourth Schedule',NULL,'Part III','LMGR2011','CATALOGUED'),
('CAT_5_1','CAT_STANDARD','WEIGHTS_OTHER_THAN_CARAT','Weights (Other than Carat Weights)','WEIGHT_STANDARD','Fifth Schedule',NULL,'Part I','LMGR2011','CATALOGUED'),
('CAT_5_2','CAT_STANDARD','CARAT_WEIGHTS','Carat Weights','WEIGHT_STANDARD','Fifth Schedule',NULL,'Part II','LMGR2011','CATALOGUED'),
('CAT_5_3','CAT_STANDARD','HIGH_CAPACITY_TEST_WEIGHTS','Standard Weights for Testing High Capacity Weighing Machines','WEIGHT_STANDARD','Fifth Schedule',NULL,'Part III','LMGR2011','CATALOGUED'),
('CAT_6_1','CAT_MEASURE','LIQUID_CAPACITY_MEASURES','Liquid Capacity Measures','MEASURE','Sixth Schedule',NULL,'Part I','LMGR2011','EXTRACTION_PENDING'),
('CAT_6_2','CAT_MEASURE','DISPENSING_MEASURES','Dispensing Measures','MEASURE','Sixth Schedule',NULL,'Part II','LMGR2011','EXTRACTION_PENDING'),
('CAT_6_3','CAT_MEASURE','LIQUOR_MEASURES','Liquor Measures','MEASURE','Sixth Schedule',NULL,'Part III','LMGR2011','EXTRACTION_PENDING'),
('CAT_6_4','CAT_MEASURE','LENGTH_MEASURES_NON_FLEXIBLE','Length Measures (Non-Flexible)','MEASURE','Sixth Schedule',NULL,'Part IV','LMGR2011','EXTRACTION_PENDING'),
('CAT_6_5','CAT_MEASURE','FOLDING_SCALES','Folding Scales','MEASURE','Sixth Schedule',NULL,'Part V','LMGR2011','EXTRACTION_PENDING'),
('CAT_6_6','CAT_MEASURE','FABRIC_PLASTIC_TAPES','Fabric or Plastic Tape Measures','MEASURE','Sixth Schedule',NULL,'Part VI','LMGR2011','EXTRACTION_PENDING'),
('CAT_6_7','CAT_MEASURE','STEEL_TAPE_MEASURES','Steel Tape Measures','MEASURE','Sixth Schedule',NULL,'Part VII','LMGR2011','EXTRACTION_PENDING'),
('CAT_6_8','CAT_MEASURE','SURVEYING_CHAINS','Surveying Chains','MEASURE','Sixth Schedule',NULL,'Part VIII','LMGR2011','EXTRACTION_PENDING'),
('CAT_6_9','CAT_MEASURE','OIL_QUANTITY_TAPES','Tapes for Use in Measurement of Oil Quantities','MEASURE','Sixth Schedule',NULL,'Part IX','LMGR2011','EXTRACTION_PENDING'),
('CAT_7_A','CAT_WEIGHING','NAWI','Non-Automatic Weighing Instruments','WEIGHING_INSTRUMENT','Seventh Schedule','Heading A',NULL,'LMGR2011','STRUCTURED'),
('CAT_7_B1','CAT_WEIGHING','BEAM_SCALES','Beam Scales','WEIGHING_INSTRUMENT','Seventh Schedule','Heading B','Part I','LMGR2011','EXTRACTION_PENDING'),
('CAT_7_B2','CAT_WEIGHING','COUNTER_MACHINES','Counter Machines','WEIGHING_INSTRUMENT','Seventh Schedule','Heading B','Part II','LMGR2011','EXTRACTION_PENDING'),
('CAT_7_C','CAT_WEIGHING','AUTOMATIC_RAIL_WEIGHBRIDGE','Automatic Rail Weighbridge','WEIGHING_INSTRUMENT','Seventh Schedule','Heading C',NULL,'LMGR2011','EXTRACTION_PENDING'),
('CAT_7_D','CAT_WEIGHING','AUTOMATIC_GRAVIMETRIC_FILLING','Automatic Gravimetric Filling Instruments','WEIGHING_INSTRUMENT','Seventh Schedule','Heading D',NULL,'LMGR2011','EXTRACTION_PENDING'),
('CAT_7_E','CAT_WEIGHING','TOTALIZING_HOPPER_WEIGHERS','Discontinuous Totalizing Automatic Weighing Instruments (Totalizing Hopper Weighers)','WEIGHING_INSTRUMENT','Seventh Schedule','Heading E',NULL,'LMGR2011','EXTRACTION_PENDING'),
('CAT_7_F','CAT_WEIGHING','ROAD_VEHICLE_IN_MOTION','Automatic Instruments for Weighing Road Vehicles in Motion and Measuring Axle Loads','WEIGHING_INSTRUMENT','Seventh Schedule','Heading F',NULL,'LMGR2011','EXTRACTION_PENDING'),
('CAT_8_1','CAT_MEASURING','VOLUMETRIC_CONTAINER_FILLING','Volumetric Container Filling Machines','MEASURING_INSTRUMENT','Eighth Schedule',NULL,'Part I','LMGR2011','EXTRACTION_PENDING'),
('CAT_8_2','CAT_MEASURING','BULK_METERS','Bulk Meters','MEASURING_INSTRUMENT','Eighth Schedule',NULL,'Part II','LMGR2011','EXTRACTION_PENDING'),
('CAT_8_3','CAT_MEASURING','WATER_METERS','Water Meters','MEASURING_INSTRUMENT','Eighth Schedule',NULL,'Part III','LMGR2011','EXTRACTION_PENDING'),
('CAT_8_4','CAT_MEASURING','LIQUIDS_OTHER_THAN_WATER','Measuring Systems for Liquids Other than Water','MEASURING_INSTRUMENT','Eighth Schedule',NULL,'Part IV','LMGR2011','EXTRACTION_PENDING'),
('CAT_8_5','CAT_MEASURING','VOLUMETRIC_CONTAINER_LIQUID_DEVICE','Volumetric Container Type Liquid Measuring Device','MEASURING_INSTRUMENT','Eighth Schedule',NULL,'Part V','LMGR2011','EXTRACTION_PENDING'),
('CAT_8_6','CAT_MEASURING','CLINICAL_THERMOMETER','Clinical Thermometer','MEASURING_INSTRUMENT','Eighth Schedule',NULL,'Part VI','LMGR2011','EXTRACTION_PENDING'),
('CAT_8_7','CAT_MEASURING','SPHYGMOMANOMETER','Manometers for Measuring Arterial Blood Pressure (Sphygmomanometers)','MEASURING_INSTRUMENT','Eighth Schedule',NULL,'Part VII','LMGR2011','EXTRACTION_PENDING'),
('CAT_8_8','CAT_MEASURING','TAXIMETER','Taximeter','MEASURING_INSTRUMENT','Eighth Schedule',NULL,'Part VIII','LMGR2011','EXTRACTION_PENDING'),
('CAT_8_9','CAT_MEASURING','CNG_MEASURING_SYSTEM','Compressed Gaseous Fuel (CNG) Measuring Systems for Vehicles','MEASURING_INSTRUMENT','Eighth Schedule',NULL,'Part IX','LMGR2011','EXTRACTION_PENDING'),
('CAT_9_1','CAT_CALIBRATION','CAL_VEHICLE_TANKS','Calibration of Vehicle Tanks for Petroleum Products and Other Liquids','CALIBRATION_PROCEDURE','Ninth Schedule',NULL,'Part I','LMGR2011','EXTRACTION_PENDING'),
('CAT_9_2','CAT_CALIBRATION','CAL_VERTICAL_OIL_TANKS','Method for Calibration of Vertical Oil Storage Tanks','CALIBRATION_PROCEDURE','Ninth Schedule',NULL,'Part II','LMGR2011','EXTRACTION_PENDING'),
('CAT_9_3','CAT_CALIBRATION','CAPACITY_TABLE_VERTICAL_TANKS','Method for Computation of Capacity Tables for Vertical Oil Storage Tanks','CALIBRATION_PROCEDURE','Ninth Schedule',NULL,'Part III','LMGR2011','EXTRACTION_PENDING')
ON CONFLICT (id) DO NOTHING;

-- Executable/inspectable instrument or measure types from Schedules VI-VIII.
INSERT INTO instrument_types (id,category_id,catalog_item_id,code,name,schedule_no,heading,part,regulatory_status)
SELECT 'TYPE_' || code,
       category_id,
       id,
       code,
       name,
       schedule_no,
       heading,
       part,
       CASE WHEN code='NAWI' THEN 'STRUCTURED' ELSE 'CATALOGUED' END
FROM regulatory_catalog_items
WHERE item_kind IN ('MEASURE','WEIGHING_INSTRUMENT','MEASURING_INSTRUMENT')
ON CONFLICT (id) DO NOTHING;
