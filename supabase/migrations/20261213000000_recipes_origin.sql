-- Catalog origin for filtering (lowercase slugs, e.g. 'peru', 'arequipa'). Nullable: existing rows stay untouched.
ALTER TABLE public.recipes
  ADD COLUMN IF NOT EXISTS country text CHECK (country IS NULL OR country ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  ADD COLUMN IF NOT EXISTS region  text CHECK (region  IS NULL OR region  ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
CREATE INDEX IF NOT EXISTS recipes_country_idx ON public.recipes (country) WHERE country IS NOT NULL;
