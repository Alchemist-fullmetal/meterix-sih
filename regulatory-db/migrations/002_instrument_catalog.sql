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
