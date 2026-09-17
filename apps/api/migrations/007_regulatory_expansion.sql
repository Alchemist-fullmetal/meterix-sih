-- Phoenix backend v1.0 regulatory expansion.
-- Extends the v0.5.8 regulatory schema so every structured Legal Metrology
-- instrument family can expose parameters, officer test plans and numeric criteria.
CREATE SCHEMA IF NOT EXISTS regulatory;
SET search_path TO regulatory, public;

ALTER TABLE rule_packs
  ADD COLUMN IF NOT EXISTS coverage_level TEXT NOT NULL DEFAULT 'CATALOGUED';
ALTER TABLE rule_packs DROP CONSTRAINT IF EXISTS rule_packs_coverage_level_check;
ALTER TABLE rule_packs ADD CONSTRAINT rule_packs_coverage_level_check CHECK (coverage_level IN (
  'CATALOGUED','STRUCTURED','NUMERIC_STRUCTURED','EXECUTABLE'
));
ALTER TABLE rule_packs ADD COLUMN IF NOT EXISTS requires_authority_review BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE rule_packs ADD COLUMN IF NOT EXISTS source_reviewed_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS rule_pack_coverage (
  rule_pack_id TEXT PRIMARY KEY REFERENCES rule_packs(id) ON DELETE CASCADE,
  parameters_structured BOOLEAN NOT NULL DEFAULT FALSE,
  requirements_structured BOOLEAN NOT NULL DEFAULT FALSE,
  tests_structured BOOLEAN NOT NULL DEFAULT FALSE,
  numerical_criteria_structured BOOLEAN NOT NULL DEFAULT FALSE,
  source_mapping_structured BOOLEAN NOT NULL DEFAULT FALSE,
  officer_plan_ready BOOLEAN NOT NULL DEFAULT FALSE,
  server_evaluator_ready BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS test_steps (
  id TEXT PRIMARY KEY,
  test_definition_id TEXT NOT NULL REFERENCES test_definitions(id) ON DELETE CASCADE,
  sequence_no INTEGER NOT NULL,
  code TEXT NOT NULL,
  instruction TEXT NOT NULL,
  expected_observation TEXT,
  evaluation_hint TEXT,
  source_section_id TEXT REFERENCES regulatory_sections(id),
  UNIQUE(test_definition_id, code)
);

CREATE TABLE IF NOT EXISTS unit_definitions (
  code TEXT PRIMARY KEY,
  dimension TEXT NOT NULL,
  symbol TEXT NOT NULL,
  canonical_code TEXT NOT NULL,
  multiplier_to_canonical NUMERIC NOT NULL DEFAULT 1,
  offset_to_canonical NUMERIC NOT NULL DEFAULT 0,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS metrological_limit_rules (
  id TEXT PRIMARY KEY,
  rule_pack_id TEXT NOT NULL REFERENCES rule_packs(id) ON DELETE CASCADE,
  test_definition_id TEXT REFERENCES test_definitions(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  criterion TEXT NOT NULL,
  condition_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  limit_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  verification_stage TEXT NOT NULL DEFAULT 'BOTH' CHECK (verification_stage IN ('VERIFICATION','RE_VERIFICATION','INSPECTION','BOTH')),
  source_section_id TEXT REFERENCES regulatory_sections(id),
  review_status TEXT NOT NULL DEFAULT 'STRUCTURED' CHECK (review_status IN ('STRUCTURED','REVIEWED','ACTIVE')),
  notes TEXT,
  UNIQUE(rule_pack_id, code)
);

CREATE TABLE IF NOT EXISTS standard_specifications (
  id TEXT PRIMARY KEY,
  catalog_item_id TEXT NOT NULL REFERENCES regulatory_catalog_items(id) ON DELETE CASCADE,
  parameter_code TEXT NOT NULL,
  label TEXT NOT NULL,
  value_text TEXT,
  numeric_value NUMERIC,
  unit_code TEXT,
  source_section_id TEXT REFERENCES regulatory_sections(id),
  review_status TEXT NOT NULL DEFAULT 'STRUCTURED' CHECK (review_status IN ('STRUCTURED','REVIEWED','ACTIVE')),
  UNIQUE(catalog_item_id, parameter_code, value_text)
);

CREATE TABLE IF NOT EXISTS calibration_procedure_steps (
  id TEXT PRIMARY KEY,
  catalog_item_id TEXT NOT NULL REFERENCES regulatory_catalog_items(id) ON DELETE CASCADE,
  sequence_no INTEGER NOT NULL,
  code TEXT NOT NULL,
  instruction TEXT NOT NULL,
  required_record TEXT,
  source_section_id TEXT REFERENCES regulatory_sections(id),
  review_status TEXT NOT NULL DEFAULT 'STRUCTURED' CHECK (review_status IN ('STRUCTURED','REVIEWED','ACTIVE')),
  UNIQUE(catalog_item_id, code)
);

CREATE TABLE IF NOT EXISTS special_reverification_period_rules (
  id TEXT PRIMARY KEY,
  source_document_id TEXT NOT NULL REFERENCES regulatory_documents(id),
  instrument_type_id TEXT REFERENCES instrument_types(id),
  family_code TEXT NOT NULL,
  meter_type TEXT NOT NULL,
  subtype TEXT NOT NULL DEFAULT 'ALL',
  initial_period_months INTEGER CHECK (initial_period_months IS NULL OR initial_period_months > 0),
  subsequent_period_months INTEGER CHECK (subsequent_period_months IS NULL OR subsequent_period_months > 0),
  host_meter_period BOOLEAN NOT NULL DEFAULT FALSE,
  effective_from DATE,
  effective_until DATE,
  source_section_id TEXT REFERENCES regulatory_sections(id),
  review_status TEXT NOT NULL DEFAULT 'STRUCTURED' CHECK (review_status IN ('STRUCTURED','REVIEWED','ACTIVE')),
  notes TEXT,
  UNIQUE(source_document_id,family_code,meter_type,subtype,effective_from)
);

CREATE TABLE IF NOT EXISTS extraction_provenance (
  id TEXT PRIMARY KEY,
  entity_table TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  document_id TEXT NOT NULL REFERENCES regulatory_documents(id),
  source_locator TEXT NOT NULL,
  extraction_method TEXT NOT NULL DEFAULT 'MANUAL_STRUCTURING',
  checked_against_source BOOLEAN NOT NULL DEFAULT FALSE,
  checked_at TIMESTAMPTZ,
  notes TEXT,
  UNIQUE(entity_table,entity_id,document_id,source_locator)
);

ALTER TABLE test_definitions DROP CONSTRAINT IF EXISTS test_definitions_test_type_check;
ALTER TABLE test_definitions ADD CONSTRAINT test_definitions_test_type_check CHECK (test_type IN (
  'CHECKLIST','MEASUREMENT','REPEATABILITY','ECCENTRICITY','DISCRIMINATION',
  'FLOW','PRESSURE','LEAKAGE','TEMPERATURE','VOLUME','LENGTH','SPEED','TIME',
  'ELECTRICAL','DURABILITY','HYSTERESIS','HUMIDITY','OTHER'
));

ALTER TABLE tolerance_rules DROP CONSTRAINT IF EXISTS tolerance_rules_bound_basis_check;
ALTER TABLE tolerance_rules ADD CONSTRAINT tolerance_rules_bound_basis_check CHECK (bound_basis IN (
  'LOAD_E','LOAD_ABSOLUTE','FLOW_RATE','TEMPERATURE','PRESSURE','VOLUME','LENGTH',
  'SPEED','TIME','MOISTURE','ERROR_PERCENT','OTHER'
));

INSERT INTO unit_definitions(code,dimension,symbol,canonical_code,multiplier_to_canonical,offset_to_canonical,notes) VALUES
('kg','MASS','kg','kg',1,0,NULL),
('g','MASS','g','kg',0.001,0,NULL),
('mg','MASS','mg','kg',0.000001,0,NULL),
('t','MASS','t','kg',1000,0,NULL),
('m','LENGTH','m','m',1,0,NULL),
('cm','LENGTH','cm','m',0.01,0,NULL),
('mm','LENGTH','mm','m',0.001,0,NULL),
('L','VOLUME','L','L',1,0,NULL),
('mL','VOLUME','mL','L',0.001,0,NULL),
('dm3','VOLUME','dm³','L',1,0,NULL),
('kPa','PRESSURE','kPa','kPa',1,0,NULL),
('Pa','PRESSURE','Pa','kPa',0.001,0,NULL),
('mmHg','PRESSURE','mmHg','kPa',0.133322387415,0,NULL),
('degC','TEMPERATURE','°C','degC',1,0,NULL),
('km_h','SPEED','km/h','km_h',1,0,NULL),
('m_s','SPEED','m/s','km_h',3.6,0,NULL),
('s','TIME','s','s',1,0,NULL),
('percent','RATIO','%','percent',1,0,NULL),
('percent_moisture','MOISTURE','% moisture','percent_moisture',1,0,NULL)
ON CONFLICT (code) DO UPDATE SET
  dimension=EXCLUDED.dimension,
  symbol=EXCLUDED.symbol,
  canonical_code=EXCLUDED.canonical_code,
  multiplier_to_canonical=EXCLUDED.multiplier_to_canonical,
  offset_to_canonical=EXCLUDED.offset_to_canonical;

CREATE INDEX IF NOT EXISTS idx_test_steps_test ON test_steps(test_definition_id, sequence_no);
CREATE INDEX IF NOT EXISTS idx_rule_pack_coverage_ready ON rule_pack_coverage(officer_plan_ready, server_evaluator_ready);
CREATE INDEX IF NOT EXISTS idx_metrological_limits_pack ON metrological_limit_rules(rule_pack_id, test_definition_id);
CREATE INDEX IF NOT EXISTS idx_standard_specs_catalog ON standard_specifications(catalog_item_id);
CREATE INDEX IF NOT EXISTS idx_calibration_steps_catalog ON calibration_procedure_steps(catalog_item_id, sequence_no);
CREATE INDEX IF NOT EXISTS idx_special_period_family ON special_reverification_period_rules(family_code,meter_type,subtype,effective_from);
CREATE INDEX IF NOT EXISTS idx_extraction_prov_entity ON extraction_provenance(entity_table,entity_id);

RESET search_path;
