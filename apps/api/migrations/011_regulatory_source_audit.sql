-- Phoenix Backend 1.0.1 regulatory source-audit/consolidation schema.
-- Adds a normalized representation of general provisions (Rules/Schedules) and
-- explicit source-gap tracking. Runtime regulatory seeds remain immutable.
CREATE SCHEMA IF NOT EXISTS regulatory;
SET search_path TO regulatory, public;

CREATE TABLE IF NOT EXISTS regulatory_provisions (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES regulatory_documents(id) ON DELETE RESTRICT,
  provision_type TEXT NOT NULL CHECK (provision_type IN ('CHAPTER','RULE','SCHEDULE','FORM','REGISTER','FEE','FORMAT')),
  provision_number TEXT NOT NULL,
  parent_provision_id TEXT REFERENCES regulatory_provisions(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  current_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (current_status IN ('ACTIVE','AMENDED','OMITTED','SUPERSEDED')),
  effective_from DATE,
  effective_until DATE,
  source_section_id TEXT REFERENCES regulatory_sections(id) ON DELETE SET NULL,
  source_locator TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(document_id, provision_type, provision_number),
  CHECK (effective_until IS NULL OR effective_from IS NULL OR effective_until >= effective_from)
);

CREATE TABLE IF NOT EXISTS regulatory_source_gaps (
  id TEXT PRIMARY KEY,
  document_id TEXT REFERENCES regulatory_documents(id) ON DELETE RESTRICT,
  gap_type TEXT NOT NULL CHECK (gap_type IN (
    'SOURCE_TEXT_UNRESOLVED','METADATA_MISSING','STRUCTURING_PARTIAL','EVALUATOR_PENDING',
    'CORRIGENDUM_PENDING','SOURCE_HASH_MISSING'
  )),
  description TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('LOW','MEDIUM','HIGH','BLOCKING')),
  blocks_activation BOOLEAN NOT NULL DEFAULT FALSE,
  resolved BOOLEAN NOT NULL DEFAULT FALSE,
  resolution_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS regulatory_source_audit_snapshots (
  id TEXT PRIMARY KEY,
  primary_index_url TEXT NOT NULL,
  checked_on DATE NOT NULL,
  official_last_updated_on DATE,
  expected_entries INTEGER NOT NULL CHECK (expected_entries >= 0),
  observed_entries INTEGER NOT NULL CHECK (observed_entries >= 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reg_provisions_type_number
  ON regulatory_provisions(provision_type, provision_number);
CREATE INDEX IF NOT EXISTS idx_reg_provisions_current
  ON regulatory_provisions(current_status, effective_from, effective_until);
CREATE INDEX IF NOT EXISTS idx_reg_source_gaps_open
  ON regulatory_source_gaps(resolved, blocks_activation, severity);
CREATE INDEX IF NOT EXISTS idx_reg_source_audit_date
  ON regulatory_source_audit_snapshots(checked_on DESC);

RESET search_path;
