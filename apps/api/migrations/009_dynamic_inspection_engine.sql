ALTER TABLE inspections
  ADD COLUMN IF NOT EXISTS regulatory_type_code TEXT,
  ADD COLUMN IF NOT EXISTS regulatory_rule_pack_id TEXT,
  ADD COLUMN IF NOT EXISTS regulatory_rule_pack_status TEXT,
  ADD COLUMN IF NOT EXISTS regulatory_evaluator_ready BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS regulatory_plan_json JSONB,
  ADD COLUMN IF NOT EXISTS regulatory_plan_hash TEXT,
  ADD COLUMN IF NOT EXISTS decision_mode TEXT,
  ADD COLUMN IF NOT EXISTS decision_reason TEXT,
  ADD COLUMN IF NOT EXISTS decision_by TEXT REFERENCES users(id),
  ADD COLUMN IF NOT EXISTS decision_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS inspection_test_results (
  id TEXT PRIMARY KEY,
  inspection_id TEXT NOT NULL REFERENCES inspections(id) ON DELETE CASCADE,
  test_code TEXT NOT NULL,
  test_name TEXT NOT NULL,
  test_type TEXT NOT NULL,
  evaluation_mode TEXT NOT NULL,
  result_status TEXT NOT NULL CHECK (result_status IN ('PASS','FAIL','RECORDED','NOT_APPLICABLE','PENDING_EVALUATION')),
  inputs_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  evaluation_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  notes TEXT,
  source_locator TEXT,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  captured_by TEXT NOT NULL REFERENCES users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (inspection_id, test_code)
);

CREATE INDEX IF NOT EXISTS idx_inspection_test_results_inspection ON inspection_test_results(inspection_id);
CREATE INDEX IF NOT EXISTS idx_inspection_test_results_status ON inspection_test_results(result_status);

-- A frontend-friendly read model. The application can render all dynamic inspection
-- sections without knowing database internals.
CREATE OR REPLACE VIEW inspection_test_result_summary AS
SELECT
  ins.application_id,
  ins.id AS inspection_id,
  ins.regulatory_type_code,
  ins.rule_profile_code,
  ins.rule_profile_version,
  ins.regulatory_rule_pack_status,
  ins.regulatory_evaluator_ready,
  tr.test_code,
  tr.test_name,
  tr.test_type,
  tr.evaluation_mode,
  tr.result_status,
  tr.inputs_json,
  tr.evaluation_json,
  tr.notes,
  tr.source_locator,
  tr.captured_at,
  tr.updated_at
FROM inspections ins
LEFT JOIN inspection_test_results tr ON tr.inspection_id = ins.id;
