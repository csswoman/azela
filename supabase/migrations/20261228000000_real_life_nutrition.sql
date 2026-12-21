-- Real-life nutrition: pantry expiry, servings/batch/leftovers on meal plan,
-- frequent meals, household settings (servings + weekly budget), and grocery item prices.
-- All user data is private (RLS on user_id).

ALTER TABLE public.pantry_items
  ADD COLUMN IF NOT EXISTS expires_at date,
  ADD COLUMN IF NOT EXISTS quantity text;

ALTER TABLE public.meal_plan_entries
  ADD COLUMN IF NOT EXISTS servings integer NOT NULL DEFAULT 1
    CHECK (servings > 0 AND servings <= 20),
  ADD COLUMN IF NOT EXISTS batch_group text,
  ADD COLUMN IF NOT EXISTS leftovers_from uuid REFERENCES public.meal_plan_entries(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS leftovers_note text;

CREATE INDEX IF NOT EXISTS meal_plan_entries_leftovers_idx
  ON public.meal_plan_entries (leftovers_from)
  WHERE leftovers_from IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.frequent_meals (
  id               uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id          uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  slot             text NOT NULL CHECK (slot IN ('breakfast', 'lunch', 'snack', 'dinner')),
  title            text NOT NULL,
  ingredients      jsonb NOT NULL DEFAULT '[]'::jsonb,
  ready_in_minutes integer CHECK (ready_in_minutes IS NULL OR ready_in_minutes > 0),
  recipe_id        uuid REFERENCES public.recipes(id) ON DELETE SET NULL,
  use_count        integer NOT NULL DEFAULT 0 CHECK (use_count >= 0),
  last_used_at     timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS frequent_meals_user_idx
  ON public.frequent_meals (user_id, use_count DESC, last_used_at DESC NULLS LAST);

CREATE TABLE IF NOT EXISTS public.nutrition_household_settings (
  user_id          uuid REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  default_servings integer NOT NULL DEFAULT 1 CHECK (default_servings > 0 AND default_servings <= 20),
  weekly_budget    numeric(10, 2) CHECK (weekly_budget IS NULL OR weekly_budget >= 0),
  currency         text NOT NULL DEFAULT 'USD' CHECK (char_length(currency) BETWEEN 1 AND 8),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.grocery_item_prices (
  user_id    uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  item_key   text NOT NULL,
  unit_price numeric(10, 2) NOT NULL CHECK (unit_price >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, item_key)
);

ALTER TABLE public.frequent_meals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nutrition_household_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grocery_item_prices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own frequent meals" ON public.frequent_meals;
CREATE POLICY "Users manage own frequent meals"
  ON public.frequent_meals FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users manage own household settings" ON public.nutrition_household_settings;
CREATE POLICY "Users manage own household settings"
  ON public.nutrition_household_settings FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users manage own grocery item prices" ON public.grocery_item_prices;
CREATE POLICY "Users manage own grocery item prices"
  ON public.grocery_item_prices FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
