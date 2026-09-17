-- Phoenix backend v1.0 frontend-integration schema additions.

ALTER TABLE public.instruments ALTER COLUMN max_capacity DROP NOT NULL;
ALTER TABLE public.instruments ADD COLUMN IF NOT EXISTS regulatory_type_code TEXT;
ALTER TABLE public.instruments ADD COLUMN IF NOT EXISTS regulatory_parameters_json JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.instruments ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'REGISTERED';

CREATE INDEX IF NOT EXISTS idx_instruments_regulatory_type ON public.instruments(regulatory_type_code);
CREATE INDEX IF NOT EXISTS idx_instruments_status ON public.instruments(status);

CREATE TABLE IF NOT EXISTS public.notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES public.users(id) ON DELETE CASCADE,
  organization_id TEXT REFERENCES public.organizations(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (user_id IS NOT NULL OR organization_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON public.notifications(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_org_created ON public.notifications(organization_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.api_request_log (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL,
  user_id TEXT,
  method TEXT NOT NULL,
  path TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  duration_ms INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_api_request_log_created ON public.api_request_log(created_at DESC);

CREATE SCHEMA IF NOT EXISTS regulatory;
SET search_path TO regulatory, public;

CREATE OR REPLACE VIEW v_structured_officer_plan_preview AS
SELECT
  rp.id AS rule_pack_id,
  rp.code AS rule_pack_code,
  rp.version,
  rp.status,
  rp.coverage_level,
  it.code AS instrument_type_code,
  it.name AS instrument_type_name,
  td.sequence_no,
  td.code AS test_code,
  td.name AS test_name,
  td.test_type,
  td.required,
  td.evaluation_mode,
  rs.source_locator
FROM rule_packs rp
JOIN instrument_types it ON it.id = rp.instrument_type_id
JOIN test_definitions td ON td.rule_pack_id = rp.id
LEFT JOIN regulatory_sections rs ON rs.id = td.source_section_id
WHERE rp.status IN ('STRUCTURED','REVIEWED','ACTIVE')
ORDER BY it.name, rp.version, td.sequence_no;

CREATE OR REPLACE VIEW v_rule_pack_readiness AS
SELECT
  it.code AS instrument_type_code,
  it.name AS instrument_type_name,
  rp.id AS rule_pack_id,
  rp.code AS rule_pack_code,
  rp.version,
  rp.status,
  rp.coverage_level,
  c.parameters_structured,
  c.requirements_structured,
  c.tests_structured,
  c.numerical_criteria_structured,
  c.source_mapping_structured,
  c.officer_plan_ready,
  c.server_evaluator_ready,
  c.notes
FROM rule_packs rp
JOIN instrument_types it ON it.id = rp.instrument_type_id
LEFT JOIN rule_pack_coverage c ON c.rule_pack_id = rp.id;

CREATE OR REPLACE VIEW v_instrument_source_map AS
SELECT
  it.code AS instrument_type_code,
  it.name AS instrument_type_name,
  rp.code AS rule_pack_code,
  rp.version,
  rp.status,
  d.title AS source_document,
  d.notification_number,
  d.publication_date,
  d.effective_from,
  rps.source_role,
  s.source_locator
FROM instrument_types it
JOIN rule_packs rp ON rp.instrument_type_id = it.id
JOIN rule_pack_sources rps ON rps.rule_pack_id = rp.id
JOIN regulatory_documents d ON d.id = rps.document_id
LEFT JOIN regulatory_sections s ON s.id = rps.source_section_id;

-- Full generic resolver used by the new API.
CREATE OR REPLACE FUNCTION resolve_tolerance_rule_by_id(
  p_rule_pack_id TEXT,
  p_accuracy_class TEXT,
  p_bound_value NUMERIC,
  p_bound_basis TEXT,
  p_stage TEXT
)
RETURNS TABLE (
  tolerance_rule_id TEXT,
  mpe_factor NUMERIC,
  mpe_expression TEXT,
  result_unit TEXT
)
LANGUAGE SQL STABLE AS $$
  SELECT tr.id, tr.mpe_factor, tr.mpe_expression, tr.result_unit
  FROM tolerance_rules tr
  JOIN rule_packs rp ON rp.id = tr.rule_pack_id
  WHERE tr.rule_pack_id = p_rule_pack_id
    AND rp.status = 'ACTIVE'
    AND (tr.accuracy_class IS NULL OR tr.accuracy_class = p_accuracy_class)
    AND tr.bound_basis = p_bound_basis
    AND tr.verification_stage IN ('BOTH', p_stage)
    AND (tr.lower_bound IS NULL OR (CASE WHEN tr.lower_inclusive THEN p_bound_value >= tr.lower_bound ELSE p_bound_value > tr.lower_bound END))
    AND (tr.upper_bound IS NULL OR (CASE WHEN tr.upper_inclusive THEN p_bound_value <= tr.upper_bound ELSE p_bound_value < tr.upper_bound END))
  ORDER BY tr.band_index NULLS LAST, tr.code
  LIMIT 1;
$$;

-- Backward-compatible NAWI overload retained for the existing evaluator.
CREATE OR REPLACE FUNCTION resolve_tolerance_rule_by_id(
  p_rule_pack_id TEXT,
  p_accuracy_class TEXT,
  p_load_e NUMERIC,
  p_stage TEXT DEFAULT 'VERIFICATION'
)
RETURNS TABLE (tolerance_rule_id TEXT, mpe_factor NUMERIC, mpe_expression TEXT)
LANGUAGE SQL STABLE AS $$
  SELECT tr.id, tr.mpe_factor, tr.mpe_expression
  FROM tolerance_rules tr
  JOIN rule_packs rp ON rp.id = tr.rule_pack_id
  WHERE tr.rule_pack_id = p_rule_pack_id
    AND rp.status = 'ACTIVE'
    AND tr.accuracy_class = p_accuracy_class
    AND tr.bound_basis = 'LOAD_E'
    AND tr.verification_stage IN ('BOTH', p_stage)
    AND (tr.lower_bound IS NULL OR (CASE WHEN tr.lower_inclusive THEN p_load_e >= tr.lower_bound ELSE p_load_e > tr.lower_bound END))
    AND (tr.upper_bound IS NULL OR (CASE WHEN tr.upper_inclusive THEN p_load_e <= tr.upper_bound ELSE p_load_e < tr.upper_bound END))
  ORDER BY tr.band_index NULLS LAST, tr.code
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION preview_rule_pack_plan(p_instrument_type_code TEXT)
RETURNS TABLE (
  rule_pack_id TEXT,
  rule_pack_code TEXT,
  version TEXT,
  status TEXT,
  test_code TEXT,
  test_name TEXT,
  sequence_no INTEGER
)
LANGUAGE SQL STABLE AS $$
  SELECT rp.id, rp.code, rp.version, rp.status, td.code, td.name, td.sequence_no
  FROM rule_packs rp
  JOIN instrument_types it ON it.id = rp.instrument_type_id
  JOIN test_definitions td ON td.rule_pack_id = rp.id
  WHERE it.code = p_instrument_type_code
    AND rp.status IN ('STRUCTURED','REVIEWED','ACTIVE')
  ORDER BY CASE rp.status WHEN 'ACTIVE' THEN 0 WHEN 'REVIEWED' THEN 1 ELSE 2 END,
           rp.effective_from DESC NULLS LAST, rp.version DESC, td.sequence_no;
$$;

RESET search_path;
