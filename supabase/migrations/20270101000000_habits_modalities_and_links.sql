-- Block 07: Habits modalities, scheduling, goal history, pause/archive, and stable activity links.
-- Incremental and backwards-compatible with existing habits and habit_logs rows.
-- Note: habits.goal and habit_logs.value are already numeric (supporting decimals and scales).

ALTER TABLE public.habits
  ADD COLUMN IF NOT EXISTS tracking_mode text NOT NULL DEFAULT 'boolean',
  ADD COLUMN IF NOT EXISTS icon text,
  ADD COLUMN IF NOT EXISTS color text,
  ADD COLUMN IF NOT EXISTS days_of_week integer[],
  ADD COLUMN IF NOT EXISTS time_of_day text,
  ADD COLUMN IF NOT EXISTS weekly_target integer,
  ADD COLUMN IF NOT EXISTS scale_labels jsonb,
  ADD COLUMN IF NOT EXISTS effective_from date,
  ADD COLUMN IF NOT EXISTS goal_history jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS paused_until date,
  ADD COLUMN IF NOT EXISTS archived_at timestamptz,
  ADD COLUMN IF NOT EXISTS linked_activity_type text,
  ADD COLUMN IF NOT EXISTS linked_activity_id text,
  ADD COLUMN IF NOT EXISTS linked_activity_rule text,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'habits_tracking_mode_check'
  ) THEN
    ALTER TABLE public.habits
      ADD CONSTRAINT habits_tracking_mode_check
      CHECK (tracking_mode IN ('boolean', 'quantity', 'weekly', 'scale', 'avoid', 'routine'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'habits_time_of_day_check'
  ) THEN
    ALTER TABLE public.habits
      ADD CONSTRAINT habits_time_of_day_check
      CHECK (time_of_day IS NULL OR time_of_day IN ('morning', 'afternoon', 'evening', 'anytime'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'habits_linked_activity_type_check'
  ) THEN
    ALTER TABLE public.habits
      ADD CONSTRAINT habits_linked_activity_type_check
      CHECK (
        linked_activity_type IS NULL
        OR linked_activity_type IN ('workout', 'sleep', 'water', 'mindfulness', 'skincare', 'meal')
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'habits_linked_activity_rule_check'
  ) THEN
    ALTER TABLE public.habits
      ADD CONSTRAINT habits_linked_activity_rule_check
      CHECK (
        linked_activity_rule IS NULL
        OR linked_activity_rule IN ('sum_duration', 'count', 'resolved_sleep', 'routine_done')
      );
  END IF;
END $$;

ALTER TABLE public.habit_logs
  ADD COLUMN IF NOT EXISTS status text,
  ADD COLUMN IF NOT EXISTS step_details jsonb,
  ADD COLUMN IF NOT EXISTS note text,
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'habit_logs_status_check'
  ) THEN
    ALTER TABLE public.habit_logs
      ADD CONSTRAINT habit_logs_status_check
      CHECK (status IS NULL OR status IN ('pending', 'partial', 'done', 'skipped', 'rest', 'unlogged'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'habit_logs_source_check'
  ) THEN
    ALTER TABLE public.habit_logs
      ADD CONSTRAINT habit_logs_source_check
      CHECK (source IN ('manual', 'derived'));
  END IF;
END $$;
