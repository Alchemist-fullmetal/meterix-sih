-- Exact-ID resolver for a tolerance after the application has frozen a rule_pack_id.
CREATE OR REPLACE FUNCTION resolve_tolerance_rule_by_id(
  p_rule_pack_id TEXT,
  p_accuracy_class TEXT,
  p_bound_value NUMERIC,
  p_bound_basis TEXT,
  p_stage TEXT DEFAULT 'VERIFICATION'
)
RETURNS TABLE (
  tolerance_rule_id TEXT,
  mpe_factor NUMERIC,
  mpe_expression TEXT,
  result_unit TEXT
)
LANGUAGE SQL
STABLE
AS $$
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

-- Preview function for structured packs. It is intentionally marked as a preview and does not
-- imply that the pack is legally executable.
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
LANGUAGE SQL
STABLE
AS $$
  SELECT rp.id, rp.code, rp.version, rp.status, td.code, td.name, td.sequence_no
  FROM rule_packs rp
  JOIN instrument_types it ON it.id = rp.instrument_type_id
  JOIN test_definitions td ON td.rule_pack_id = rp.id
  WHERE it.code = p_instrument_type_code
    AND rp.status IN ('STRUCTURED','REVIEWED','ACTIVE')
  ORDER BY rp.effective_from DESC NULLS LAST, rp.version DESC, td.sequence_no;
$$;
