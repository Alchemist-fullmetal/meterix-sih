-- Runtime execution metadata. This seed does not invent statutory tolerances.
-- It explicitly classifies tests without an activated automatic evaluator as
-- authorized Officer observation/review, allowing the inspection workflow to
-- continue while preserving source/version traceability.
INSERT INTO regulatory.evaluation_rules
(id,rule_pack_id,test_definition_id,code,operator,config_json,review_status,source_section_id,notes)
SELECT
  'ER_' || td.id,
  td.rule_pack_id,
  td.id,
  'EXECUTION_MODE',
  CASE
    WHEN td.rule_pack_id='RP_NAWI_2026_09' AND td.evaluation_mode ILIKE '%SERVER%' THEN 'DEDICATED_EVALUATOR'
    WHEN td.evaluation_mode IN ('OFFICER_OBSERVED','OFFICER') THEN 'MANUAL_OBSERVATION'
    ELSE 'MANUAL_REVIEW'
  END,
  '{}'::jsonb,
  CASE WHEN td.rule_pack_id='RP_NAWI_2026_09' THEN 'ACTIVE' ELSE 'REVIEWED' END,
  td.source_section_id,
  CASE
    WHEN td.rule_pack_id='RP_NAWI_2026_09' THEN 'NAWI retains its dedicated source-derived evaluator.'
    ELSE 'No automatic legal calculation is asserted by this row. Officer evidence/observation is captured and an authorized human decision finalizes the inspection.'
  END
FROM regulatory.test_definitions td
ON CONFLICT (rule_pack_id,test_definition_id,code) DO UPDATE SET
  operator=EXCLUDED.operator,
  config_json=EXCLUDED.config_json,
  review_status=EXCLUDED.review_status,
  source_section_id=EXCLUDED.source_section_id,
  notes=EXCLUDED.notes,
  updated_at=NOW();
