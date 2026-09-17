BEGIN;

CREATE TABLE IF NOT EXISTS regulatory_documents (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  authority TEXT NOT NULL,
  document_type TEXT NOT NULL CHECK (document_type IN (
    'PRINCIPAL_RULES','CORRIGENDUM','AMENDMENT','NOTIFICATION','SOP','OTHER'
  )),
  notification_number TEXT,
  publication_date DATE,
  effective_from DATE,
  effective_until DATE,
  source_url TEXT NOT NULL,
  sha256 TEXT,
  status TEXT NOT NULL DEFAULT 'INDEXED' CHECK (status IN (
    'INDEXED','EXTRACTED','STRUCTURED','REVIEWED','ACTIVE','SUPERSEDED','REJECTED'
  )),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (effective_until IS NULL OR effective_from IS NULL OR effective_until >= effective_from)
);

CREATE TABLE IF NOT EXISTS regulatory_sections (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES regulatory_documents(id) ON DELETE RESTRICT,
  schedule_no TEXT,
  heading TEXT,
  part TEXT,
  rule_number TEXT,
  table_number TEXT,
  clause_number TEXT,
  title TEXT,
  raw_text TEXT,
  language TEXT NOT NULL DEFAULT 'en',
  source_locator TEXT,
  extraction_status TEXT NOT NULL DEFAULT 'INDEXED' CHECK (extraction_status IN (
    'INDEXED','EXTRACTED','STRUCTURED','REVIEWED','ACTIVE','REJECTED'
  )),
  structured_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reg_sections_document ON regulatory_sections(document_id);
CREATE INDEX IF NOT EXISTS idx_reg_sections_locator ON regulatory_sections(schedule_no, heading, part, table_number);
CREATE INDEX IF NOT EXISTS idx_reg_documents_status ON regulatory_documents(status);

COMMIT;
BEGIN;

CREATE TABLE IF NOT EXISTS instrument_categories (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS regulatory_catalog_items (
  id TEXT PRIMARY KEY,
  category_id TEXT REFERENCES instrument_categories(id),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  item_kind TEXT NOT NULL CHECK (item_kind IN (
    'REFERENCE_STANDARD','SECONDARY_STANDARD','WORKING_STANDARD','STANDARD_BALANCE',
    'WEIGHT_STANDARD','MEASURE','WEIGHING_INSTRUMENT','MEASURING_INSTRUMENT','CALIBRATION_PROCEDURE'
  )),
  schedule_no TEXT NOT NULL,
  heading TEXT,
  part TEXT,
  source_document_id TEXT NOT NULL REFERENCES regulatory_documents(id),
  source_section_id TEXT REFERENCES regulatory_sections(id),
  coverage_status TEXT NOT NULL DEFAULT 'CATALOGUED' CHECK (coverage_status IN (
    'CATALOGUED','EXTRACTION_PENDING','STRUCTURED','REVIEWED','ACTIVE'
  )),
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS instrument_types (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL REFERENCES instrument_categories(id),
  catalog_item_id TEXT UNIQUE REFERENCES regulatory_catalog_items(id),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  schedule_no TEXT NOT NULL,
  heading TEXT,
  part TEXT,
  parent_type_id TEXT REFERENCES instrument_types(id),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  regulatory_status TEXT NOT NULL DEFAULT 'CATALOGUED' CHECK (regulatory_status IN (
    'CATALOGUED','STRUCTURED','REVIEWED','ACTIVE','SUPERSEDED'
  ))
);

CREATE TABLE IF NOT EXISTS parameter_definitions (
  id TEXT PRIMARY KEY,
  instrument_type_id TEXT NOT NULL REFERENCES instrument_types(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  label TEXT NOT NULL,
  data_type TEXT NOT NULL CHECK (data_type IN ('NUMBER','INTEGER','TEXT','BOOLEAN','ENUM','DATE')),
  canonical_unit TEXT,
  required BOOLEAN NOT NULL DEFAULT FALSE,
  sequence_no INTEGER NOT NULL DEFAULT 0,
  enum_values_json JSONB,
  validation_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  source_section_id TEXT REFERENCES regulatory_sections(id),
  UNIQUE (instrument_type_id, code)
);

CREATE TABLE IF NOT EXISTS instrument_parameter_values (
  instrument_id TEXT NOT NULL,
  parameter_definition_id TEXT NOT NULL REFERENCES parameter_definitions(id),
  numeric_value NUMERIC,
  text_value TEXT,
  boolean_value BOOLEAN,
  date_value DATE,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (instrument_id, parameter_definition_id),
  CHECK (
    ((numeric_value IS NOT NULL)::int + (text_value IS NOT NULL)::int +
     (boolean_value IS NOT NULL)::int + (date_value IS NOT NULL)::int) <= 1
  )
);

CREATE INDEX IF NOT EXISTS idx_instrument_types_category ON instrument_types(category_id);
CREATE INDEX IF NOT EXISTS idx_parameters_type ON parameter_definitions(instrument_type_id, sequence_no);

COMMIT;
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
BEGIN;

CREATE TABLE IF NOT EXISTS regulatory_import_runs (
  id TEXT PRIMARY KEY,
  source_document_id TEXT REFERENCES regulatory_documents(id),
  importer_version TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  status TEXT NOT NULL CHECK (status IN ('RUNNING','SUCCEEDED','FAILED','PARTIAL')),
  rows_indexed INTEGER NOT NULL DEFAULT 0,
  rows_structured INTEGER NOT NULL DEFAULT 0,
  warning_count INTEGER NOT NULL DEFAULT 0,
  error_count INTEGER NOT NULL DEFAULT 0,
  log_json JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS regulatory_review_decisions (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  reviewer TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('APPROVE','REJECT','REQUEST_CHANGES')),
  comment TEXT,
  reviewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMIT;
BEGIN;

INSERT INTO regulatory_documents
(id,title,authority,document_type,notification_number,publication_date,effective_from,source_url,status,notes)
VALUES
('LMGR2011','Legal Metrology (General) Rules, 2011','Department of Consumer Affairs, Government of India','PRINCIPAL_RULES','G.S.R. 71(E)','2011-02-07','2011-04-01','https://consumeraffairs.gov.in/pages/legal-metrology-act','STRUCTURED','Principal source for the base schedule catalogue. Exact consolidated effect must be read with corrigenda and amendments.'),
('LMGR2011_CORR','Corrigendum — Legal Metrology (General) Rules, 2011','Department of Consumer Affairs, Government of India','CORRIGENDUM',NULL,NULL,NULL,'https://consumeraffairs.gov.in/pages/legal-metrology-act','INDEXED','Indexed from the official Legal Metrology Act & Rules page; detailed extraction pending.'),
('LMGR_AMD_2012','Legal Metrology (General) Amendment Rules, 2012','Department of Consumer Affairs, Government of India','AMENDMENT',NULL,NULL,NULL,'https://consumeraffairs.gov.in/pages/legal-metrology-act','INDEXED','Detailed extraction pending.'),
('LMGR_AMD_2016_ROAD','Legal Metrology (General Rule) Amendment Rules, 2016 — automatic instruments for weighing road vehicles in motion and measuring axle loads','Department of Consumer Affairs, Government of India','AMENDMENT',NULL,NULL,NULL,'https://consumeraffairs.gov.in/pages/legal-metrology-act','INDEXED','Detailed extraction pending.'),
('LMGR_AMD_2025_3','Legal Metrology (General) Third Amendment Rules, 2025 — sphygmomanometer','Department of Consumer Affairs, Government of India','AMENDMENT',NULL,NULL,NULL,'https://consumeraffairs.gov.in/pages/legal-metrology-act','INDEXED','Detailed extraction pending.'),
('LMGR_AMD_2025_4','Legal Metrology (General) Fourth Amendment Rules, 2025 — moisture meters','Department of Consumer Affairs, Government of India','AMENDMENT',NULL,NULL,NULL,'https://consumeraffairs.gov.in/pages/legal-metrology-act','INDEXED','Detailed extraction pending.'),
('LMGR_AMD_2025_5','Legal Metrology (General) Fifth Amendment Rules, 2025 — thermometers','Department of Consumer Affairs, Government of India','AMENDMENT',NULL,NULL,NULL,'https://consumeraffairs.gov.in/pages/legal-metrology-act','INDEXED','Detailed extraction pending.'),
('LMGR_AMD_2025_6','Legal Metrology (General) Sixth Amendment Rules, 2025 — breath analyser','Department of Consumer Affairs, Government of India','AMENDMENT',NULL,NULL,NULL,'https://consumeraffairs.gov.in/pages/legal-metrology-act','INDEXED','Detailed extraction pending.'),
('LMGR_AMD_2025_7','Legal Metrology (General) Seventh Amendment Rules, 2025','Department of Consumer Affairs, Government of India','AMENDMENT','G.S.R. 905(E)','2025-12-18','2025-12-18','https://consumeraffairs.gov.in/public/upload/files/2025.12.18%20Gen%20Rules%207th%20Amendment%202%20yr%20verification%20period_1766504014.pdf','STRUCTURED','Rule 27(2)(a) re-verification period amendment.'),
('LMGR_AMD_2026_1','Legal Metrology (General) Amendment Rules, 2026','Department of Consumer Affairs, Government of India','AMENDMENT','G.S.R. 10(E)','2026-01-07','2026-01-07','https://consumeraffairs.gov.in/public/upload/files/LM_General_Rule_Amendment_2026_1768192818.pdf','INDEXED','Official 2026 amendment; detailed section extraction pending.'),
('LMGR_AMD_2026_2','Legal Metrology (General) Second Amendment Rules, 2026 — Continuous Electrical Thermometer','Department of Consumer Affairs, Government of India','AMENDMENT',NULL,NULL,NULL,'https://consumeraffairs.gov.in/pages/legal-metrology-act','INDEXED','Detailed extraction pending.'),
('LMGR_AMD_2026_3','Legal Metrology (General) Third Amendment Rules, 2026','Department of Consumer Affairs, Government of India','AMENDMENT',NULL,NULL,NULL,'https://consumeraffairs.gov.in/pages/legal-metrology-act','INDEXED','Detailed extraction pending.'),
('LMGR_AMD_2026_4','Legal Metrology (General) Fourth Amendment Rules, 2026','Department of Consumer Affairs, Government of India','AMENDMENT',NULL,NULL,NULL,'https://consumeraffairs.gov.in/pages/legal-metrology-act','INDEXED','Detailed extraction pending.')
ON CONFLICT (id) DO NOTHING;

INSERT INTO regulatory_sections
(id,document_id,schedule_no,heading,part,rule_number,table_number,title,source_locator,extraction_status)
VALUES
('SEC_LMGR_R13','LMGR2011',NULL,NULL,NULL,'13',NULL,'Weighing and measuring instruments','Rule 13','REVIEWED'),
('SEC_LMGR_R27','LMGR2011',NULL,NULL,NULL,'27',NULL,'Periodical verification of weights or measures','Rule 27','STRUCTURED'),
('SEC_LMGR_7A_T17','LMGR2011','Seventh Schedule','Heading A','Part II',NULL,'17','Classification of non-automatic weighing instruments','Seventh Schedule > Heading A > Part II > Table 17','REVIEWED'),
('SEC_LMGR_7A_T20','LMGR2011','Seventh Schedule','Heading A','Part II',NULL,'20','Maximum permissible errors on verification/re-verification','Seventh Schedule > Heading A > Part II > Table 20','REVIEWED'),
('SEC_LMGR_2025_7_R27','LMGR_AMD_2025_7',NULL,NULL,NULL,'27',NULL,'Substitution of Rule 27(2)(a)','Rule 2 of Seventh Amendment Rules, 2025','REVIEWED')
ON CONFLICT (id) DO NOTHING;

COMMIT;
BEGIN;

INSERT INTO instrument_categories (id,code,name,description) VALUES
('CAT_STANDARD','STANDARD','Reference and working standards','Reference, secondary and working standards used in legal metrology.'),
('CAT_MEASURE','MEASURE','Measures','Physical measures specified by the General Rules.'),
('CAT_WEIGHING','WEIGHING','Weighing instruments','Weighing instruments governed principally by the Seventh Schedule.'),
('CAT_MEASURING','MEASURING','Measuring instruments','Measuring instruments governed principally by the Eighth Schedule.'),
('CAT_CALIBRATION','CALIBRATION','Calibration procedures','Calibration procedures specified by the Ninth Schedule.')
ON CONFLICT (id) DO NOTHING;

-- Base schedule catalogue from the Legal Metrology (General) Rules, 2011.
-- These 42 rows are schedule/part catalogue items; they are not all commercial instrument types.
INSERT INTO regulatory_catalog_items
(id,category_id,code,name,item_kind,schedule_no,heading,part,source_document_id,coverage_status)
VALUES
('CAT_1_1','CAT_STANDARD','REF_STANDARD_WEIGHTS','Reference Standard Weights','REFERENCE_STANDARD','First Schedule',NULL,'Part I','LMGR2011','CATALOGUED'),
('CAT_1_2','CAT_STANDARD','REF_STANDARD_METRE_BAR','Reference Standard Metre Bar','REFERENCE_STANDARD','First Schedule',NULL,'Part II','LMGR2011','CATALOGUED'),
('CAT_2_1','CAT_STANDARD','SECONDARY_STANDARD_WEIGHTS','Secondary Standard Weights','SECONDARY_STANDARD','Second Schedule',NULL,'Part I','LMGR2011','CATALOGUED'),
('CAT_2_2','CAT_STANDARD','SECONDARY_STANDARD_METRE_BAR','Secondary Standard Metre Bar','SECONDARY_STANDARD','Second Schedule',NULL,'Part II','LMGR2011','CATALOGUED'),
('CAT_2_3','CAT_STANDARD','SECONDARY_STANDARD_CAPACITY','Secondary Standard Capacity Measures','SECONDARY_STANDARD','Second Schedule',NULL,'Part III','LMGR2011','CATALOGUED'),
('CAT_3_1','CAT_STANDARD','WORKING_STANDARD_WEIGHTS','Working Standard Weights','WORKING_STANDARD','Third Schedule',NULL,'Part I','LMGR2011','CATALOGUED'),
('CAT_3_2','CAT_STANDARD','WORKING_STANDARD_METRE_BAR','Working Standard Metre Bar','WORKING_STANDARD','Third Schedule',NULL,'Part II','LMGR2011','CATALOGUED'),
('CAT_3_3','CAT_STANDARD','WORKING_STANDARD_CAPACITY','Working Standard Capacity Measures','WORKING_STANDARD','Third Schedule',NULL,'Part III','LMGR2011','CATALOGUED'),
('CAT_4_1','CAT_STANDARD','REFERENCE_STANDARD_BALANCES','Reference Standard Balances','STANDARD_BALANCE','Fourth Schedule',NULL,'Part I','LMGR2011','CATALOGUED'),
('CAT_4_2','CAT_STANDARD','SECONDARY_STANDARD_BALANCES','Secondary Standard Balances','STANDARD_BALANCE','Fourth Schedule',NULL,'Part II','LMGR2011','CATALOGUED'),
('CAT_4_3','CAT_STANDARD','WORKING_STANDARD_BALANCES','Working Standard Balances','STANDARD_BALANCE','Fourth Schedule',NULL,'Part III','LMGR2011','CATALOGUED'),
('CAT_5_1','CAT_STANDARD','WEIGHTS_OTHER_THAN_CARAT','Weights (Other than Carat Weights)','WEIGHT_STANDARD','Fifth Schedule',NULL,'Part I','LMGR2011','CATALOGUED'),
('CAT_5_2','CAT_STANDARD','CARAT_WEIGHTS','Carat Weights','WEIGHT_STANDARD','Fifth Schedule',NULL,'Part II','LMGR2011','CATALOGUED'),
('CAT_5_3','CAT_STANDARD','HIGH_CAPACITY_TEST_WEIGHTS','Standard Weights for Testing High Capacity Weighing Machines','WEIGHT_STANDARD','Fifth Schedule',NULL,'Part III','LMGR2011','CATALOGUED'),
('CAT_6_1','CAT_MEASURE','LIQUID_CAPACITY_MEASURES','Liquid Capacity Measures','MEASURE','Sixth Schedule',NULL,'Part I','LMGR2011','EXTRACTION_PENDING'),
('CAT_6_2','CAT_MEASURE','DISPENSING_MEASURES','Dispensing Measures','MEASURE','Sixth Schedule',NULL,'Part II','LMGR2011','EXTRACTION_PENDING'),
('CAT_6_3','CAT_MEASURE','LIQUOR_MEASURES','Liquor Measures','MEASURE','Sixth Schedule',NULL,'Part III','LMGR2011','EXTRACTION_PENDING'),
('CAT_6_4','CAT_MEASURE','LENGTH_MEASURES_NON_FLEXIBLE','Length Measures (Non-Flexible)','MEASURE','Sixth Schedule',NULL,'Part IV','LMGR2011','EXTRACTION_PENDING'),
('CAT_6_5','CAT_MEASURE','FOLDING_SCALES','Folding Scales','MEASURE','Sixth Schedule',NULL,'Part V','LMGR2011','EXTRACTION_PENDING'),
('CAT_6_6','CAT_MEASURE','FABRIC_PLASTIC_TAPES','Fabric or Plastic Tape Measures','MEASURE','Sixth Schedule',NULL,'Part VI','LMGR2011','EXTRACTION_PENDING'),
('CAT_6_7','CAT_MEASURE','STEEL_TAPE_MEASURES','Steel Tape Measures','MEASURE','Sixth Schedule',NULL,'Part VII','LMGR2011','EXTRACTION_PENDING'),
('CAT_6_8','CAT_MEASURE','SURVEYING_CHAINS','Surveying Chains','MEASURE','Sixth Schedule',NULL,'Part VIII','LMGR2011','EXTRACTION_PENDING'),
('CAT_6_9','CAT_MEASURE','OIL_QUANTITY_TAPES','Tapes for Use in Measurement of Oil Quantities','MEASURE','Sixth Schedule',NULL,'Part IX','LMGR2011','EXTRACTION_PENDING'),
('CAT_7_A','CAT_WEIGHING','NAWI','Non-Automatic Weighing Instruments','WEIGHING_INSTRUMENT','Seventh Schedule','Heading A',NULL,'LMGR2011','STRUCTURED'),
('CAT_7_B1','CAT_WEIGHING','BEAM_SCALES','Beam Scales','WEIGHING_INSTRUMENT','Seventh Schedule','Heading B','Part I','LMGR2011','EXTRACTION_PENDING'),
('CAT_7_B2','CAT_WEIGHING','COUNTER_MACHINES','Counter Machines','WEIGHING_INSTRUMENT','Seventh Schedule','Heading B','Part II','LMGR2011','EXTRACTION_PENDING'),
('CAT_7_C','CAT_WEIGHING','AUTOMATIC_RAIL_WEIGHBRIDGE','Automatic Rail Weighbridge','WEIGHING_INSTRUMENT','Seventh Schedule','Heading C',NULL,'LMGR2011','EXTRACTION_PENDING'),
('CAT_7_D','CAT_WEIGHING','AUTOMATIC_GRAVIMETRIC_FILLING','Automatic Gravimetric Filling Instruments','WEIGHING_INSTRUMENT','Seventh Schedule','Heading D',NULL,'LMGR2011','EXTRACTION_PENDING'),
('CAT_7_E','CAT_WEIGHING','TOTALIZING_HOPPER_WEIGHERS','Discontinuous Totalizing Automatic Weighing Instruments (Totalizing Hopper Weighers)','WEIGHING_INSTRUMENT','Seventh Schedule','Heading E',NULL,'LMGR2011','EXTRACTION_PENDING'),
('CAT_7_F','CAT_WEIGHING','ROAD_VEHICLE_IN_MOTION','Automatic Instruments for Weighing Road Vehicles in Motion and Measuring Axle Loads','WEIGHING_INSTRUMENT','Seventh Schedule','Heading F',NULL,'LMGR2011','EXTRACTION_PENDING'),
('CAT_8_1','CAT_MEASURING','VOLUMETRIC_CONTAINER_FILLING','Volumetric Container Filling Machines','MEASURING_INSTRUMENT','Eighth Schedule',NULL,'Part I','LMGR2011','EXTRACTION_PENDING'),
('CAT_8_2','CAT_MEASURING','BULK_METERS','Bulk Meters','MEASURING_INSTRUMENT','Eighth Schedule',NULL,'Part II','LMGR2011','EXTRACTION_PENDING'),
('CAT_8_3','CAT_MEASURING','WATER_METERS','Water Meters','MEASURING_INSTRUMENT','Eighth Schedule',NULL,'Part III','LMGR2011','EXTRACTION_PENDING'),
('CAT_8_4','CAT_MEASURING','LIQUIDS_OTHER_THAN_WATER','Measuring Systems for Liquids Other than Water','MEASURING_INSTRUMENT','Eighth Schedule',NULL,'Part IV','LMGR2011','EXTRACTION_PENDING'),
('CAT_8_5','CAT_MEASURING','VOLUMETRIC_CONTAINER_LIQUID_DEVICE','Volumetric Container Type Liquid Measuring Device','MEASURING_INSTRUMENT','Eighth Schedule',NULL,'Part V','LMGR2011','EXTRACTION_PENDING'),
('CAT_8_6','CAT_MEASURING','CLINICAL_THERMOMETER','Clinical Thermometer','MEASURING_INSTRUMENT','Eighth Schedule',NULL,'Part VI','LMGR2011','EXTRACTION_PENDING'),
('CAT_8_7','CAT_MEASURING','SPHYGMOMANOMETER','Manometers for Measuring Arterial Blood Pressure (Sphygmomanometers)','MEASURING_INSTRUMENT','Eighth Schedule',NULL,'Part VII','LMGR2011','EXTRACTION_PENDING'),
('CAT_8_8','CAT_MEASURING','TAXIMETER','Taximeter','MEASURING_INSTRUMENT','Eighth Schedule',NULL,'Part VIII','LMGR2011','EXTRACTION_PENDING'),
('CAT_8_9','CAT_MEASURING','CNG_MEASURING_SYSTEM','Compressed Gaseous Fuel (CNG) Measuring Systems for Vehicles','MEASURING_INSTRUMENT','Eighth Schedule',NULL,'Part IX','LMGR2011','EXTRACTION_PENDING'),
('CAT_9_1','CAT_CALIBRATION','CAL_VEHICLE_TANKS','Calibration of Vehicle Tanks for Petroleum Products and Other Liquids','CALIBRATION_PROCEDURE','Ninth Schedule',NULL,'Part I','LMGR2011','EXTRACTION_PENDING'),
('CAT_9_2','CAT_CALIBRATION','CAL_VERTICAL_OIL_TANKS','Method for Calibration of Vertical Oil Storage Tanks','CALIBRATION_PROCEDURE','Ninth Schedule',NULL,'Part II','LMGR2011','EXTRACTION_PENDING'),
('CAT_9_3','CAT_CALIBRATION','CAPACITY_TABLE_VERTICAL_TANKS','Method for Computation of Capacity Tables for Vertical Oil Storage Tanks','CALIBRATION_PROCEDURE','Ninth Schedule',NULL,'Part III','LMGR2011','EXTRACTION_PENDING')
ON CONFLICT (id) DO NOTHING;

-- Executable/inspectable instrument or measure types from Schedules VI-VIII.
INSERT INTO instrument_types (id,category_id,catalog_item_id,code,name,schedule_no,heading,part,regulatory_status)
SELECT 'TYPE_' || code,
       category_id,
       id,
       code,
       name,
       schedule_no,
       heading,
       part,
       CASE WHEN code='NAWI' THEN 'STRUCTURED' ELSE 'CATALOGUED' END
FROM regulatory_catalog_items
WHERE item_kind IN ('MEASURE','WEIGHING_INSTRUMENT','MEASURING_INSTRUMENT')
ON CONFLICT (id) DO NOTHING;

COMMIT;
BEGIN;

INSERT INTO parameter_definitions
(id,instrument_type_id,code,label,data_type,canonical_unit,required,sequence_no,enum_values_json,validation_json,source_section_id)
VALUES
('PAR_NAWI_MAX','TYPE_NAWI','MAX_CAPACITY','Maximum capacity (Max)','NUMBER','kg',TRUE,10,NULL,'{"gt":0}'::jsonb,'SEC_LMGR_7A_T17'),
('PAR_NAWI_MIN','TYPE_NAWI','MIN_CAPACITY','Minimum capacity (Min)','NUMBER','kg',TRUE,20,NULL,'{"gte":0}'::jsonb,'SEC_LMGR_7A_T17'),
('PAR_NAWI_E','TYPE_NAWI','VERIFICATION_SCALE_INTERVAL','Verification scale interval (e)','NUMBER','kg',TRUE,30,NULL,'{"gt":0}'::jsonb,'SEC_LMGR_7A_T17'),
('PAR_NAWI_D','TYPE_NAWI','SCALE_INTERVAL','Actual scale interval (d)','NUMBER','kg',TRUE,40,NULL,'{"gt":0}'::jsonb,'SEC_LMGR_7A_T17'),
('PAR_NAWI_CLASS','TYPE_NAWI','ACCURACY_CLASS','Accuracy class','ENUM',NULL,TRUE,50,'["I","II","III","IV"]'::jsonb,'{}'::jsonb,'SEC_LMGR_7A_T17')
ON CONFLICT (id) DO NOTHING;

INSERT INTO rule_packs
(id,instrument_type_id,code,version,name,legal_status,status,effective_from,notes)
VALUES
('RP_NAWI_2026_09','TYPE_NAWI','LMGR2011_NAWI','2026.09.08','NAWI — Legal Metrology General Rules source-derived profile','SOURCE_DERIVED','REVIEWED','2026-09-08','Table 17 classification and Table 20 verification/re-verification MPE bands are structured. Does not claim to replace the complete statutory physical verification procedure.')
ON CONFLICT (id) DO NOTHING;

INSERT INTO rule_pack_sources (rule_pack_id,document_id,source_section_id,source_role) VALUES
('RP_NAWI_2026_09','LMGR2011','SEC_LMGR_7A_T17','PRIMARY'),
('RP_NAWI_2026_09','LMGR2011','SEC_LMGR_7A_T20','PRIMARY'),
('RP_NAWI_2026_09','LMGR2011','SEC_LMGR_R27','REFERENCE'),
('RP_NAWI_2026_09','LMGR_AMD_2025_7','SEC_LMGR_2025_7_R27','AMENDMENT')
ON CONFLICT DO NOTHING;

INSERT INTO regulatory_requirements
(id,rule_pack_id,code,requirement_type,title,requirement_text,mandatory,evaluation_mode,sequence_no,source_section_id)
VALUES
('REQ_NAWI_ID','RP_NAWI_2026_09','IDENTITY','IDENTITY','Instrument identity','Confirm that the inspected instrument corresponds to the registered instrument and its recorded identity/markings.',TRUE,'OFFICER_OBSERVED',10,'SEC_LMGR_R13'),
('REQ_NAWI_MARK','RP_NAWI_2026_09','MARKINGS','MARKING','Required markings','Record the result of the applicable markings/visual checks from the governing specification.',TRUE,'OFFICER_OBSERVED',20,'SEC_LMGR_R13'),
('REQ_NAWI_MPE','RP_NAWI_2026_09','MPE','METROLOGICAL','Maximum permissible error','Measurement error evaluation is resolved from Table 20 using accuracy class and load expressed in verification scale intervals e.',TRUE,'SERVER_CALCULATED',30,'SEC_LMGR_7A_T20')
ON CONFLICT (id) DO NOTHING;

INSERT INTO test_definitions
(id,rule_pack_id,code,name,test_type,sequence_no,required,performed_by,evaluation_mode,instructions,source_section_id)
VALUES
('TEST_NAWI_ID','RP_NAWI_2026_09','IDENTITY','Identity and markings','CHECKLIST',10,TRUE,'OFFICER','OFFICER_OBSERVED','Record identity and applicable marking checks.','SEC_LMGR_R13'),
('TEST_NAWI_SEAL','RP_NAWI_2026_09','SEAL','Seal / stamping condition','CHECKLIST',20,TRUE,'OFFICER','OFFICER_OBSERVED','Record physical seal/stamping condition.','SEC_LMGR_R13'),
('TEST_NAWI_VISUAL','RP_NAWI_2026_09','VISUAL','Visual inspection','CHECKLIST',30,TRUE,'OFFICER','OFFICER_OBSERVED','Record applicable physical/visual verification observations.','SEC_LMGR_R13'),
('TEST_NAWI_REPEAT','RP_NAWI_2026_09','REPEATABILITY','Repeatability','REPEATABILITY',40,TRUE,'OFFICER','OFFICER_OBSERVED','Officer records the result of the physical repeatability test.','SEC_LMGR_R13'),
('TEST_NAWI_ECC','RP_NAWI_2026_09','ECCENTRIC','Eccentric loading','ECCENTRICITY',50,TRUE,'OFFICER','OFFICER_OBSERVED','Officer records the result of the physical eccentric loading test.','SEC_LMGR_R13'),
('TEST_NAWI_DISC','RP_NAWI_2026_09','DISCRIMINATION','Discrimination / sensitivity','DISCRIMINATION',60,TRUE,'OFFICER','OFFICER_OBSERVED','Officer records the physical test result.','SEC_LMGR_R13'),
('TEST_NAWI_ACC','RP_NAWI_2026_09','INDICATION_ERROR','Indication error / MPE evaluation','MEASUREMENT',70,TRUE,'OFFICER_AND_SYSTEM','Officer enters reference load and observed indication; Phoenix resolves MPE server-side.','SEC_LMGR_7A_T20')
ON CONFLICT (id) DO NOTHING;

INSERT INTO test_input_definitions
(id,test_definition_id,code,label,data_type,canonical_unit,required,sequence_no,constraints_json)
VALUES
('IN_NAWI_LOAD','TEST_NAWI_ACC','REFERENCE_LOAD','Reference load','NUMBER','kg',TRUE,10,'{"gt":0}'::jsonb),
('IN_NAWI_OBS','TEST_NAWI_ACC','OBSERVED_INDICATION','Observed indication','NUMBER','kg',TRUE,20,'{}'::jsonb)
ON CONFLICT (id) DO NOTHING;

COMMIT;
BEGIN;

-- Table 17 rows already validated in the Phoenix prototype source-derived data.
-- e values are stored in grams; n = Max / e. Conditions remain data, not executable SQL code.
INSERT INTO classification_rules
(id,rule_pack_id,code,accuracy_class,sequence_no,condition_json,outcome_json,source_section_id)
VALUES
('CL_NAWI_I_1','RP_NAWI_2026_09','CLASS_I','I',10,'{"e_min_g":0.001,"e_max_g":null,"n_min":50000,"n_max":null,"min_capacity_multiple_e":100}'::jsonb,'{"valid":true}'::jsonb,'SEC_LMGR_7A_T17'),
('CL_NAWI_II_1','RP_NAWI_2026_09','CLASS_II_LOW_E','II',20,'{"e_min_g":0.001,"e_max_g":0.05,"n_min":100,"n_max":100000,"min_capacity_multiple_e":20}'::jsonb,'{"valid":true}'::jsonb,'SEC_LMGR_7A_T17'),
('CL_NAWI_II_2','RP_NAWI_2026_09','CLASS_II_HIGH_E','II',21,'{"e_min_g":0.1,"e_max_g":null,"n_min":5000,"n_max":100000,"min_capacity_multiple_e":50}'::jsonb,'{"valid":true}'::jsonb,'SEC_LMGR_7A_T17'),
('CL_NAWI_III_1','RP_NAWI_2026_09','CLASS_III_LOW_E','III',30,'{"e_min_g":0.1,"e_max_g":2,"n_min":100,"n_max":10000,"min_capacity_multiple_e":20}'::jsonb,'{"valid":true}'::jsonb,'SEC_LMGR_7A_T17'),
('CL_NAWI_III_2','RP_NAWI_2026_09','CLASS_III_HIGH_E','III',31,'{"e_min_g":5,"e_max_g":null,"n_min":500,"n_max":10000,"min_capacity_multiple_e":20}'::jsonb,'{"valid":true}'::jsonb,'SEC_LMGR_7A_T17'),
('CL_NAWI_IV_1','RP_NAWI_2026_09','CLASS_IV','IV',40,'{"e_min_g":5,"e_max_g":null,"n_min":100,"n_max":1000,"min_capacity_multiple_e":10}'::jsonb,'{"valid":true}'::jsonb,'SEC_LMGR_7A_T17')
ON CONFLICT (id) DO NOTHING;

COMMIT;
BEGIN;

INSERT INTO tolerance_rules
(id,rule_pack_id,test_definition_id,code,accuracy_class,band_index,lower_bound,lower_inclusive,upper_bound,upper_inclusive,bound_basis,mpe_factor,mpe_expression,result_unit,verification_stage,source_section_id)
VALUES
('TOL_NAWI_I_1','RP_NAWI_2026_09','TEST_NAWI_ACC','I_B1','I',1,NULL,FALSE,50000,TRUE,'LOAD_E',0.5,'±0.5e','e','BOTH','SEC_LMGR_7A_T20'),
('TOL_NAWI_I_2','RP_NAWI_2026_09','TEST_NAWI_ACC','I_B2','I',2,50000,FALSE,200000,TRUE,'LOAD_E',1.0,'±1.0e','e','BOTH','SEC_LMGR_7A_T20'),
('TOL_NAWI_I_3','RP_NAWI_2026_09','TEST_NAWI_ACC','I_B3','I',3,200000,FALSE,NULL,TRUE,'LOAD_E',1.5,'±1.5e','e','BOTH','SEC_LMGR_7A_T20'),
('TOL_NAWI_II_1','RP_NAWI_2026_09','TEST_NAWI_ACC','II_B1','II',1,NULL,FALSE,5000,TRUE,'LOAD_E',0.5,'±0.5e','e','BOTH','SEC_LMGR_7A_T20'),
('TOL_NAWI_II_2','RP_NAWI_2026_09','TEST_NAWI_ACC','II_B2','II',2,5000,FALSE,20000,TRUE,'LOAD_E',1.0,'±1.0e','e','BOTH','SEC_LMGR_7A_T20'),
('TOL_NAWI_II_3','RP_NAWI_2026_09','TEST_NAWI_ACC','II_B3','II',3,20000,FALSE,100000,TRUE,'LOAD_E',1.5,'±1.5e','e','BOTH','SEC_LMGR_7A_T20'),
('TOL_NAWI_III_1','RP_NAWI_2026_09','TEST_NAWI_ACC','III_B1','III',1,NULL,FALSE,500,TRUE,'LOAD_E',0.5,'±0.5e','e','BOTH','SEC_LMGR_7A_T20'),
('TOL_NAWI_III_2','RP_NAWI_2026_09','TEST_NAWI_ACC','III_B2','III',2,500,FALSE,2000,TRUE,'LOAD_E',1.0,'±1.0e','e','BOTH','SEC_LMGR_7A_T20'),
('TOL_NAWI_III_3','RP_NAWI_2026_09','TEST_NAWI_ACC','III_B3','III',3,2000,FALSE,10000,TRUE,'LOAD_E',1.5,'±1.5e','e','BOTH','SEC_LMGR_7A_T20'),
('TOL_NAWI_IV_1','RP_NAWI_2026_09','TEST_NAWI_ACC','IV_B1','IV',1,NULL,FALSE,50,TRUE,'LOAD_E',0.5,'±0.5e','e','BOTH','SEC_LMGR_7A_T20'),
('TOL_NAWI_IV_2','RP_NAWI_2026_09','TEST_NAWI_ACC','IV_B2','IV',2,50,FALSE,200,TRUE,'LOAD_E',1.0,'±1.0e','e','BOTH','SEC_LMGR_7A_T20'),
('TOL_NAWI_IV_3','RP_NAWI_2026_09','TEST_NAWI_ACC','IV_B3','IV',3,200,FALSE,1000,TRUE,'LOAD_E',1.5,'±1.5e','e','BOTH','SEC_LMGR_7A_T20')
ON CONFLICT (id) DO NOTHING;

COMMIT;
BEGIN;

-- Rule 27 period mapping. The 24-month list reflects the Seventh Amendment Rules, 2025.
INSERT INTO verification_period_rules
(id,catalog_item_id,scope_code,period_months,effective_from,source_section_id,notes)
VALUES
('PER_BEAM_SCALE','CAT_7_B1','BEAM_SCALE',24,'2025-12-18','SEC_LMGR_2025_7_R27','Twenty-four months under amended Rule 27(2)(a).'),
('PER_COUNTER_MACHINE','CAT_7_B2','COUNTER_MACHINE',24,'2025-12-18','SEC_LMGR_2025_7_R27','Twenty-four months under amended Rule 27(2)(a).')
ON CONFLICT (id) DO NOTHING;

-- Generic residual period used by the current Phoenix NAWI prototype. This intentionally does not override categories specifically enumerated by Rule 27.
INSERT INTO verification_period_rules
(id,instrument_type_id,scope_code,period_months,effective_from,source_section_id,notes)
VALUES
('PER_NAWI_GENERIC','TYPE_NAWI','NAWI_GENERIC_RESIDUAL',12,'2011-04-01','SEC_LMGR_R27','Residual 12-month rule for a generic NAWI profile only when it is not a category with a different specific period.')
ON CONFLICT (id) DO NOTHING;

COMMIT;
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
