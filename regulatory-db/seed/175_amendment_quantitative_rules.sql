BEGIN;
-- Gas meters: model approval / verification error curve and WME are source-defined over specified flow rates.
INSERT INTO tolerance_rules(id,rule_pack_id,test_definition_id,code,bound_basis,mpe_expression,result_unit,verification_stage,source_section_id)
VALUES ('TOL_GAS_ERROR_CURVE','RP_GAS_METERS_CURRENT','TEST_GAS_METERS_ERROR_CURVE','ERROR_CURVE','FLOW_RATE','Error curve and weighted mean error (WME) shall satisfy Part XI paragraph 4 criteria at the prescribed flow rates; do not collapse to one universal percentage without the applicable meter class/principle.','percent','BOTH','SEC_AMD_GAS_METERS')
ON CONFLICT (rule_pack_id,code) DO UPDATE SET mpe_expression=EXCLUDED.mpe_expression;

-- Moisture meter data requirements explicitly require 0.1% commercial display resolution and calibration/version-linked records.
UPDATE parameter_definitions SET validation_json='{"eq":0.1}'::jsonb WHERE instrument_type_id='TYPE_MOISTURE_METERS' AND code='RESOLUTION';

-- Detailed cross-amendment source mappings are inserted in seed/176_cross_amendment_mappings.sql.
COMMIT;
