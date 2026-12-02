-- Skincare view: products carry their concentration, routine slots, body zones and pause state.
-- `routine_times` says in which routine (morning/evening) a product is a step, and the
-- `*_position` columns keep the step order inside each routine.
ALTER TABLE public.self_care_entries
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'other'
    CHECK (category IN ('cleanser', 'treatment', 'exfoliant', 'hydration', 'sunscreen', 'night', 'other')),
  ADD COLUMN IF NOT EXISTS concentration text NOT NULL DEFAULT ''
    CHECK (length(concentration) <= 20),
  ADD COLUMN IF NOT EXISTS routine_times text[] NOT NULL DEFAULT '{}'
    CHECK (routine_times <@ ARRAY['morning', 'evening']::text[]),
  ADD COLUMN IF NOT EXISTS zones text[] NOT NULL DEFAULT '{}'
    CHECK (zones <@ ARRAY['face', 'neck', 'armpits', 'folds', 'chest', 'back', 'scalp', 'other']::text[]),
  ADD COLUMN IF NOT EXISTS paused_at date,
  ADD COLUMN IF NOT EXISTS morning_position smallint,
  ADD COLUMN IF NOT EXISTS evening_position smallint;

-- Zones the user marks as the ones she cares for (one row per user).
CREATE TABLE IF NOT EXISTS public.skin_care_zones (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  zones text[] NOT NULL DEFAULT '{}'
    CHECK (zones <@ ARRAY['face', 'neck', 'armpits', 'folds', 'chest', 'back', 'scalp', 'other']::text[]),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.skin_care_zones ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own skin care zones" ON public.skin_care_zones
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
