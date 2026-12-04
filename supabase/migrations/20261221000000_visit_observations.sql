CREATE TABLE public.visit_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  symptom_key text NOT NULL CHECK (char_length(symptom_key) BETWEEN 1 AND 160),
  start_date date NOT NULL,
  end_date date NOT NULL,
  days_present integer NOT NULL,
  days_evaluated integer NOT NULL,
  question text NOT NULL DEFAULT '' CHECK (char_length(question) <= 500),
  include_in_report boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (days_present BETWEEN 1 AND days_evaluated),
  CHECK (days_evaluated <= end_date - start_date + 1),
  UNIQUE (user_id, symptom_key, start_date, end_date)
);

ALTER TABLE public.visit_observations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.visit_observations FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.visit_observations TO authenticated;
CREATE POLICY "Users manage own visit observations" ON public.visit_observations FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
