-- Saved weekly menus: a named snapshot of a week's meals (day 0 = Monday … 6 = Sunday)
-- that the user can apply to any other week from the planner.
CREATE TABLE IF NOT EXISTS public.meal_plan_templates (
  id         uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id    uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  name       text NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  -- [{ "day": 0, "slot": "breakfast", "title": "…", "ingredients": ["…"] }]
  meals      jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(meals) = 'array'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS meal_plan_templates_user_idx ON public.meal_plan_templates (user_id, created_at DESC);

ALTER TABLE public.meal_plan_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own meal plan templates" ON public.meal_plan_templates;
CREATE POLICY "Users manage own meal plan templates"
  ON public.meal_plan_templates FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
