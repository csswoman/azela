-- Treatment tracking expansion:
-- 1. Optional metadata on medications (reason, next_review_date, paused_since).
-- 2. Optional skip reason/note on medication_logs.
-- 3. Unified treatment events (pause, resume, feeling check-ins).
-- 4. Many-to-many link between medications and lab_results.
-- 5. Optional medication_id on doctor_questions.

ALTER TABLE public.medications
  ADD COLUMN IF NOT EXISTS reason text CHECK (reason IS NULL OR char_length(reason) <= 200),
  ADD COLUMN IF NOT EXISTS next_review_date date,
  ADD COLUMN IF NOT EXISTS paused_since date;

ALTER TABLE public.medication_logs
  ADD COLUMN IF NOT EXISTS skip_reason text CHECK (
    skip_reason IS NULL OR skip_reason IN (
      'forgot', 'side_effects', 'ran_out', 'cost', 'travel', 'doctor_advised', 'other'
    )
  ),
  ADD COLUMN IF NOT EXISTS skip_note text CHECK (skip_note IS NULL OR char_length(skip_note) <= 500);

CREATE TABLE IF NOT EXISTS public.medication_events (
  id             uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id        uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  medication_id  uuid REFERENCES public.medications(id) ON DELETE CASCADE NOT NULL,
  date           date NOT NULL,
  kind           text NOT NULL CHECK (kind IN ('pause', 'resume', 'feeling')),
  feeling        text CHECK (feeling IS NULL OR feeling IN ('very_well', 'well', 'neutral', 'uncomfortable', 'worse')),
  note           text CHECK (note IS NULL OR char_length(note) <= 1000),
  created_at     timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS medication_events_user_med_date_idx
  ON public.medication_events (user_id, medication_id, date DESC);
ALTER TABLE public.medication_events ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'medication_events' AND policyname = 'Users manage own medication events'
  ) THEN
    CREATE POLICY "Users manage own medication events" ON public.medication_events FOR ALL
      USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.medication_lab_links (
  id             uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id        uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  medication_id  uuid REFERENCES public.medications(id) ON DELETE CASCADE NOT NULL,
  lab_result_id  uuid REFERENCES public.lab_results(id) ON DELETE CASCADE NOT NULL,
  note           text CHECK (note IS NULL OR char_length(note) <= 300),
  created_at     timestamptz DEFAULT now(),
  UNIQUE (medication_id, lab_result_id)
);
CREATE INDEX IF NOT EXISTS medication_lab_links_user_med_idx
  ON public.medication_lab_links (user_id, medication_id);
ALTER TABLE public.medication_lab_links ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'medication_lab_links' AND policyname = 'Users manage own medication lab links'
  ) THEN
    CREATE POLICY "Users manage own medication lab links" ON public.medication_lab_links FOR ALL
      USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;

ALTER TABLE public.doctor_questions
  ADD COLUMN IF NOT EXISTS medication_id uuid REFERENCES public.medications(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS doctor_questions_user_med_idx
  ON public.doctor_questions (user_id, medication_id) WHERE medication_id IS NOT NULL;
