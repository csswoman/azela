-- Block 05: Extend meal_analyses to distinguish preliminary AI analyses from confirmed meal intakes,
-- keep legacy records identified, support title-only manual logs without AI, and prevent duplicates.

ALTER TABLE public.meal_analyses
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'legacy'
    CHECK (status IN ('legacy', 'preliminary', 'confirmed')),
  ADD COLUMN IF NOT EXISTS consumed_date date,
  ADD COLUMN IF NOT EXISTS consumed_time text
    CHECK (consumed_time IS NULL OR consumed_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  ADD COLUMN IF NOT EXISTS slot text
    CHECK (slot IS NULL OR slot IN ('breakfast', 'lunch', 'snack', 'dinner')),
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'legacy'
    CHECK (source IN ('legacy', 'photo', 'text', 'barcode', 'plate', 'frequent', 'plan', 'repeat', 'manual')),
  ADD COLUMN IF NOT EXISTS title text
    CHECK (title IS NULL OR char_length(title) <= 160),
  ADD COLUMN IF NOT EXISTS servings numeric(6,2) NOT NULL DEFAULT 1
    CHECK (servings > 0 AND servings <= 50),
  ADD COLUMN IF NOT EXISTS plan_entry_id uuid
    REFERENCES public.meal_plan_entries(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS operation_key text
    CHECK (operation_key IS NULL OR char_length(operation_key) <= 120),
  ADD COLUMN IF NOT EXISTS feeling text
    CHECK (feeling IS NULL OR feeling IN ('hungry', 'comfortable', 'very_full')),
  ADD COLUMN IF NOT EXISTS notes text
    CHECK (notes IS NULL OR char_length(notes) <= 500);

-- Allow manual/title-only intake rows that carry no AI result or raw reply.
ALTER TABLE public.meal_analyses
  DROP CONSTRAINT IF EXISTS meal_analyses_check;

ALTER TABLE public.meal_analyses
  ADD CONSTRAINT meal_analyses_content_check
  CHECK (result IS NOT NULL OR raw IS NOT NULL OR (title IS NOT NULL AND char_length(btrim(title)) > 0));

-- Idempotency key per user so double-taps or retries cannot duplicate an intake.
CREATE UNIQUE INDEX IF NOT EXISTS meal_analyses_user_operation_key_idx
  ON public.meal_analyses (user_id, operation_key)
  WHERE operation_key IS NOT NULL;

-- Fast range reads by local consumption date (without thumbnails).
CREATE INDEX IF NOT EXISTS meal_analyses_user_consumed_date_idx
  ON public.meal_analyses (user_id, consumed_date DESC, consumed_time DESC);
