BEGIN;

CREATE TABLE IF NOT EXISTS rule_packs (
  id TEXT PRIMARY KEY,
  instrument_type_id TEXT NOT NULL REFERENCES instrument_types(id),
  code TEXT NOT NULL,
  version TEXT NOT NULL,
  name TEXT NOT NULL,
  legal_status TEXT NOT NULL DEFAULT 'SOURCE_DERIVED' CHECK (legal_status IN (
    'SOURCE_DERIVED','AUTHORITY_REVIEWED','AUTHORITY_APPROVED'
  )),
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN (
    'DRAFT','STRUCTURED','REVIEWED','ACTIVE','SUPERSEDED','REJECTED'
  )),
  effective_from DATE,
  effective_until DATE,
  checksum_sha256 TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (code, version),
  CHECK (effective_until IS NULL OR effective_from IS NULL OR effective_until >= effective_from)
);

CREATE TABLE IF NOT EXISTS rule_pack_sources (
  rule_pack_id TEXT NOT NULL REFERENCES rule_packs(id) ON DELETE CASCADE,
  document_id TEXT NOT NULL REFERENCES regulatory_documents(id),
  source_section_id TEXT REFERENCES regulatory_sections(id),
  source_role TEXT NOT NULL DEFAULT 'PRIMARY' CHECK (source_role IN ('PRIMARY','AMENDMENT','REFERENCE','INTERPRETATION')),
  PRIMARY KEY (rule_pack_id, document_id, source_section_id)
);

CREATE TABLE IF NOT EXISTS regulatory_requirements (
  id TEXT PRIMARY KEY,
  rule_pack_id TEXT NOT NULL REFERENCES rule_packs(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  requirement_type TEXT NOT NULL CHECK (requirement_type IN (
    'IDENTITY','MARKING','CONSTRUCTION','INSTALLATION','SEALING','METROLOGICAL','DOCUMENTATION','ENVIRONMENT','OTHER'
  )),
  title TEXT NOT NULL,
  requirement_text TEXT NOT NULL,
  mandatory BOOLEAN NOT NULL DEFAULT TRUE,
  evaluation_mode TEXT NOT NULL DEFAULT 'OFFICER_OBSERVED' CHECK (evaluation_mode IN (
    'OFFICER_OBSERVED','SERVER_CALCULATED','DOCUMENT_REVIEW','INFORMATION_ONLY'
  )),
  sequence_no INTEGER NOT NULL DEFAULT 0,
  source_section_id TEXT REFERENCES regulatory_sections(id),
  UNIQUE (rule_pack_id, code)
);

CREATE TABLE IF NOT EXISTS test_definitions (
  id TEXT PRIMARY KEY,
  rule_pack_id TEXT NOT NULL REFERENCES rule_packs(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  test_type TEXT NOT NULL CHECK (test_type IN (
    'CHECKLIST','MEASUREMENT','REPEATABILITY','ECCENTRICITY','DISCRIMINATION','FLOW','PRESSURE','LEAKAGE','TEMPERATURE','VOLUME','OTHER'
  )),
  sequence_no INTEGER NOT NULL,
  required BOOLEAN NOT NULL DEFAULT TRUE,
  performed_by TEXT NOT NULL DEFAULT 'OFFICER' CHECK (performed_by IN ('OFFICER','SYSTEM','OFFICER_AND_SYSTEM')),
  evaluation_mode TEXT NOT NULL DEFAULT 'OFFICER_OBSERVED' CHECK (evaluation_mode IN (
    'OFFICER_OBSERVED','SERVER_CALCULATED','HYBRID'
  )),
  instructions TEXT,
  source_section_id TEXT REFERENCES regulatory_sections(id),
  UNIQUE (rule_pack_id, code)
);

CREATE TABLE IF NOT EXISTS test_input_definitions (
  id TEXT PRIMARY KEY,
  test_definition_id TEXT NOT NULL REFERENCES test_definitions(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  label TEXT NOT NULL,
  data_type TEXT NOT NULL CHECK (data_type IN ('NUMBER','INTEGER','TEXT','BOOLEAN','ENUM','PHOTO','GPS')),
  canonical_unit TEXT,
  required BOOLEAN NOT NULL DEFAULT TRUE,
  sequence_no INTEGER NOT NULL DEFAULT 0,
  constraints_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (test_definition_id, code)
);

CREATE TABLE IF NOT EXISTS classification_rules (
  id TEXT PRIMARY KEY,
  rule_pack_id TEXT NOT NULL REFERENCES rule_packs(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  accuracy_class TEXT,
  sequence_no INTEGER NOT NULL DEFAULT 0,
  condition_json JSONB NOT NULL,
  outcome_json JSONB NOT NULL,
  source_section_id TEXT REFERENCES regulatory_sections(id),
  UNIQUE (rule_pack_id, code)
);

CREATE TABLE IF NOT EXISTS tolerance_rules (
  id TEXT PRIMARY KEY,
  rule_pack_id TEXT NOT NULL REFERENCES rule_packs(id) ON DELETE CASCADE,
  test_definition_id TEXT REFERENCES test_definitions(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  accuracy_class TEXT,
  band_index INTEGER,
  lower_bound NUMERIC,
  lower_inclusive BOOLEAN NOT NULL DEFAULT FALSE,
  upper_bound NUMERIC,
  upper_inclusive BOOLEAN NOT NULL DEFAULT TRUE,
  bound_basis TEXT NOT NULL CHECK (bound_basis IN ('LOAD_E','LOAD_ABSOLUTE','FLOW_RATE','TEMPERATURE','PRESSURE','VOLUME','OTHER')),
  mpe_factor NUMERIC,
  mpe_expression TEXT,
  result_unit TEXT,
  verification_stage TEXT NOT NULL DEFAULT 'VERIFICATION' CHECK (verification_stage IN (
    'VERIFICATION','RE_VERIFICATION','BOTH'
  )),
  source_section_id TEXT REFERENCES regulatory_sections(id),
  UNIQUE (rule_pack_id, code)
);

CREATE TABLE IF NOT EXISTS verification_period_rules (
  id TEXT PRIMARY KEY,
  instrument_type_id TEXT REFERENCES instrument_types(id),
  catalog_item_id TEXT REFERENCES regulatory_catalog_items(id),
  scope_code TEXT NOT NULL,
  period_months INTEGER NOT NULL CHECK (period_months > 0),
  effective_from DATE,
  effective_until DATE,
  source_section_id TEXT REFERENCES regulatory_sections(id),
  notes TEXT,
  CHECK (instrument_type_id IS NOT NULL OR catalog_item_id IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS test_standard_requirements (
  id TEXT PRIMARY KEY,
  rule_pack_id TEXT NOT NULL REFERENCES rule_packs(id) ON DELETE CASCADE,
  test_definition_id TEXT REFERENCES test_definitions(id) ON DELETE CASCADE,
  standard_type TEXT NOT NULL,
  minimum_class TEXT,
  capacity_requirement_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  quantity INTEGER,
  source_section_id TEXT REFERENCES regulatory_sections(id),
  notes TEXT
);

CREATE TABLE IF NOT EXISTS regulatory_change_events (
  id TEXT PRIMARY KEY,
  amending_document_id TEXT NOT NULL REFERENCES regulatory_documents(id),
  target_document_id TEXT REFERENCES regulatory_documents(id),
  target_section_id TEXT REFERENCES regulatory_sections(id),
  change_type TEXT NOT NULL CHECK (change_type IN ('ADD','REPLACE','DELETE','CORRECT','CLARIFY')),
  prior_text TEXT,
  new_text TEXT,
  effective_from DATE,
  review_status TEXT NOT NULL DEFAULT 'EXTRACTED' CHECK (review_status IN ('EXTRACTED','REVIEWED','APPLIED','REJECTED')),
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_rule_packs_type_status ON rule_packs(instrument_type_id, status, effective_from);
CREATE INDEX IF NOT EXISTS idx_requirements_rule_pack ON regulatory_requirements(rule_pack_id, sequence_no);
CREATE INDEX IF NOT EXISTS idx_tests_rule_pack ON test_definitions(rule_pack_id, sequence_no);
CREATE INDEX IF NOT EXISTS idx_tolerances_lookup ON tolerance_rules(rule_pack_id, accuracy_class, bound_basis, lower_bound, upper_bound);
CREATE INDEX IF NOT EXISTS idx_periods_type ON verification_period_rules(instrument_type_id, effective_from, effective_until);

COMMIT;
