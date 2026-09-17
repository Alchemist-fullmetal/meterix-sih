-- Phoenix Backend 1.0.2: current Rule 27 verification policy and source-derived
-- operational applicability. This schema intentionally separates legal-policy
-- conditions from instrument-specific automatic measurement evaluators.
CREATE SCHEMA IF NOT EXISTS regulatory;
SET search_path TO regulatory, public;

ALTER TABLE verification_period_rules
  ADD COLUMN IF NOT EXISTS condition_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS priority INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_default BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS source_document_id TEXT REFERENCES regulatory_documents(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_verification_period_resolution
  ON verification_period_rules(instrument_type_id, catalog_item_id, is_default, priority DESC, effective_from DESC);

CREATE TABLE IF NOT EXISTS verification_obligation_rules (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  rule_kind TEXT NOT NULL CHECK (rule_kind IN (
    'VERIFICATION_SCOPE','REVERIFICATION_EXEMPTION','FIRST_VERIFICATION_LOCATION',
    'REVERIFICATION_TRIGGER','PERIOD_POLICY','SPECIAL_PERIOD_POLICY','TEST_METHOD'
  )),
  title TEXT NOT NULL,
  applies_to_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  condition_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  outcome_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  priority INTEGER NOT NULL DEFAULT 0,
  effective_from DATE,
  effective_until DATE,
  source_document_id TEXT NOT NULL REFERENCES regulatory_documents(id) ON DELETE RESTRICT,
  source_section_id TEXT REFERENCES regulatory_sections(id) ON DELETE SET NULL,
  review_status TEXT NOT NULL DEFAULT 'STRUCTURED' CHECK (review_status IN ('STRUCTURED','REVIEWED','ACTIVE')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (effective_until IS NULL OR effective_from IS NULL OR effective_until >= effective_from)
);

CREATE INDEX IF NOT EXISTS idx_verification_obligation_current
  ON verification_obligation_rules(rule_kind, review_status, effective_from, effective_until, priority DESC);

RESET search_path;
