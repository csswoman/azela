-- Optional budget tier on recipes for filtering by cost.
ALTER TABLE public.recipes
  ADD COLUMN IF NOT EXISTS budget text
  CHECK (budget IS NULL OR budget IN ('low', 'medium', 'high'));
