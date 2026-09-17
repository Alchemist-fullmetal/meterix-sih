-- Meterix V1.6 quantitative Officer capture expansion.
-- Adds measurement inputs for non-NAWI quantitative tests without asserting new
-- statutory tolerances. Legal criteria remain source-derived from existing
-- tolerance_rules / metrological_limit_rules and final non-NAWI decisions remain
-- authorized human review unless a reviewed automatic evaluator already exists.
SET search_path TO regulatory, public;

-- Helper CTE source: every non-NAWI quantitative test in an operational rule pack.
-- We intentionally leave CHECKLIST tests observation-only.

-- Generic reference/observed pairs for direct measurement-style tests.
INSERT INTO test_input_definitions(id,test_definition_id,code,label,data_type,canonical_unit,required,sequence_no,constraints_json)
SELECT 'INP_'||td.id||'_REFERENCE', td.id, 'REFERENCE_VALUE', 'Reference / standard value', 'NUMBER', NULL, TRUE, 10, '{}'::jsonb
FROM test_definitions td JOIN rule_packs rp ON rp.id=td.rule_pack_id
WHERE rp.instrument_type_id <> 'TYPE_NAWI'
  AND td.test_type IN ('MEASUREMENT','VOLUME','LENGTH','TEMPERATURE','PRESSURE','FLOW','SPEED','TIME','OTHER')
ON CONFLICT (test_definition_id,code) DO UPDATE SET label=EXCLUDED.label,data_type=EXCLUDED.data_type,canonical_unit=EXCLUDED.canonical_unit,required=EXCLUDED.required,sequence_no=EXCLUDED.sequence_no,constraints_json=EXCLUDED.constraints_json;

INSERT INTO test_input_definitions(id,test_definition_id,code,label,data_type,canonical_unit,required,sequence_no,constraints_json)
SELECT 'INP_'||td.id||'_OBSERVED', td.id, 'OBSERVED_VALUE', 'Observed / indicated value', 'NUMBER', NULL, TRUE, 20, '{}'::jsonb
FROM test_definitions td JOIN rule_packs rp ON rp.id=td.rule_pack_id
WHERE rp.instrument_type_id <> 'TYPE_NAWI'
  AND td.test_type IN ('MEASUREMENT','VOLUME','LENGTH','TEMPERATURE','PRESSURE','FLOW','SPEED','TIME','OTHER')
ON CONFLICT (test_definition_id,code) DO UPDATE SET label=EXCLUDED.label,data_type=EXCLUDED.data_type,canonical_unit=EXCLUDED.canonical_unit,required=EXCLUDED.required,sequence_no=EXCLUDED.sequence_no,constraints_json=EXCLUDED.constraints_json;

-- Give the Officer a test-condition field when a test has more than one reviewed
-- metrological limit row; this keeps the applicable band/zone/class explicit.
INSERT INTO test_input_definitions(id,test_definition_id,code,label,data_type,canonical_unit,required,sequence_no,constraints_json)
SELECT 'INP_'||td.id||'_CONDITION', td.id, 'TEST_CONDITION', 'Applicable test point / condition', 'TEXT', NULL, FALSE, 5, '{}'::jsonb
FROM test_definitions td
JOIN rule_packs rp ON rp.id=td.rule_pack_id
WHERE rp.instrument_type_id <> 'TYPE_NAWI'
  AND (SELECT COUNT(*) FROM metrological_limit_rules mlr WHERE mlr.test_definition_id=td.id AND mlr.review_status IN ('REVIEWED','ACTIVE')) > 1
ON CONFLICT (test_definition_id,code) DO NOTHING;

-- Repeatability: three readings so spread can be reviewed against the source criterion.
INSERT INTO test_input_definitions(id,test_definition_id,code,label,data_type,canonical_unit,required,sequence_no,constraints_json)
SELECT 'INP_'||td.id||'_R1', td.id, 'READING_1', 'Reading 1', 'NUMBER', NULL, TRUE, 10, '{}'::jsonb
FROM test_definitions td JOIN rule_packs rp ON rp.id=td.rule_pack_id
WHERE rp.instrument_type_id <> 'TYPE_NAWI' AND td.test_type='REPEATABILITY'
ON CONFLICT (test_definition_id,code) DO NOTHING;
INSERT INTO test_input_definitions(id,test_definition_id,code,label,data_type,canonical_unit,required,sequence_no,constraints_json)
SELECT 'INP_'||td.id||'_R2', td.id, 'READING_2', 'Reading 2', 'NUMBER', NULL, TRUE, 20, '{}'::jsonb
FROM test_definitions td JOIN rule_packs rp ON rp.id=td.rule_pack_id
WHERE rp.instrument_type_id <> 'TYPE_NAWI' AND td.test_type='REPEATABILITY'
ON CONFLICT (test_definition_id,code) DO NOTHING;
INSERT INTO test_input_definitions(id,test_definition_id,code,label,data_type,canonical_unit,required,sequence_no,constraints_json)
SELECT 'INP_'||td.id||'_R3', td.id, 'READING_3', 'Reading 3', 'NUMBER', NULL, TRUE, 30, '{}'::jsonb
FROM test_definitions td JOIN rule_packs rp ON rp.id=td.rule_pack_id
WHERE rp.instrument_type_id <> 'TYPE_NAWI' AND td.test_type='REPEATABILITY'
ON CONFLICT (test_definition_id,code) DO NOTHING;

-- Eccentricity / shift: compare central and displaced loading indication.
INSERT INTO test_input_definitions(id,test_definition_id,code,label,data_type,canonical_unit,required,sequence_no,constraints_json)
SELECT 'INP_'||td.id||'_CENTER', td.id, 'CENTER_READING', 'Centre / reference-position reading', 'NUMBER', NULL, TRUE, 10, '{}'::jsonb
FROM test_definitions td JOIN rule_packs rp ON rp.id=td.rule_pack_id
WHERE rp.instrument_type_id <> 'TYPE_NAWI' AND td.test_type='ECCENTRICITY'
ON CONFLICT (test_definition_id,code) DO NOTHING;
INSERT INTO test_input_definitions(id,test_definition_id,code,label,data_type,canonical_unit,required,sequence_no,constraints_json)
SELECT 'INP_'||td.id||'_OFFSET', td.id, 'OFFSET_READING', 'Offset-position reading', 'NUMBER', NULL, TRUE, 20, '{}'::jsonb
FROM test_definitions td JOIN rule_packs rp ON rp.id=td.rule_pack_id
WHERE rp.instrument_type_id <> 'TYPE_NAWI' AND td.test_type='ECCENTRICITY'
ON CONFLICT (test_definition_id,code) DO NOTHING;

-- Discrimination / sensitiveness response.
INSERT INTO test_input_definitions(id,test_definition_id,code,label,data_type,canonical_unit,required,sequence_no,constraints_json)
SELECT 'INP_'||td.id||'_BASE', td.id, 'BASE_VALUE', 'Base indication / value', 'NUMBER', NULL, TRUE, 10, '{}'::jsonb
FROM test_definitions td JOIN rule_packs rp ON rp.id=td.rule_pack_id
WHERE rp.instrument_type_id <> 'TYPE_NAWI' AND td.test_type='DISCRIMINATION'
ON CONFLICT (test_definition_id,code) DO NOTHING;
INSERT INTO test_input_definitions(id,test_definition_id,code,label,data_type,canonical_unit,required,sequence_no,constraints_json)
SELECT 'INP_'||td.id||'_INCREMENT', td.id, 'ADDED_INCREMENT', 'Applied increment', 'NUMBER', NULL, TRUE, 20, '{}'::jsonb
FROM test_definitions td JOIN rule_packs rp ON rp.id=td.rule_pack_id
WHERE rp.instrument_type_id <> 'TYPE_NAWI' AND td.test_type='DISCRIMINATION'
ON CONFLICT (test_definition_id,code) DO NOTHING;
INSERT INTO test_input_definitions(id,test_definition_id,code,label,data_type,canonical_unit,required,sequence_no,constraints_json)
SELECT 'INP_'||td.id||'_CHANGE', td.id, 'OBSERVED_CHANGE', 'Observed indication change', 'NUMBER', NULL, TRUE, 30, '{}'::jsonb
FROM test_definitions td JOIN rule_packs rp ON rp.id=td.rule_pack_id
WHERE rp.instrument_type_id <> 'TYPE_NAWI' AND td.test_type='DISCRIMINATION'
ON CONFLICT (test_definition_id,code) DO NOTHING;

-- Electrical/environmental/durability influence: before and after readings.
INSERT INTO test_input_definitions(id,test_definition_id,code,label,data_type,canonical_unit,required,sequence_no,constraints_json)
SELECT 'INP_'||td.id||'_BEFORE', td.id, 'BEFORE_VALUE', 'Reading before influence / conditioning', 'NUMBER', NULL, TRUE, 10, '{}'::jsonb
FROM test_definitions td JOIN rule_packs rp ON rp.id=td.rule_pack_id
WHERE rp.instrument_type_id <> 'TYPE_NAWI' AND td.test_type IN ('ELECTRICAL','DURABILITY')
ON CONFLICT (test_definition_id,code) DO NOTHING;
INSERT INTO test_input_definitions(id,test_definition_id,code,label,data_type,canonical_unit,required,sequence_no,constraints_json)
SELECT 'INP_'||td.id||'_AFTER', td.id, 'AFTER_VALUE', 'Reading after influence / conditioning', 'NUMBER', NULL, TRUE, 20, '{}'::jsonb
FROM test_definitions td JOIN rule_packs rp ON rp.id=td.rule_pack_id
WHERE rp.instrument_type_id <> 'TYPE_NAWI' AND td.test_type IN ('ELECTRICAL','DURABILITY')
ON CONFLICT (test_definition_id,code) DO NOTHING;

-- Leakage tests: pressure drop over an observed duration.
INSERT INTO test_input_definitions(id,test_definition_id,code,label,data_type,canonical_unit,required,sequence_no,constraints_json)
SELECT 'INP_'||td.id||'_P0', td.id, 'INITIAL_PRESSURE', 'Initial pressure', 'NUMBER', NULL, TRUE, 10, '{}'::jsonb
FROM test_definitions td JOIN rule_packs rp ON rp.id=td.rule_pack_id
WHERE rp.instrument_type_id <> 'TYPE_NAWI' AND td.test_type='LEAKAGE'
ON CONFLICT (test_definition_id,code) DO NOTHING;
INSERT INTO test_input_definitions(id,test_definition_id,code,label,data_type,canonical_unit,required,sequence_no,constraints_json)
SELECT 'INP_'||td.id||'_P1', td.id, 'FINAL_PRESSURE', 'Final pressure', 'NUMBER', NULL, TRUE, 20, '{}'::jsonb
FROM test_definitions td JOIN rule_packs rp ON rp.id=td.rule_pack_id
WHERE rp.instrument_type_id <> 'TYPE_NAWI' AND td.test_type='LEAKAGE'
ON CONFLICT (test_definition_id,code) DO NOTHING;
INSERT INTO test_input_definitions(id,test_definition_id,code,label,data_type,canonical_unit,required,sequence_no,constraints_json)
SELECT 'INP_'||td.id||'_DUR', td.id, 'DURATION_MINUTES', 'Observation duration', 'NUMBER', 'min', TRUE, 30, '{"min":0}'::jsonb
FROM test_definitions td JOIN rule_packs rp ON rp.id=td.rule_pack_id
WHERE rp.instrument_type_id <> 'TYPE_NAWI' AND td.test_type='LEAKAGE'
ON CONFLICT (test_definition_id,code) DO NOTHING;

-- Hysteresis: readings on increasing and decreasing cycles.
INSERT INTO test_input_definitions(id,test_definition_id,code,label,data_type,canonical_unit,required,sequence_no,constraints_json)
SELECT 'INP_'||td.id||'_ASC', td.id, 'ASCENDING_VALUE', 'Ascending-cycle reading', 'NUMBER', NULL, TRUE, 10, '{}'::jsonb
FROM test_definitions td JOIN rule_packs rp ON rp.id=td.rule_pack_id
WHERE rp.instrument_type_id <> 'TYPE_NAWI' AND td.test_type='HYSTERESIS'
ON CONFLICT (test_definition_id,code) DO NOTHING;
INSERT INTO test_input_definitions(id,test_definition_id,code,label,data_type,canonical_unit,required,sequence_no,constraints_json)
SELECT 'INP_'||td.id||'_DESC', td.id, 'DESCENDING_VALUE', 'Descending-cycle reading', 'NUMBER', NULL, TRUE, 20, '{}'::jsonb
FROM test_definitions td JOIN rule_packs rp ON rp.id=td.rule_pack_id
WHERE rp.instrument_type_id <> 'TYPE_NAWI' AND td.test_type='HYSTERESIS'
ON CONFLICT (test_definition_id,code) DO NOTHING;

-- Replace placeholder quantitative instructions with capture guidance tied to the
-- source criteria already embedded in the plan. This does not invent procedure.
UPDATE test_definitions td
SET instructions = CASE
  WHEN td.test_type='REPEATABILITY' THEN 'Record the prescribed repeat readings under the applicable test condition and compare the observed spread with the source-reviewed criterion shown below.'
  WHEN td.test_type='ECCENTRICITY' THEN 'Record the reference-position and offset-position indications under the applicable loading condition and compare the difference with the source-reviewed criterion shown below.'
  WHEN td.test_type='LEAKAGE' THEN 'Record initial pressure, final pressure and observation duration under the applicable test condition; assess the pressure change against the source-reviewed criterion shown below.'
  WHEN td.test_type='HYSTERESIS' THEN 'Record ascending-cycle and descending-cycle indications at the applicable test point and compare the difference with the source-reviewed criterion shown below.'
  WHEN td.test_type='DISCRIMINATION' THEN 'Record the base indication, applied increment and observed indication change; assess response against the source-reviewed criterion shown below.'
  WHEN td.test_type IN ('ELECTRICAL','DURABILITY') THEN 'Record the indication before and after the prescribed influence/conditioning exposure and compare the change with the source-reviewed criterion shown below.'
  ELSE 'Record the applicable reference/standard value and observed/indicated value for this test, then compare the calculated error with the source-reviewed criterion shown below.'
END
FROM rule_packs rp
WHERE rp.id=td.rule_pack_id AND rp.instrument_type_id <> 'TYPE_NAWI' AND td.test_type <> 'CHECKLIST';

UPDATE test_steps ts
SET instruction = td.instructions,
    expected_observation = 'Record the quantitative measurement inputs and an explicit Officer observation supported by the source-reviewed acceptance criterion.',
    evaluation_hint = 'The UI calculates a measurement summary for evidence. Legal PASS/FAIL remains subject to the displayed source-reviewed criterion and authorized review unless an automatic evaluator is explicitly activated.'
FROM test_definitions td, rule_packs rp
WHERE ts.test_definition_id=td.id AND rp.id=td.rule_pack_id AND rp.instrument_type_id <> 'TYPE_NAWI' AND td.test_type <> 'CHECKLIST';

-- Runtime invariant: every non-NAWI non-checklist test must now expose at least
-- one structured Officer input. This prevents future generic empty test cards.
DO $$
DECLARE missing_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO missing_count
  FROM test_definitions td
  JOIN rule_packs rp ON rp.id=td.rule_pack_id
  WHERE rp.instrument_type_id <> 'TYPE_NAWI'
    AND td.test_type <> 'CHECKLIST'
    AND NOT EXISTS (SELECT 1 FROM test_input_definitions ti WHERE ti.test_definition_id=td.id);
  IF missing_count <> 0 THEN
    RAISE EXCEPTION 'Quantitative Officer input expansion incomplete: % non-checklist tests still have no structured inputs', missing_count;
  END IF;
END $$;

RESET search_path;
