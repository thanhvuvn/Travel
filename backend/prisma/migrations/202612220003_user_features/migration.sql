ALTER TABLE vivu_private.trip_details ADD COLUMN IF NOT EXISTS extra_cost integer NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS vivu_private.user_lists (
 user_id text NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
 name text NOT NULL,
 entries text[] NOT NULL DEFAULT '{}',
 PRIMARY KEY (user_id, name)
);
