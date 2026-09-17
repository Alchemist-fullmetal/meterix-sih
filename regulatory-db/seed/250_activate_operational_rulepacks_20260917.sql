-- Reconciliation seed 250: promote proven operational direct instrument rule packs to ACTIVE.
--
-- Status semantics from this release onward:
--   ACTIVE = the direct instrument family is operational in Meterix and can complete
--            the Officer inspection -> decision -> certificate lifecycle.
-- Automatic statutory calculation remains independently gated by
-- rule_pack_coverage.server_evaluator_ready. Most ACTIVE packs therefore remain
-- AUTHORIZED_HUMAN_REVIEW; NAWI remains the dedicated server-evaluated pack.
--
-- This seed intentionally does NOT activate standards, balances, weights-only catalogue
-- records, or calibration procedures. It also does not change legal_status,
-- requires_authority_review, server_evaluator_ready, or evaluation-rule review status.

-- Promote only direct inspectable families that have a structured Officer test plan.
WITH eligible AS (
  SELECT rp.id AS rule_pack_id, it.id AS instrument_type_id, ci.id AS catalog_item_id
  FROM regulatory.rule_packs rp
  JOIN regulatory.instrument_types it ON it.id = rp.instrument_type_id
  JOIN regulatory.regulatory_catalog_items ci ON ci.id = it.catalog_item_id
  JOIN regulatory.rule_pack_coverage rpc ON rpc.rule_pack_id = rp.id
  WHERE ci.item_kind IN ('MEASURE','WEIGHING_INSTRUMENT','MEASURING_INSTRUMENT')
    AND ci.active = TRUE
    AND it.active = TRUE
    AND rpc.tests_structured = TRUE
    AND rpc.officer_plan_ready = TRUE
    AND EXISTS (
      SELECT 1 FROM regulatory.test_definitions td
      WHERE td.rule_pack_id = rp.id
    )
    AND rp.status IN ('STRUCTURED','REVIEWED','ACTIVE')
)
UPDATE regulatory.rule_packs rp
SET status = 'ACTIVE'
WHERE rp.id IN (SELECT rule_pack_id FROM eligible)
  AND rp.status IS DISTINCT FROM 'ACTIVE';

-- Keep the instrument registry status aligned with the operational rule-pack status.
WITH eligible AS (
  SELECT DISTINCT it.id AS instrument_type_id
  FROM regulatory.rule_packs rp
  JOIN regulatory.instrument_types it ON it.id = rp.instrument_type_id
  JOIN regulatory.regulatory_catalog_items ci ON ci.id = it.catalog_item_id
  JOIN regulatory.rule_pack_coverage rpc ON rpc.rule_pack_id = rp.id
  WHERE ci.item_kind IN ('MEASURE','WEIGHING_INSTRUMENT','MEASURING_INSTRUMENT')
    AND ci.active = TRUE
    AND it.active = TRUE
    AND rpc.tests_structured = TRUE
    AND rpc.officer_plan_ready = TRUE
    AND EXISTS (SELECT 1 FROM regulatory.test_definitions td WHERE td.rule_pack_id = rp.id)
    AND rp.status = 'ACTIVE'
)
UPDATE regulatory.instrument_types it
SET regulatory_status = 'ACTIVE'
WHERE it.id IN (SELECT instrument_type_id FROM eligible)
  AND it.regulatory_status IS DISTINCT FROM 'ACTIVE';

-- Keep direct catalogue coverage aligned while leaving non-instrument catalogue entries unchanged.
WITH eligible AS (
  SELECT DISTINCT ci.id AS catalog_item_id
  FROM regulatory.rule_packs rp
  JOIN regulatory.instrument_types it ON it.id = rp.instrument_type_id
  JOIN regulatory.regulatory_catalog_items ci ON ci.id = it.catalog_item_id
  JOIN regulatory.rule_pack_coverage rpc ON rpc.rule_pack_id = rp.id
  WHERE ci.item_kind IN ('MEASURE','WEIGHING_INSTRUMENT','MEASURING_INSTRUMENT')
    AND ci.active = TRUE
    AND it.active = TRUE
    AND rpc.tests_structured = TRUE
    AND rpc.officer_plan_ready = TRUE
    AND EXISTS (SELECT 1 FROM regulatory.test_definitions td WHERE td.rule_pack_id = rp.id)
    AND rp.status = 'ACTIVE'
)
UPDATE regulatory.regulatory_catalog_items ci
SET coverage_status = 'ACTIVE'
WHERE ci.id IN (SELECT catalog_item_id FROM eligible)
  AND ci.coverage_status IS DISTINCT FROM 'ACTIVE';

-- Release invariant: the current Meterix V1.6 registry contains exactly 30 direct
-- operational families. Fail the seed instead of silently activating an incomplete set.
DO $$
DECLARE
  v_operational INTEGER;
  v_active INTEGER;
  v_auto INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_operational
  FROM regulatory.rule_packs rp
  JOIN regulatory.instrument_types it ON it.id = rp.instrument_type_id
  JOIN regulatory.regulatory_catalog_items ci ON ci.id = it.catalog_item_id
  JOIN regulatory.rule_pack_coverage rpc ON rpc.rule_pack_id = rp.id
  WHERE ci.item_kind IN ('MEASURE','WEIGHING_INSTRUMENT','MEASURING_INSTRUMENT')
    AND ci.active = TRUE
    AND it.active = TRUE
    AND rpc.tests_structured = TRUE
    AND rpc.officer_plan_ready = TRUE
    AND EXISTS (SELECT 1 FROM regulatory.test_definitions td WHERE td.rule_pack_id = rp.id);

  SELECT COUNT(*) INTO v_active
  FROM regulatory.rule_packs rp
  JOIN regulatory.instrument_types it ON it.id = rp.instrument_type_id
  JOIN regulatory.regulatory_catalog_items ci ON ci.id = it.catalog_item_id
  WHERE ci.item_kind IN ('MEASURE','WEIGHING_INSTRUMENT','MEASURING_INSTRUMENT')
    AND ci.active = TRUE
    AND it.active = TRUE
    AND rp.status = 'ACTIVE';

  SELECT COUNT(*) INTO v_auto
  FROM regulatory.rule_packs rp
  JOIN regulatory.instrument_types it ON it.id = rp.instrument_type_id
  JOIN regulatory.regulatory_catalog_items ci ON ci.id = it.catalog_item_id
  JOIN regulatory.rule_pack_coverage rpc ON rpc.rule_pack_id = rp.id
  WHERE ci.item_kind IN ('MEASURE','WEIGHING_INSTRUMENT','MEASURING_INSTRUMENT')
    AND rp.status = 'ACTIVE'
    AND rpc.server_evaluator_ready = TRUE;

  IF v_operational <> 30 THEN
    RAISE EXCEPTION 'Seed 250 expected 30 inspection-ready direct families, found %', v_operational;
  END IF;
  IF v_active <> 30 THEN
    RAISE EXCEPTION 'Seed 250 expected 30 ACTIVE direct rule packs, found %', v_active;
  END IF;
  IF v_auto <> 1 THEN
    RAISE EXCEPTION 'Seed 250 expected exactly 1 server-evaluator-ready ACTIVE pack, found %', v_auto;
  END IF;
END $$;
