-- Migration 017: Idempotent resolver-overload compatibility fix.
-- Ensures both resolve_tolerance_rule_by_id function overloads exist
-- regardless of whether migration 008 was the original or modified version.
-- Safe for: fresh databases, old-008 databases, modified-008 databases.

SET search_path TO regulatory, public;

-- Full generic resolver (5-parameter): used by the generic inspection engine.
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

-- Backward-compatible NAWI overload (4-parameter): retained for the existing NAWI evaluator.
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

RESET search_path;
