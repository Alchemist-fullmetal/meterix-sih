BEGIN;

-- Some amendments (notably Rule 27A for gas-related meters) specify different
-- initial and subsequent re-verification periods. The legacy period table stores
-- one period only, so keep those special provisions in a normalized table.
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

-- Store clause/table-level source provenance for structured criteria. This is
-- deliberately independent of runtime ACTIVE status so extracted rules can be
-- reviewed before they influence a legal result.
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

CREATE INDEX IF NOT EXISTS idx_special_period_family ON special_reverification_period_rules(family_code,meter_type,subtype,effective_from);
CREATE INDEX IF NOT EXISTS idx_extraction_prov_entity ON extraction_provenance(entity_table,entity_id);

COMMIT;
