-- Meterix V1.6 final verification gate.
-- 1) Make the minimum application evidence policy apply to every instrument family,
--    not only the legacy NAWI alias.
-- 2) Record an explicit administrative verification review before certificate issuance.

INSERT INTO document_requirements
  (id, verification_type, instrument_type, document_kind, required, effective_from, disclaimer)
VALUES
  ('req-all-init-invoice', 'INITIAL', '*', 'PURCHASE_INVOICE', TRUE, '2026-09-17T00:00:00.000Z', 'Required application evidence for all direct instrument families.'),
  ('req-all-init-model', 'INITIAL', '*', 'MODEL_APPROVAL', TRUE, '2026-09-17T00:00:00.000Z', 'Required application evidence for all direct instrument families.'),
  ('req-all-reverify-prev', 'REVERIFICATION', '*', 'PREVIOUS_CERTIFICATE', TRUE, '2026-09-17T00:00:00.000Z', 'Required re-verification evidence for all direct instrument families.')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE inspections ADD COLUMN IF NOT EXISTS admin_verified_by TEXT REFERENCES users(id);
ALTER TABLE inspections ADD COLUMN IF NOT EXISTS admin_verified_at TIMESTAMPTZ;
ALTER TABLE inspections ADD COLUMN IF NOT EXISTS admin_verification_note TEXT;

CREATE INDEX IF NOT EXISTS idx_inspections_admin_verified_at ON inspections(admin_verified_at);
