alter table public.cycle_config
  add column if not exists calorie_goal integer
  check (calorie_goal >= 1200);
