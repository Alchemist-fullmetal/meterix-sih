CREATE OR REPLACE VIEW v_active_rule_packs AS
SELECT rp.*, it.code AS instrument_type_code, it.name AS instrument_type_name
FROM rule_packs rp
JOIN instrument_types it ON it.id = rp.instrument_type_id
WHERE rp.status = 'ACTIVE'
  AND (rp.effective_from IS NULL OR rp.effective_from <= CURRENT_DATE)
  AND (rp.effective_until IS NULL OR rp.effective_until >= CURRENT_DATE);

CREATE OR REPLACE VIEW v_regulatory_coverage AS
SELECT
  rc.code,
  rc.name,
  rc.item_kind,
  rc.schedule_no,
  rc.heading,
  rc.part,
  rc.coverage_status,
  it.regulatory_status,
  COUNT(DISTINCT rp.id) AS rule_pack_count,
  COUNT(DISTINCT td.id) AS test_count,
  COUNT(DISTINCT rr.id) AS requirement_count
FROM regulatory_catalog_items rc
LEFT JOIN instrument_types it ON it.catalog_item_id = rc.id
LEFT JOIN rule_packs rp ON rp.instrument_type_id = it.id
LEFT JOIN test_definitions td ON td.rule_pack_id = rp.id
LEFT JOIN regulatory_requirements rr ON rr.rule_pack_id = rp.id
GROUP BY rc.code,rc.name,rc.item_kind,rc.schedule_no,rc.heading,rc.part,rc.coverage_status,it.regulatory_status;

CREATE OR REPLACE VIEW v_officer_test_plan AS
SELECT
  rp.code AS rule_pack_code,
  rp.version AS rule_pack_version,
  it.code AS instrument_type_code,
  td.sequence_no,
  td.code AS test_code,
  td.name AS test_name,
  td.test_type,
  td.required,
  td.performed_by,
  td.evaluation_mode,
  td.instructions,
  rs.source_locator
FROM rule_packs rp
JOIN instrument_types it ON it.id = rp.instrument_type_id
JOIN test_definitions td ON td.rule_pack_id = rp.id
LEFT JOIN regulatory_sections rs ON rs.id = td.source_section_id
WHERE rp.status IN ('REVIEWED','ACTIVE')
ORDER BY rp.code, rp.version, td.sequence_no;
