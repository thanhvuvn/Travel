CREATE SCHEMA IF NOT EXISTS vivu_private;
CREATE TABLE IF NOT EXISTS vivu_private.trip_details (
  trip_id text PRIMARY KEY REFERENCES public.itineraries(id) ON DELETE CASCADE,
  start_date text,
  interests text[] NOT NULL DEFAULT '{}',
  share_key text UNIQUE
);
