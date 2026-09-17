CREATE TABLE IF NOT EXISTS public.regulatory_seed_history (
  seed_file TEXT PRIMARY KEY,
  sha256 TEXT NOT NULL,
  importer_version TEXT NOT NULL,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.api_request_log ADD COLUMN IF NOT EXISTS error_code TEXT;
ALTER TABLE public.api_request_log ADD COLUMN IF NOT EXISTS user_role TEXT;
ALTER TABLE public.api_request_log ADD COLUMN IF NOT EXISTS organization_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_api_request_log_request_id ON public.api_request_log(request_id);
CREATE INDEX IF NOT EXISTS idx_api_request_log_user_created ON public.api_request_log(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_api_request_log_org_created ON public.api_request_log(organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_unread_user ON public.notifications(user_id, created_at DESC) WHERE read_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_notifications_unread_org ON public.notifications(organization_id, created_at DESC) WHERE read_at IS NULL;
