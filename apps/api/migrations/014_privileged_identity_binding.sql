-- Meterix V1.6 privileged identity binding.
-- Officer invite codes are bound to a complete official identity, and privileged
-- accounts retain the verified identity used when they were provisioned.

ALTER TABLE officer_registration_invites
  ADD COLUMN IF NOT EXISTS identity_bound BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS intended_display_name TEXT,
  ADD COLUMN IF NOT EXISTS intended_employee_id TEXT,
  ADD COLUMN IF NOT EXISTS intended_phone_number TEXT,
  ADD COLUMN IF NOT EXISTS intended_designation TEXT,
  ADD COLUMN IF NOT EXISTS intended_department TEXT;

CREATE INDEX IF NOT EXISTS idx_officer_invites_intended_employee
  ON officer_registration_invites(intended_employee_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'officer_invite_bound_identity_check'
  ) THEN
    ALTER TABLE officer_registration_invites
      ADD CONSTRAINT officer_invite_bound_identity_check CHECK (
        identity_bound = FALSE OR (
          intended_normalized_email IS NOT NULL AND
          intended_display_name IS NOT NULL AND
          intended_employee_id IS NOT NULL AND
          intended_phone_number IS NOT NULL AND
          intended_designation IS NOT NULL AND
          intended_department IS NOT NULL
        )
      );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS privileged_user_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  employee_id TEXT UNIQUE NOT NULL,
  phone_number TEXT NOT NULL,
  designation TEXT NOT NULL,
  department TEXT NOT NULL,
  verification_method TEXT NOT NULL CHECK (verification_method IN ('BOOTSTRAP','OFFICER_INVITE','ADMIN_PROVISIONED','TEST_FIXTURE','LEGACY_MIGRATION')),
  invite_id TEXT UNIQUE REFERENCES officer_registration_invites(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_privileged_profiles_method
  ON privileged_user_profiles(verification_method, verified_at DESC);
