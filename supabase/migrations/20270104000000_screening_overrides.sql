-- Check-up dates agreed with a clinician, external exams and review flags, shared by all of a user's devices.
-- Stored in a dedicated column, like care_prefs, so other cycle_config edits never overwrite it.
-- Access is covered by the existing owner-only policies of cycle_config.
ALTER TABLE public.cycle_config
  ADD COLUMN IF NOT EXISTS screening_overrides jsonb NOT NULL DEFAULT '{}'::jsonb;
