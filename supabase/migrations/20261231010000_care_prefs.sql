-- Personal care layout preferences ("Azela a mi manera", block 06).
-- Stored in a dedicated column so older clients updating `display_prefs` never overwrite these keys.
ALTER TABLE public.cycle_config
  ADD COLUMN IF NOT EXISTS care_prefs jsonb NOT NULL DEFAULT '{}'::jsonb;
