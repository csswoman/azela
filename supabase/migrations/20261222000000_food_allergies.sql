-- Add structured allergies/intolerances array to user_food_preferences.
ALTER TABLE public.user_food_preferences
  ADD COLUMN IF NOT EXISTS allergies text[] NOT NULL DEFAULT '{}'
  CHECK (cardinality(allergies) <= 100);
