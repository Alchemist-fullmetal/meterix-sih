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
