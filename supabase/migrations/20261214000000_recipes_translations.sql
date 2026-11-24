-- Add english translation columns to shared recipes catalog.
ALTER TABLE public.recipes
  ADD COLUMN IF NOT EXISTS title_en text,
  ADD COLUMN IF NOT EXISTS description_en text,
  ADD COLUMN IF NOT EXISTS ingredients_en jsonb,
  ADD COLUMN IF NOT EXISTS steps_en jsonb;
