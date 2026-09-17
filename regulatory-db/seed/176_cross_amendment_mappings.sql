BEGIN;

-- Amendment-specific source sections used to make provenance explicit for affected base families.
INSERT INTO regulatory_sections(id,document_id,schedule_no,heading,part,rule_number,title,raw_text,source_locator,extraction_status) VALUES
('SEC_AMD_2016_ROAD','LMGR_AMD_2016_ROAD','Seventh Schedule','Heading F',NULL,NULL,'Road-vehicle in-motion weighing amendment','Adds/updates the specification for automatic instruments weighing road vehicles in motion and measuring axle loads.','2016 amendment > Seventh Schedule > Heading F','STRUCTURED'),
('SEC_AMD_2021_R27','LMGR_AMD_2021',NULL,NULL,NULL,'27','Periodical verification amendment','Updates Rule 27 verification/re-verification location provisions.','2021 amendment > Rule 27','REVIEWED'),
('SEC_AMD_2021_TAPES','LMGR_AMD_2021','Sixth Schedule',NULL,'Parts VI-VII',NULL,'Tape-measure amendment','Updates nominal-length provisions for applicable tape measures.','2021 amendment > Sixth Schedule > Parts VI/VII','REVIEWED'),
('SEC_AMD_SPHYG_2025','LMGR_AMD_2025_3_SPHYG','Eighth Schedule',NULL,'Part VII',NULL,'Sphygmomanometer amendment 2025','Updates the arterial blood-pressure measuring instrument specification.','2025 Third Amendment > Eighth Schedule > Part VII','STRUCTURED'),
('SEC_AMD_SPHYG_2026','LMGR_AMD_2026_1','Eighth Schedule',NULL,'Part VII-A',NULL,'Non-invasive non-automated sphygmomanometer specification','Current amendment text provides detailed pressure indication, leakage, deflation, exhaust, hysteresis, durability and marking tests for the covered instrument type.','2026 Amendment > Eighth Schedule > Part VII-A','STRUCTURED'),
('SEC_AMD_THERMO_2025','LMGR_AMD_2025_5_THERMO','Eighth Schedule',NULL,'Part VI',NULL,'Clinical thermometer amendment 2025','Updates applicable clinical thermometer requirements.','2025 Fifth Amendment > Eighth Schedule > Part VI','STRUCTURED'),
('SEC_AMD_2026_4_WEIGHING','LMGR_AMD_2026_4','Seventh Schedule',NULL,NULL,NULL,'Weighing-instrument verification methodology amendment','Updates affected Seventh Schedule verification methodology.','2026 Fourth Amendment > Seventh Schedule','STRUCTURED')
ON CONFLICT (id) DO UPDATE SET raw_text=EXCLUDED.raw_text, source_locator=EXCLUDED.source_locator, extraction_status=EXCLUDED.extraction_status, updated_at=NOW();

INSERT INTO rule_pack_sources(rule_pack_id,document_id,source_section_id,source_role) VALUES
('RP_ROAD_VEHICLE_IN_MOTION_CURRENT','LMGR_AMD_2016_ROAD','SEC_AMD_2016_ROAD','AMENDMENT'),
('RP_FABRIC_PLASTIC_TAPES_CURRENT','LMGR_AMD_2021','SEC_AMD_2021_TAPES','AMENDMENT'),
('RP_STEEL_TAPE_MEASURES_CURRENT','LMGR_AMD_2021','SEC_AMD_2021_TAPES','AMENDMENT'),
('RP_SPHYGMOMANOMETER_CURRENT','LMGR_AMD_2025_3_SPHYG','SEC_AMD_SPHYG_2025','AMENDMENT'),
('RP_SPHYGMOMANOMETER_CURRENT','LMGR_AMD_2026_1','SEC_AMD_SPHYG_2026','AMENDMENT'),
('RP_CLINICAL_THERMOMETER_CURRENT','LMGR_AMD_2025_5_THERMO','SEC_AMD_THERMO_2025','AMENDMENT'),
('RP_BEAM_SCALES_CURRENT','LMGR_AMD_2026_4','SEC_AMD_2026_4_WEIGHING','AMENDMENT'),
('RP_COUNTER_MACHINES_CURRENT','LMGR_AMD_2026_4','SEC_AMD_2026_4_WEIGHING','AMENDMENT'),
('RP_AUTOMATIC_RAIL_WEIGHBRIDGE_CURRENT','LMGR_AMD_2026_4','SEC_AMD_2026_4_WEIGHING','AMENDMENT'),
('RP_AUTOMATIC_GRAVIMETRIC_FILLING_CURRENT','LMGR_AMD_2026_4','SEC_AMD_2026_4_WEIGHING','AMENDMENT'),
('RP_TOTALIZING_HOPPER_WEIGHERS_CURRENT','LMGR_AMD_2026_4','SEC_AMD_2026_4_WEIGHING','AMENDMENT'),
('RP_ROAD_VEHICLE_IN_MOTION_CURRENT','LMGR_AMD_2026_4','SEC_AMD_2026_4_WEIGHING','AMENDMENT')
ON CONFLICT DO NOTHING;

-- Specific 2026 sphygmomanometer criteria that are sufficiently explicit to structure.
INSERT INTO tolerance_rules(id,rule_pack_id,test_definition_id,code,bound_basis,mpe_expression,result_unit,verification_stage,source_section_id) VALUES
('TOL_SPHYG_PRESSURE_AMBIENT_2026','RP_SPHYGMOMANOMETER_CURRENT','TEST_SPHYGMOMANOMETER_PRESSURE_ERROR','PRESSURE_AMBIENT_2026','PRESSURE','At specified ambient verification conditions, cuff-pressure indication error shall be within ±0.4 kPa (±3 mmHg).','kPa','BOTH','SEC_AMD_SPHYG_2026'),
('TOL_SPHYG_LEAK_2026','RP_SPHYGMOMANOMETER_CURRENT','TEST_SPHYGMOMANOMETER_LEAKAGE','AIR_LEAK_2026','PRESSURE','Pressure drop shall not exceed 0.5 kPa per minute (4 mmHg/min) under the specified leakage test.','kPa','BOTH','SEC_AMD_SPHYG_2026'),
('TOL_SPHYG_DEFLATION_2026','RP_SPHYGMOMANOMETER_CURRENT','TEST_SPHYGMOMANOMETER_DEFLATION','DEFLATION_2026','PRESSURE','Deflation rate shall remain within 0.3 to 0.4 kPa/s (2 to 3 mmHg/s) under the specified test.','kPa','BOTH','SEC_AMD_SPHYG_2026'),
('TOL_SPHYG_EXHAUST_2026','RP_SPHYGMOMANOMETER_CURRENT','TEST_SPHYGMOMANOMETER_RAPID_EXHAUST','EXHAUST_2026','TIME','Rapid exhaust from 34.7 kPa to 2.0 kPa shall be completed within 10 seconds under the specified test.','s','BOTH','SEC_AMD_SPHYG_2026')
ON CONFLICT (rule_pack_id,code) DO UPDATE SET mpe_expression=EXCLUDED.mpe_expression,source_section_id=EXCLUDED.source_section_id;

COMMIT;
