-- Runtime-safe Officer plan: only ACTIVE rule packs may drive legal pass/fail workflows.
CREATE OR REPLACE VIEW v_officer_test_plan AS
SELECT
  rp.id AS rule_pack_id,
  rp.code AS rule_pack_code,
  rp.version AS rule_pack_version,
  it.code AS instrument_type_code,
  it.name AS instrument_type_name,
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
WHERE rp.status = 'ACTIVE'
  AND (rp.effective_from IS NULL OR rp.effective_from <= CURRENT_DATE)
  AND (rp.effective_until IS NULL OR rp.effective_until >= CURRENT_DATE)
ORDER BY rp.code, rp.version, td.sequence_no;

-- Design/review view: STRUCTURED and REVIEWED packs can be previewed by developers/admins,
-- but this view must never be used to authorize statutory PASS/FAIL decisions.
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
