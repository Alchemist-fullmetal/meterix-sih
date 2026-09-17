CREATE TABLE IF NOT EXISTS regulatory.evaluation_rules (
  id TEXT PRIMARY KEY,
  rule_pack_id TEXT NOT NULL REFERENCES regulatory.rule_packs(id) ON DELETE CASCADE,
  test_definition_id TEXT NOT NULL REFERENCES regulatory.test_definitions(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  operator TEXT NOT NULL CHECK (operator IN (
    'BOOLEAN_REQUIRED','ENUM_MATCH','RANGE','MIN','MAX','ABS_ERROR_LE','PERCENT_ERROR_LE',
    'LOOKUP_TABLE','PIECEWISE_LIMIT','FORMULA','REPEATABILITY_LIMIT','MANUAL_OBSERVATION','MANUAL_REVIEW','DEDICATED_EVALUATOR'
  )),
  config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  review_status TEXT NOT NULL DEFAULT 'STRUCTURED' CHECK (review_status IN ('STRUCTURED','REVIEWED','ACTIVE')),
  source_section_id TEXT REFERENCES regulatory.regulatory_sections(id),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(rule_pack_id, test_definition_id, code)
);

CREATE INDEX IF NOT EXISTS idx_evaluation_rules_pack ON regulatory.evaluation_rules(rule_pack_id);
CREATE INDEX IF NOT EXISTS idx_evaluation_rules_test ON regulatory.evaluation_rules(test_definition_id);
