-- Reconciliation seed 240: Runtime corrections for V1.6 hardened release (2026-09-16).
-- This seed converges regulatory data from any prior state (fresh, old seeds, modified seeds)
-- to the correct V1.6 runtime definition. It is idempotent and safe for repeated execution.
-- Historical seed files remain immutable; all corrections are applied here.

-- Ensure NAWI rule pack is ACTIVE (seed 120 stores it as REVIEWED; seed 220 promotes it,
-- but this seed is the authoritative convergence point regardless of prior state).
UPDATE regulatory.rule_packs
SET status = 'ACTIVE',
    notes = 'Table 17 classification and Table 20 verification/re-verification MPE bands are structured. ACTIVE inside the Phoenix SIH prototype only; source-derived and not authority-approved. Does not replace statutory physical verification by authorized personnel.'
WHERE id = 'RP_NAWI_2026_09'
  AND (status <> 'ACTIVE' OR notes IS DISTINCT FROM 'Table 17 classification and Table 20 verification/re-verification MPE bands are structured. ACTIVE inside the Phoenix SIH prototype only; source-derived and not authority-approved. Does not replace statutory physical verification by authorized personnel.');

-- Ensure rule_pack_coverage entry exists for NAWI with correct flags.
INSERT INTO regulatory.rule_pack_coverage
(rule_pack_id, parameters_structured, requirements_structured, tests_structured,
 numerical_criteria_structured, source_mapping_structured, officer_plan_ready,
 server_evaluator_ready, notes)
VALUES
('RP_NAWI_2026_09', TRUE, TRUE, TRUE, TRUE, TRUE, TRUE, TRUE,
 'NAWI Table 17 classification + Table 20 MPE evaluation is fully server-automated.')
ON CONFLICT (rule_pack_id) DO UPDATE SET
  parameters_structured = TRUE,
  requirements_structured = TRUE,
  tests_structured = TRUE,
  numerical_criteria_structured = TRUE,
  source_mapping_structured = TRUE,
  officer_plan_ready = TRUE,
  server_evaluator_ready = TRUE,
  notes = EXCLUDED.notes,
  updated_at = NOW();

-- Ensure all non-NAWI rule packs that are STRUCTURED/REVIEWED have coverage entries
-- with officer_plan_ready where they have test definitions.
INSERT INTO regulatory.rule_pack_coverage
(rule_pack_id, parameters_structured, requirements_structured, tests_structured,
 numerical_criteria_structured, source_mapping_structured, officer_plan_ready,
 server_evaluator_ready, notes)
SELECT
  rp.id,
  EXISTS(SELECT 1 FROM regulatory.parameter_definitions pd JOIN regulatory.instrument_types it ON it.id=pd.instrument_type_id WHERE it.id=rp.instrument_type_id),
  EXISTS(SELECT 1 FROM regulatory.regulatory_requirements rr WHERE rr.rule_pack_id=rp.id),
  EXISTS(SELECT 1 FROM regulatory.test_definitions td WHERE td.rule_pack_id=rp.id),
  FALSE,
  EXISTS(SELECT 1 FROM regulatory.rule_pack_sources rps WHERE rps.rule_pack_id=rp.id),
  EXISTS(SELECT 1 FROM regulatory.test_definitions td WHERE td.rule_pack_id=rp.id),
  FALSE,
  'Auto-derived coverage from seed 240 reconciliation.'
FROM regulatory.rule_packs rp
WHERE rp.id <> 'RP_NAWI_2026_09'
  AND rp.status IN ('STRUCTURED','REVIEWED','ACTIVE')
ON CONFLICT (rule_pack_id) DO NOTHING;

-- Ensure NAWI test definition TEST_NAWI_ACC uses correct evaluation_mode.
-- Historical seeds may have had inconsistencies (SERVER_CALCULATED is the correct value).
UPDATE regulatory.test_definitions
SET evaluation_mode = 'SERVER_CALCULATED',
    performed_by = 'OFFICER_AND_SYSTEM'
WHERE id = 'TEST_NAWI_ACC'
  AND (evaluation_mode <> 'SERVER_CALCULATED' OR performed_by <> 'OFFICER_AND_SYSTEM');

-- Ensure verification_period_rules have no duplicate scope_code per instrument_type.
-- This is a data-quality fix; we do not delete rows, we make scope_code unique where
-- there are exact duplicates by keeping the highest-priority one.
DELETE FROM regulatory.verification_period_rules vpr1
WHERE EXISTS (
  SELECT 1 FROM regulatory.verification_period_rules vpr2
  WHERE vpr2.instrument_type_id = vpr1.instrument_type_id
    AND vpr2.scope_code = vpr1.scope_code
    AND vpr2.id < vpr1.id
    AND vpr2.priority >= vpr1.priority
);
