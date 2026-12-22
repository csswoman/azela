-- Visual kitchen: location, stock status, optional numeric quantity/unit, minimum,
-- catalog reference, and category on pantry_items.
-- Keeps UNIQUE(user_id, name), expires_at, and quantity (text) intact for compatibility.

ALTER TABLE public.pantry_items
  ADD COLUMN IF NOT EXISTS location text
    CHECK (location IS NULL OR location IN ('fridge', 'freezer', 'pantry')),
  ADD COLUMN IF NOT EXISTS stock_status text NOT NULL DEFAULT 'in_stock'
    CHECK (stock_status IN ('in_stock', 'low', 'out')),
  ADD COLUMN IF NOT EXISTS numeric_qty numeric(10, 3)
    CHECK (numeric_qty IS NULL OR numeric_qty >= 0),
  ADD COLUMN IF NOT EXISTS unit text
    CHECK (unit IS NULL OR char_length(unit) BETWEEN 1 AND 24),
  ADD COLUMN IF NOT EXISTS min_qty numeric(10, 3)
    CHECK (min_qty IS NULL OR min_qty >= 0),
  ADD COLUMN IF NOT EXISTS catalog_food_id text,
  ADD COLUMN IF NOT EXISTS category text
    CHECK (category IS NULL OR char_length(category) BETWEEN 1 AND 40),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS pantry_items_user_status_idx
  ON public.pantry_items (user_id, stock_status);

CREATE INDEX IF NOT EXISTS pantry_items_user_location_idx
  ON public.pantry_items (user_id, location);
