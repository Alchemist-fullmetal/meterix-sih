BEGIN;

-- ---------------------------------------------------------------------------
-- TAXIMETER (Eighth Schedule Part VIII)
-- ---------------------------------------------------------------------------
INSERT INTO metrological_limit_rules
(id,rule_pack_id,test_definition_id,code,criterion,condition_json,limit_json,verification_stage,source_section_id,review_status,notes)
VALUES
('LIM_TAXI_INITIAL_DISTANCE','RP_TAXIMETER_CURRENT','TEST_TAXIMETER_DISTANCE','DIST_INITIAL',
 'Maximum dispersion during drive by distance for the initial distance',
 '{"segment":"INITIAL_DISTANCE"}'::jsonb,
 '{"mpe_percent":2,"special_if_initial_distance_below_m":1000,"special_absolute_m":20}'::jsonb,
 'BOTH','SEC_BASE_TAXIMETER','REVIEWED','For an initial distance below 1000 m the rule permits dispersion up to 20 m.'),
('LIM_TAXI_SUCCEEDING_DISTANCE','RP_TAXIMETER_CURRENT','TEST_TAXIMETER_DISTANCE','DIST_SUCCEEDING',
 'Maximum dispersion for distances succeeding the initial distance',
 '{"segment":"SUCCEEDING_DISTANCE"}'::jsonb,
 '{"mpe_percent":2}'::jsonb,
 'BOTH','SEC_BASE_TAXIMETER','REVIEWED',NULL)
ON CONFLICT (rule_pack_id,code) DO UPDATE SET criterion=EXCLUDED.criterion,condition_json=EXCLUDED.condition_json,limit_json=EXCLUDED.limit_json,source_section_id=EXCLUDED.source_section_id,review_status=EXCLUDED.review_status,notes=EXCLUDED.notes;

-- ---------------------------------------------------------------------------
-- GAS METERS (2025 Second Amendment, Eighth Schedule Part XI)
-- ---------------------------------------------------------------------------
-- Table 2: MPE by accuracy class and lower/upper flow zones.
INSERT INTO metrological_limit_rules
(id,rule_pack_id,test_definition_id,code,criterion,condition_json,limit_json,verification_stage,source_section_id,review_status,notes)
VALUES
('LIM_GAS_C05_LOWER','RP_GAS_METERS_CURRENT','TEST_GAS_METERS_ERROR_CURVE','CLASS_05_LOWER','Gas meter MPE, Qmin <= Q < Qt, class 0.5','{"accuracy_class":"0.5","flow_zone":"QMIN_TO_QT"}'::jsonb,'{"initial_verification_percent":1,"reverification_in_service_percent":2}'::jsonb,'BOTH','SEC_AMD_GAS_METERS','REVIEWED',NULL),
('LIM_GAS_C10_LOWER','RP_GAS_METERS_CURRENT','TEST_GAS_METERS_ERROR_CURVE','CLASS_10_LOWER','Gas meter MPE, Qmin <= Q < Qt, class 1','{"accuracy_class":"1","flow_zone":"QMIN_TO_QT"}'::jsonb,'{"initial_verification_percent":2,"reverification_in_service_percent":4}'::jsonb,'BOTH','SEC_AMD_GAS_METERS','REVIEWED',NULL),
('LIM_GAS_C15_LOWER','RP_GAS_METERS_CURRENT','TEST_GAS_METERS_ERROR_CURVE','CLASS_15_LOWER','Gas meter MPE, Qmin <= Q < Qt, class 1.5','{"accuracy_class":"1.5","flow_zone":"QMIN_TO_QT"}'::jsonb,'{"initial_verification_percent":3,"reverification_in_service_percent":6}'::jsonb,'BOTH','SEC_AMD_GAS_METERS','REVIEWED',NULL),
('LIM_GAS_C05_UPPER','RP_GAS_METERS_CURRENT','TEST_GAS_METERS_ERROR_CURVE','CLASS_05_UPPER','Gas meter MPE, Qt <= Q <= Qmax, class 0.5','{"accuracy_class":"0.5","flow_zone":"QT_TO_QMAX"}'::jsonb,'{"initial_verification_percent":0.5,"reverification_in_service_percent":1}'::jsonb,'BOTH','SEC_AMD_GAS_METERS','REVIEWED',NULL),
('LIM_GAS_C10_UPPER','RP_GAS_METERS_CURRENT','TEST_GAS_METERS_ERROR_CURVE','CLASS_10_UPPER','Gas meter MPE, Qt <= Q <= Qmax, class 1','{"accuracy_class":"1","flow_zone":"QT_TO_QMAX"}'::jsonb,'{"initial_verification_percent":1,"reverification_in_service_percent":2}'::jsonb,'BOTH','SEC_AMD_GAS_METERS','REVIEWED',NULL),
('LIM_GAS_C15_UPPER','RP_GAS_METERS_CURRENT','TEST_GAS_METERS_ERROR_CURVE','CLASS_15_UPPER','Gas meter MPE, Qt <= Q <= Qmax, class 1.5','{"accuracy_class":"1.5","flow_zone":"QT_TO_QMAX"}'::jsonb,'{"initial_verification_percent":1.5,"reverification_in_service_percent":3}'::jsonb,'BOTH','SEC_AMD_GAS_METERS','REVIEWED',NULL),
('LIM_GAS_WME_C05','RP_GAS_METERS_CURRENT','TEST_GAS_METERS_WME','WME_CLASS_05','Maximum permissible weighted mean error, class 0.5','{"accuracy_class":"0.5"}'::jsonb,'{"model_approval_initial_percent":0.2}'::jsonb,'VERIFICATION','SEC_AMD_GAS_METERS','REVIEWED',NULL),
('LIM_GAS_WME_C10','RP_GAS_METERS_CURRENT','TEST_GAS_METERS_WME','WME_CLASS_10','Maximum permissible weighted mean error, class 1','{"accuracy_class":"1"}'::jsonb,'{"model_approval_initial_percent":0.4}'::jsonb,'VERIFICATION','SEC_AMD_GAS_METERS','REVIEWED',NULL),
('LIM_GAS_WME_C15','RP_GAS_METERS_CURRENT','TEST_GAS_METERS_WME','WME_CLASS_15','Maximum permissible weighted mean error, class 1.5','{"accuracy_class":"1.5"}'::jsonb,'{"model_approval_initial_percent":0.6}'::jsonb,'VERIFICATION','SEC_AMD_GAS_METERS','REVIEWED',NULL),
('LIM_GAS_REPEATABILITY','RP_GAS_METERS_CURRENT','TEST_GAS_METERS_REPEATABILITY','REPEATABILITY_LIMIT','Repeatability of three consecutive errors at a flow rate','{}'::jsonb,'{"max_fraction_of_applicable_mpe":0.3333333333,"measurements":3}'::jsonb,'BOTH','SEC_AMD_GAS_METERS','REVIEWED',NULL)
ON CONFLICT (rule_pack_id,code) DO UPDATE SET criterion=EXCLUDED.criterion,condition_json=EXCLUDED.condition_json,limit_json=EXCLUDED.limit_json,source_section_id=EXCLUDED.source_section_id,review_status=EXCLUDED.review_status,notes=EXCLUDED.notes;

-- Rule 27A special re-verification periods (months). "Same as host meter" rows are
-- represented with host_meter_period = TRUE rather than inventing a number.
INSERT INTO regulatory_sections(id,document_id,rule_number,title,raw_text,source_locator,extraction_status)
VALUES ('SEC_AMD_GAS_R27A','LMGR_AMD_2025_2_GAS','27A','Special re-verification periods for meters','Rule 27A specifies initial and subsequent re-verification periods for gas-related meter/device types.','Rule 27A > Tables 1-3','REVIEWED')
ON CONFLICT (id) DO UPDATE SET extraction_status='REVIEWED',updated_at=NOW();

INSERT INTO special_reverification_period_rules
(id,source_document_id,instrument_type_id,family_code,meter_type,subtype,initial_period_months,subsequent_period_months,host_meter_period,effective_from,source_section_id,review_status,notes)
VALUES
('SP_GAS_DIAPHRAGM','LMGR_AMD_2025_2_GAS','TYPE_GAS_METERS','GAS_VOLUMETRIC','DIAPHRAGM','METER',84,60,FALSE,'2025-09-01','SEC_AMD_GAS_R27A','REVIEWED',NULL),
('SP_GAS_ROTARY','LMGR_AMD_2025_2_GAS','TYPE_GAS_METERS','GAS_VOLUMETRIC','ROTARY','PRESSURE_BODY',240,204,FALSE,'2025-09-01','SEC_AMD_GAS_R27A','REVIEWED',NULL),
('SP_GAS_TURBINE','LMGR_AMD_2025_2_GAS','TYPE_GAS_METERS','GAS_VOLUMETRIC','TURBINE','ALL',72,48,FALSE,'2025-09-01','SEC_AMD_GAS_R27A','REVIEWED',NULL),
('SP_GAS_ORIFICE','LMGR_AMD_2025_2_GAS','TYPE_GAS_METERS','GAS_VOLUMETRIC','ORIFICE','PLATE_FITTING_TUBES_FLOW_CONDITIONER',72,48,FALSE,'2025-09-01','SEC_AMD_GAS_R27A','REVIEWED',NULL),
('SP_GAS_ULTRASONIC','LMGR_AMD_2025_2_GAS','TYPE_GAS_METERS','GAS_VOLUMETRIC','ULTRASONIC','ULTRASONIC_GAS_METER',72,48,FALSE,'2025-09-01','SEC_AMD_GAS_R27A','REVIEWED',NULL),
('SP_GAS_FLUIDIC','LMGR_AMD_2025_2_GAS','TYPE_GAS_METERS','GAS_VOLUMETRIC','FLUIDIC_OSCILLATION','ALL',72,48,FALSE,'2025-09-01','SEC_AMD_GAS_R27A','REVIEWED',NULL),
('SP_GAS_VORTEX','LMGR_AMD_2025_2_GAS','TYPE_GAS_METERS','GAS_VOLUMETRIC','VORTEX','ALL',72,48,FALSE,'2025-09-01','SEC_AMD_GAS_R27A','REVIEWED',NULL),
('SP_GAS_CONE','LMGR_AMD_2025_2_GAS','TYPE_GAS_METERS','GAS_VOLUMETRIC','CONE_SHAPED','ALL',72,48,FALSE,'2025-09-01','SEC_AMD_GAS_R27A','REVIEWED',NULL),
('SP_GAS_CORIOLIS_NGV','LMGR_AMD_2025_2_GAS','TYPE_GAS_METERS','GAS_MASS_FLOW','CORIOLIS','NGV_DISPENSER_SYSTEM',12,12,FALSE,'2025-09-01','SEC_AMD_GAS_R27A','REVIEWED',NULL),
('SP_GAS_CORIOLIS_OTHER','LMGR_AMD_2025_2_GAS','TYPE_GAS_METERS','GAS_MASS_FLOW','CORIOLIS','ALL_OTHER',72,48,FALSE,'2025-09-01','SEC_AMD_GAS_R27A','REVIEWED',NULL),
('SP_GAS_THERMAL','LMGR_AMD_2025_2_GAS','TYPE_GAS_METERS','GAS_MASS_FLOW','THERMAL','ALL',72,48,FALSE,'2025-09-01','SEC_AMD_GAS_R27A','REVIEWED',NULL),
('SP_GAS_CHART_RECORDER','LMGR_AMD_2025_2_GAS','TYPE_GAS_METERS','GAS_CONVERSION_DEVICE','CHART_RECORDER','ALL',NULL,NULL,TRUE,'2025-09-01','SEC_AMD_GAS_R27A','REVIEWED','Initial and subsequent periods are the same as the host meter.'),
('SP_GAS_MECH_CONVERSION','LMGR_AMD_2025_2_GAS','TYPE_GAS_METERS','GAS_CONVERSION_DEVICE','MECHANICAL_VOLUME_CONVERSION','ROTARY_METER_MODULES',84,60,FALSE,'2025-09-01','SEC_AMD_GAS_R27A','REVIEWED',NULL),
('SP_GAS_ELECTRONIC_CONVERSION','LMGR_AMD_2025_2_GAS','TYPE_GAS_METERS','GAS_CONVERSION_DEVICE','ELECTRONIC_VOLUME_CONVERSION','ALL',84,60,FALSE,'2025-09-01','SEC_AMD_GAS_R27A','REVIEWED',NULL),
('SP_GAS_FLOW_COMPUTER','LMGR_AMD_2025_2_GAS','TYPE_GAS_METERS','GAS_CONVERSION_DEVICE','FLOW_COMPUTER','ALL',72,48,FALSE,'2025-09-01','SEC_AMD_GAS_R27A','REVIEWED',NULL)
ON CONFLICT (source_document_id,family_code,meter_type,subtype,effective_from) DO UPDATE SET initial_period_months=EXCLUDED.initial_period_months,subsequent_period_months=EXCLUDED.subsequent_period_months,host_meter_period=EXCLUDED.host_meter_period,review_status=EXCLUDED.review_status,notes=EXCLUDED.notes;

-- ---------------------------------------------------------------------------
-- EVIDENTIAL BREATH ANALYSER (G.S.R. 875(E), Part XIII)
-- ---------------------------------------------------------------------------
INSERT INTO metrological_limit_rules
(id,rule_pack_id,test_definition_id,code,criterion,condition_json,limit_json,verification_stage,source_section_id,review_status,notes)
VALUES
('LIM_EBA_MPE_LOW','RP_EVIDENTIAL_BREATH_ANALYSER_CURRENT','TEST_EVIDENTIAL_BREATH_ANALYSER_ACCURACY','MPE_0_0400','MPE for reference alcohol concentration 0.000 to 0.400 mg/L','{"beta_mg_L":{"gte":0,"lte":0.4}}'::jsonb,'{"initial_verification_abs_mg_L":0.020,"reverification_in_service_abs_mg_L":0.030}'::jsonb,'BOTH','SEC_AMD_EVIDENTIAL_BREATH_ANALYSER','REVIEWED',NULL),
('LIM_EBA_MPE_MID','RP_EVIDENTIAL_BREATH_ANALYSER_CURRENT','TEST_EVIDENTIAL_BREATH_ANALYSER_ACCURACY','MPE_0400_2000','MPE for reference alcohol concentration above 0.400 to 2.000 mg/L','{"beta_mg_L":{"gt":0.4,"lte":2.0}}'::jsonb,'{"initial_verification_percent_of_beta":5,"reverification_in_service_percent_of_beta":7.5}'::jsonb,'BOTH','SEC_AMD_EVIDENTIAL_BREATH_ANALYSER','REVIEWED',NULL),
('LIM_EBA_MPE_HIGH','RP_EVIDENTIAL_BREATH_ANALYSER_CURRENT','TEST_EVIDENTIAL_BREATH_ANALYSER_ACCURACY','MPE_GT_2000','MPE for enlarged measuring range above 2.000 mg/L','{"beta_mg_L":{"gt":2.0}}'::jsonb,'{"initial_formula":"beta/2 - 0.9 mg/L","reverification_formula":"3*beta/4 - 1.35 mg/L"}'::jsonb,'BOTH','SEC_AMD_EVIDENTIAL_BREATH_ANALYSER','REVIEWED','Only applicable where the upper measuring range exceeds 2.000 mg/L.'),
('LIM_EBA_REPEATABILITY','RP_EVIDENTIAL_BREATH_ANALYSER_CURRENT','TEST_EVIDENTIAL_BREATH_ANALYSER_REPEATABILITY','REPEATABILITY','Repeatability standard deviation','{}'::jsonb,'{"max_fraction_of_applicable_mpe":0.3333333333}'::jsonb,'BOTH','SEC_AMD_EVIDENTIAL_BREATH_ANALYSER','REVIEWED',NULL),
('LIM_EBA_ZERO_DRIFT','RP_EVIDENTIAL_BREATH_ANALYSER_CURRENT','TEST_EVIDENTIAL_BREATH_ANALYSER_ZERO','ZERO_DRIFT','Absolute zero drift over four hours','{"duration_hours":4}'::jsonb,'{"max_abs_mg_L":0.010}'::jsonb,'BOTH','SEC_AMD_EVIDENTIAL_BREATH_ANALYSER','REVIEWED',NULL),
('LIM_EBA_SHORT_DRIFT','RP_EVIDENTIAL_BREATH_ANALYSER_CURRENT','TEST_EVIDENTIAL_BREATH_ANALYSER_ZERO','SHORT_TERM_DRIFT','Short-term drift at 0.40 mg/L over four hours','{"reference_mg_L":0.40,"duration_hours":4}'::jsonb,'{"max_abs_mg_L":0.015}'::jsonb,'BOTH','SEC_AMD_EVIDENTIAL_BREATH_ANALYSER','REVIEWED',NULL),
('LIM_EBA_LONG_DRIFT','RP_EVIDENTIAL_BREATH_ANALYSER_CURRENT','TEST_EVIDENTIAL_BREATH_ANALYSER_ZERO','LONG_TERM_DRIFT','Long-term drift at 0.40 mg/L over six months','{"reference_mg_L":0.40,"duration_months":6}'::jsonb,'{"max_abs_mg_L":0.020}'::jsonb,'BOTH','SEC_AMD_EVIDENTIAL_BREATH_ANALYSER','REVIEWED',NULL)
ON CONFLICT (rule_pack_id,code) DO UPDATE SET criterion=EXCLUDED.criterion,condition_json=EXCLUDED.condition_json,limit_json=EXCLUDED.limit_json,source_section_id=EXCLUDED.source_section_id,review_status=EXCLUDED.review_status,notes=EXCLUDED.notes;

-- ---------------------------------------------------------------------------
-- CONTINUOUS ELECTRICAL THERMOMETER (G.S.R. 122(E), 2026)
-- ---------------------------------------------------------------------------
INSERT INTO metrological_limit_rules
(id,rule_pack_id,test_definition_id,code,criterion,condition_json,limit_json,verification_stage,source_section_id,review_status,notes)
VALUES
('LIM_CET_COMPLETE_32_42','RP_CONTINUOUS_ELECTRICAL_THERMOMETER_CURRENT','TEST_CONTINUOUS_ELECTRICAL_THERMOMETER_TEMP_ERROR','COMPLETE_32_42','MPE for complete thermometer, 32.0 to 42.0 C','{"component":"COMPLETE","temperature_C":{"gte":32,"lte":42}}'::jsonb,'{"mpe_C":0.2}'::jsonb,'BOTH','SEC_AMD_CONTINUOUS_ELECTRICAL_THERMOMETER','REVIEWED',NULL),
('LIM_CET_UNIT_32_42','RP_CONTINUOUS_ELECTRICAL_THERMOMETER_CURRENT','TEST_CONTINUOUS_ELECTRICAL_THERMOMETER_TEMP_ERROR','UNIT_32_42','MPE for indicating unit, 32.0 to 42.0 C','{"component":"INDICATING_UNIT","temperature_C":{"gte":32,"lte":42}}'::jsonb,'{"mpe_C":0.1}'::jsonb,'BOTH','SEC_AMD_CONTINUOUS_ELECTRICAL_THERMOMETER','REVIEWED',NULL),
('LIM_CET_PROBE_32_42','RP_CONTINUOUS_ELECTRICAL_THERMOMETER_CURRENT','TEST_CONTINUOUS_ELECTRICAL_THERMOMETER_TEMP_ERROR','PROBE_32_42','MPE for interchangeable probe, 32.0 to 42.0 C','{"component":"INTERCHANGEABLE_PROBE","temperature_C":{"gte":32,"lte":42}}'::jsonb,'{"mpe_C":0.1}'::jsonb,'BOTH','SEC_AMD_CONTINUOUS_ELECTRICAL_THERMOMETER','REVIEWED',NULL),
('LIM_CET_OUTSIDE_RANGE','RP_CONTINUOUS_ELECTRICAL_THERMOMETER_CURRENT','TEST_CONTINUOUS_ELECTRICAL_THERMOMETER_TEMP_ERROR','OUTSIDE_32_42','MPE outside 32.0 to 42.0 C','{"temperature_C":{"outside":[32,42]}}'::jsonb,'{"multiplier_of_component_mpe":2}'::jsonb,'BOTH','SEC_AMD_CONTINUOUS_ELECTRICAL_THERMOMETER','REVIEWED',NULL),
('LIM_CET_SELF_CHECK','RP_CONTINUOUS_ELECTRICAL_THERMOMETER_CURRENT','TEST_CONTINUOUS_ELECTRICAL_THERMOMETER_RESPONSE','SELF_CHECK','Self-checking device simulation MPE','{}'::jsonb,'{"mpe_C":0.1}'::jsonb,'BOTH','SEC_AMD_CONTINUOUS_ELECTRICAL_THERMOMETER','REVIEWED',NULL),
('LIM_CET_ALARM_ANALOG','RP_CONTINUOUS_ELECTRICAL_THERMOMETER_CURRENT','TEST_CONTINUOUS_ELECTRICAL_THERMOMETER_RESPONSE','ALARM_ANALOG','Alarm activation error for analogue alarm','{"alarm_type":"ANALOG"}'::jsonb,'{"mpe_C":0.2}'::jsonb,'BOTH','SEC_AMD_CONTINUOUS_ELECTRICAL_THERMOMETER','REVIEWED',NULL),
('LIM_CET_ALARM_DIGITAL','RP_CONTINUOUS_ELECTRICAL_THERMOMETER_CURRENT','TEST_CONTINUOUS_ELECTRICAL_THERMOMETER_RESPONSE','ALARM_DIGITAL','Alarm activation error for digital alarm','{"alarm_type":"DIGITAL"}'::jsonb,'{"mpe_C":0}'::jsonb,'BOTH','SEC_AMD_CONTINUOUS_ELECTRICAL_THERMOMETER','REVIEWED',NULL),
('LIM_CET_CASING_TEMP','RP_CONTINUOUS_ELECTRICAL_THERMOMETER_CURRENT','TEST_CONTINUOUS_ELECTRICAL_THERMOMETER_ENVIRONMENT','CASING_TEMP','Variation when casing temperature changes +10 C to +40 C','{"casing_temperature_C":{"gte":10,"lte":40}}'::jsonb,'{"max_indication_variation_C":0.1}'::jsonb,'BOTH','SEC_AMD_CONTINUOUS_ELECTRICAL_THERMOMETER','REVIEWED',NULL),
('LIM_CET_THERMAL_SHOCK','RP_CONTINUOUS_ELECTRICAL_THERMOMETER_CURRENT','TEST_CONTINUOUS_ELECTRICAL_THERMOMETER_ENVIRONMENT','THERMAL_SHOCK','Variation after thermal shock -5 C to +50 C','{}'::jsonb,'{"max_indication_variation_C":0.1}'::jsonb,'BOTH','SEC_AMD_CONTINUOUS_ELECTRICAL_THERMOMETER','REVIEWED',NULL),
('LIM_CET_HUMIDITY','RP_CONTINUOUS_ELECTRICAL_THERMOMETER_CURRENT','TEST_CONTINUOUS_ELECTRICAL_THERMOMETER_ENVIRONMENT','HUMIDITY','Variation after high-humidity storage','{"relative_humidity_percent":{"gte":91,"lte":95}}'::jsonb,'{"max_indication_variation_C":0.1}'::jsonb,'BOTH','SEC_AMD_CONTINUOUS_ELECTRICAL_THERMOMETER','REVIEWED',NULL),
('LIM_CET_EM_FIELD','RP_CONTINUOUS_ELECTRICAL_THERMOMETER_CURRENT','TEST_CONTINUOUS_ELECTRICAL_THERMOMETER_ENVIRONMENT','EM_FIELD','Variation under 150 kHz to 500 MHz, 10 V/m field','{"frequency_range":"150kHz-500MHz","field_strength_V_m":10}'::jsonb,'{"max_indication_variation_C":0.3}'::jsonb,'BOTH','SEC_AMD_CONTINUOUS_ELECTRICAL_THERMOMETER','REVIEWED',NULL),
('LIM_CET_ESD','RP_CONTINUOUS_ELECTRICAL_THERMOMETER_CURRENT','TEST_CONTINUOUS_ELECTRICAL_THERMOMETER_ENVIRONMENT','ESD','Variation after at least ten 8 kV electrostatic discharges','{"discharge_kV":8,"minimum_repetitions":10}'::jsonb,'{"max_indication_variation_C":0.2}'::jsonb,'BOTH','SEC_AMD_CONTINUOUS_ELECTRICAL_THERMOMETER','REVIEWED',NULL)
ON CONFLICT (rule_pack_id,code) DO UPDATE SET criterion=EXCLUDED.criterion,condition_json=EXCLUDED.condition_json,limit_json=EXCLUDED.limit_json,source_section_id=EXCLUDED.source_section_id,review_status=EXCLUDED.review_status,notes=EXCLUDED.notes;

-- Mark the above packs as numeric-structured, but deliberately NOT ACTIVE.
UPDATE rule_packs SET coverage_level='NUMERIC_STRUCTURED'
WHERE id IN ('RP_TAXIMETER_CURRENT','RP_GAS_METERS_CURRENT','RP_EVIDENTIAL_BREATH_ANALYSER_CURRENT','RP_CONTINUOUS_ELECTRICAL_THERMOMETER_CURRENT')
  AND status <> 'ACTIVE';

UPDATE rule_pack_coverage SET numerical_criteria_structured=TRUE,updated_at=NOW()
WHERE rule_pack_id IN ('RP_TAXIMETER_CURRENT','RP_GAS_METERS_CURRENT','RP_EVIDENTIAL_BREATH_ANALYSER_CURRENT','RP_CONTINUOUS_ELECTRICAL_THERMOMETER_CURRENT');

COMMIT;
