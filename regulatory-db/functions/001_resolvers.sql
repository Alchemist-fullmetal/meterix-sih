CREATE OR REPLACE FUNCTION resolve_active_rule_pack(
  p_instrument_type_code TEXT,
  p_on_date DATE DEFAULT CURRENT_DATE
)
RETURNS TABLE (
  rule_pack_id TEXT,
  rule_pack_code TEXT,
  rule_pack_version TEXT,
  rule_pack_name TEXT
)
LANGUAGE SQL
STABLE
AS $$
  SELECT rp.id, rp.code, rp.version, rp.name
  FROM rule_packs rp
  JOIN instrument_types it ON it.id = rp.instrument_type_id
  WHERE it.code = p_instrument_type_code
    AND rp.status = 'ACTIVE'
    AND (rp.effective_from IS NULL OR rp.effective_from <= p_on_date)
    AND (rp.effective_until IS NULL OR rp.effective_until >= p_on_date)
  ORDER BY rp.effective_from DESC NULLS LAST, rp.version DESC
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION resolve_tolerance_rule(
  p_rule_pack_code TEXT,
  p_accuracy_class TEXT,
  p_load_e NUMERIC,
  p_stage TEXT DEFAULT 'VERIFICATION'
)
RETURNS TABLE (
  tolerance_rule_id TEXT,
  mpe_factor NUMERIC,
  mpe_expression TEXT
)
LANGUAGE SQL
STABLE
AS $$
  SELECT tr.id, tr.mpe_factor, tr.mpe_expression
  FROM tolerance_rules tr
  JOIN rule_packs rp ON rp.id = tr.rule_pack_id
  WHERE rp.code = p_rule_pack_code
    AND tr.accuracy_class = p_accuracy_class
    AND tr.bound_basis = 'LOAD_E'
    AND tr.verification_stage IN ('BOTH', p_stage)
    AND (tr.lower_bound IS NULL OR (CASE WHEN tr.lower_inclusive THEN p_load_e >= tr.lower_bound ELSE p_load_e > tr.lower_bound END))
    AND (tr.upper_bound IS NULL OR (CASE WHEN tr.upper_inclusive THEN p_load_e <= tr.upper_bound ELSE p_load_e < tr.upper_bound END))
  ORDER BY tr.band_index
  LIMIT 1;
$$;
