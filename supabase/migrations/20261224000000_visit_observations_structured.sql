ALTER TABLE public.visit_observations
  ALTER COLUMN symptom_key DROP NOT NULL,
  ALTER COLUMN start_date DROP NOT NULL,
  ALTER COLUMN end_date DROP NOT NULL,
  ALTER COLUMN days_present DROP NOT NULL,
  ALTER COLUMN days_evaluated DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS kind text CHECK (kind IS NULL OR kind IN ('medication_adjustment', 'study_request', 'general_indication', 'referral')),
  ADD COLUMN IF NOT EXISTS next_appointment_date date;
