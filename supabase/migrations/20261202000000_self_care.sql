CREATE TABLE public.self_care_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('morning', 'evening', 'product')),
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 120),
  details text NOT NULL DEFAULT '' CHECK (length(details) <= 2000),
  entry_date date,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX self_care_entries_user_idx ON public.self_care_entries (user_id, created_at DESC);
ALTER TABLE public.self_care_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own self care entries" ON public.self_care_entries
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
