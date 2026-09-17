-- Phoenix v0.5.0 baseline schema.
-- PostgreSQL is authoritative. pg-mem is reserved for automated tests only.

CREATE TABLE IF NOT EXISTS jurisdictions (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  district TEXT NOT NULL,
  state TEXT NOT NULL,
  parent_id TEXT REFERENCES jurisdictions(id),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  district TEXT NOT NULL,
  state TEXT NOT NULL,
  address TEXT NOT NULL,
  jurisdiction_id TEXT REFERENCES jurisdictions(id),
  jurisdiction_status TEXT NOT NULL DEFAULT 'PENDING_ASSIGNMENT',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  normalized_email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS verification_scopes (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  instrument_type TEXT NOT NULL,
  jurisdiction_id TEXT NOT NULL REFERENCES jurisdictions(id),
  can_verify BOOLEAN NOT NULL DEFAULT TRUE,
  effective_from TIMESTAMPTZ NOT NULL,
  effective_until TIMESTAMPTZ,
  UNIQUE (organization_id, instrument_type, jurisdiction_id)
);

CREATE TABLE IF NOT EXISTS instruments (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  owner_name TEXT NOT NULL,
  establishment_name TEXT NOT NULL,
  type TEXT NOT NULL,
  manufacturer TEXT NOT NULL,
  model TEXT NOT NULL,
  serial_number TEXT UNIQUE NOT NULL,
  max_capacity TEXT NOT NULL,
  capacity_value DOUBLE PRECISION,
  capacity_unit TEXT,
  minimum_capacity_value DOUBLE PRECISION,
  verification_scale_interval DOUBLE PRECISION,
  scale_interval DOUBLE PRECISION,
  accuracy_class TEXT,
  model_approval_reference TEXT,
  location TEXT NOT NULL,
  installation_address TEXT,
  district TEXT NOT NULL,
  state TEXT NOT NULL,
  jurisdiction_id TEXT REFERENCES jurisdictions(id),
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS applications (
  id TEXT PRIMARY KEY,
  instrument_id TEXT NOT NULL REFERENCES instruments(id),
  verification_type TEXT NOT NULL,
  status TEXT NOT NULL,
  jurisdiction_id TEXT NOT NULL REFERENCES jurisdictions(id),
  scheduled_for TIMESTAMPTZ,
  assigned_officer_id TEXT REFERENCES users(id),
  rule_profile_code TEXT,
  rule_profile_version TEXT,
  returned_reason TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS application_documents (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL REFERENCES applications(id),
  kind TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  storage_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'UPLOADED',
  review_note TEXT,
  uploaded_by TEXT NOT NULL REFERENCES users(id),
  reviewed_by TEXT REFERENCES users(id),
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS rule_profiles (
  code TEXT NOT NULL,
  version TEXT NOT NULL,
  name TEXT NOT NULL,
  instrument_type TEXT NOT NULL,
  authority TEXT NOT NULL,
  source_reference TEXT,
  effective_from TIMESTAMPTZ NOT NULL,
  effective_until TIMESTAMPTZ,
  legal_status TEXT NOT NULL,
  disclaimer TEXT NOT NULL,
  validity_months INTEGER NOT NULL,
  template_json TEXT NOT NULL,
  points_json TEXT NOT NULL,
  PRIMARY KEY (code, version)
);

CREATE TABLE IF NOT EXISTS document_requirements (
  id TEXT PRIMARY KEY,
  verification_type TEXT NOT NULL,
  instrument_type TEXT NOT NULL,
  document_kind TEXT NOT NULL,
  required BOOLEAN NOT NULL DEFAULT TRUE,
  effective_from TIMESTAMPTZ NOT NULL,
  effective_until TIMESTAMPTZ,
  rule_profile_code TEXT,
  rule_profile_version TEXT,
  disclaimer TEXT
);

CREATE TABLE IF NOT EXISTS inspections (
  id TEXT PRIMARY KEY,
  application_id TEXT UNIQUE NOT NULL REFERENCES applications(id),
  officer_id TEXT NOT NULL REFERENCES users(id),
  started_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ,
  notes TEXT,
  gps_latitude DOUBLE PRECISION,
  gps_longitude DOUBLE PRECISION,
  gps_accuracy_meters DOUBLE PRECISION,
  gps_captured_at TIMESTAMPTZ,
  serial_matched BOOLEAN NOT NULL DEFAULT FALSE,
  seal_checked BOOLEAN NOT NULL DEFAULT FALSE,
  visual_inspection_passed BOOLEAN NOT NULL DEFAULT FALSE,
  repeatability_passed BOOLEAN NOT NULL DEFAULT FALSE,
  eccentric_loading_passed BOOLEAN NOT NULL DEFAULT FALSE,
  discrimination_passed BOOLEAN NOT NULL DEFAULT FALSE,
  overall_result TEXT,
  rule_profile_code TEXT NOT NULL,
  rule_profile_version TEXT NOT NULL,
  rule_snapshot_json TEXT NOT NULL,
  rule_snapshot_hash TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inspection_measurements (
  id TEXT PRIMARY KEY,
  inspection_id TEXT NOT NULL REFERENCES inspections(id),
  section_code TEXT,
  point_code TEXT,
  nominal_value_kg DOUBLE PRECISION NOT NULL,
  observed_value_kg DOUBLE PRECISION NOT NULL,
  error_grams DOUBLE PRECISION NOT NULL,
  allowed_error_grams DOUBLE PRECISION NOT NULL,
  passed BOOLEAN NOT NULL
);

CREATE TABLE IF NOT EXISTS inspection_evidence (
  id TEXT PRIMARY KEY,
  inspection_id TEXT NOT NULL REFERENCES inspections(id),
  kind TEXT NOT NULL,
  storage_key TEXT NOT NULL,
  original_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  captured_at TIMESTAMPTZ,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  captured_latitude DOUBLE PRECISION,
  captured_longitude DOUBLE PRECISION,
  captured_accuracy_meters DOUBLE PRECISION,
  created_by TEXT NOT NULL REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS certificates (
  id TEXT PRIMARY KEY,
  certificate_number TEXT UNIQUE NOT NULL,
  application_id TEXT UNIQUE NOT NULL REFERENCES applications(id),
  instrument_id TEXT NOT NULL REFERENCES instruments(id),
  issued_at TIMESTAMPTZ NOT NULL,
  valid_until TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL,
  snapshot_json TEXT NOT NULL,
  snapshot_sha256 TEXT NOT NULL,
  signature TEXT NOT NULL,
  pdf_storage_key TEXT,
  pdf_sha256 TEXT,
  revoked_reason TEXT,
  revoked_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS audit_events (
  id TEXT PRIMARY KEY,
  sequence_number INTEGER UNIQUE NOT NULL,
  actor_user_id TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  details_json TEXT NOT NULL,
  previous_hash TEXT,
  event_hash TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_chain_state (
  id INTEGER PRIMARY KEY,
  last_sequence INTEGER NOT NULL DEFAULT 0,
  last_hash TEXT
);

CREATE TABLE IF NOT EXISTS idempotency_keys (
  key TEXT PRIMARY KEY,
  actor_user_id TEXT NOT NULL,
  operation TEXT NOT NULL,
  entity_id TEXT,
  response_json TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_applications_status ON applications(status);
CREATE INDEX IF NOT EXISTS idx_applications_jurisdiction ON applications(jurisdiction_id);
CREATE INDEX IF NOT EXISTS idx_applications_assignee ON applications(assigned_officer_id);
CREATE INDEX IF NOT EXISTS idx_instruments_organization ON instruments(organization_id);
CREATE INDEX IF NOT EXISTS idx_documents_application ON application_documents(application_id);
CREATE INDEX IF NOT EXISTS idx_evidence_inspection ON inspection_evidence(inspection_id);
CREATE INDEX IF NOT EXISTS idx_audit_sequence ON audit_events(sequence_number);
