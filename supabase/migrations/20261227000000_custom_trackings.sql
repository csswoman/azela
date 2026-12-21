-- Temporary personalized tracking windows ("Mis seguimientos").
-- Stores each user's active, completed, or archived observation periods
-- so they sync across devices while keeping local offline-first caching.

CREATE TABLE IF NOT EXISTS public.custom_trackings (
  id             uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id        uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  template_id    text NOT NULL CHECK (
    template_id IN ('acne', 'fatigue', 'bloating', 'treatment', 'menstrual_pain', 'custom')
  ),
  title          text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
  symptom_keys   text[] NOT NULL DEFAULT '{}'::text[],
  data_sources   text[] NOT NULL DEFAULT ARRAY['symptoms']::text[],
  duration_value integer NOT NULL CHECK (duration_value BETWEEN 1 AND 365),
  duration_unit  text NOT NULL CHECK (duration_unit IN ('days', 'weeks', 'cycles')),
  start_date     date NOT NULL,
  status         text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'archived')),
  completed_at   date,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS custom_trackings_user_created_idx
  ON public.custom_trackings (user_id, created_at DESC);

ALTER TABLE public.custom_trackings ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'custom_trackings' AND policyname = 'Users manage own custom trackings'
  ) THEN
    CREATE POLICY "Users manage own custom trackings" ON public.custom_trackings FOR ALL
      USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;
