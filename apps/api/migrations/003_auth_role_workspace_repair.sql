-- Phoenix v0.5 auth/role-workspace repair.
-- Supports organizations awaiting Legal Metrology jurisdiction assignment
-- and instruments registered before that assignment is complete.

ALTER TABLE organizations
  ADD COLUMN IF NOT EXISTS jurisdiction_status TEXT NOT NULL DEFAULT 'PENDING_ASSIGNMENT';

UPDATE organizations
SET jurisdiction_status = CASE
  WHEN jurisdiction_id IS NULL THEN 'PENDING_ASSIGNMENT'
  ELSE 'ASSIGNED'
END;

ALTER TABLE instruments
  ALTER COLUMN jurisdiction_id DROP NOT NULL;

CREATE INDEX IF NOT EXISTS idx_organizations_jurisdiction_status
  ON organizations(jurisdiction_status);
