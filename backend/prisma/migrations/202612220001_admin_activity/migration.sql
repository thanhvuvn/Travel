CREATE SCHEMA IF NOT EXISTS vivu_private;
CREATE TABLE IF NOT EXISTS vivu_private.admin_activity (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id text NOT NULL,
  actor_name text NOT NULL,
  action text NOT NULL,
  target_id text NOT NULL,
  target_name text NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS activity_target ON vivu_private.admin_activity (target_id, id DESC);
