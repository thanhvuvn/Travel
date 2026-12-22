CREATE SCHEMA IF NOT EXISTS vivu_private;
CREATE TABLE IF NOT EXISTS vivu_private.revoked_sessions (
  session_id text PRIMARY KEY,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS session_expiry ON vivu_private.revoked_sessions(expires_at);
CREATE TABLE IF NOT EXISTS vivu_private.security_limits (
  bucket text PRIMARY KEY,
  requests integer NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS limit_expiry ON vivu_private.security_limits(expires_at);
ALTER TABLE vivu_private.trip_details ADD COLUMN IF NOT EXISTS share_expires_at timestamptz;
UPDATE vivu_private.trip_details SET share_expires_at = now() + interval '7 days' WHERE share_key IS NOT NULL AND share_expires_at IS NULL;
ALTER TABLE vivu_private.admin_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE vivu_private.trip_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE vivu_private.user_lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE vivu_private.revoked_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE vivu_private.security_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.places ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suggestions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.itineraries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.itinerary_items ENABLE ROW LEVEL SECURITY;
