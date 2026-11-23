-- Bind queued writes to the account that created them, even across a session change.
CREATE FUNCTION public.sync_owned_daily_log(p_user_id uuid, p_date date, p_patch jsonb)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'Account mismatch' USING ERRCODE = '42501';
  END IF;
  PERFORM public.patch_daily_log_with_stress(p_date, p_patch);
END $$;

REVOKE ALL ON FUNCTION public.sync_owned_daily_log(uuid, date, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sync_owned_daily_log(uuid, date, jsonb) TO authenticated;

CREATE FUNCTION public.save_cycle_setup(
  p_user_id uuid, p_periods jsonb, p_cycle_length integer,
  p_workout_prefs text[], p_dietary_prefs text[]
)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE latest_period date;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'Account mismatch' USING ERRCODE = '42501';
  END IF;

  -- Serialize setup retries for this account without modifying existing history.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 0));
  INSERT INTO public.periods (user_id, start_date, end_date)
  SELECT p_user_id, candidate.start_date, max(candidate.end_date)
  FROM pg_catalog.jsonb_to_recordset(p_periods) AS candidate(start_date date, end_date date)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.periods existing
    WHERE existing.user_id = p_user_id AND existing.start_date = candidate.start_date
  )
  GROUP BY candidate.start_date;

  SELECT max(start_date) INTO latest_period FROM public.periods WHERE user_id = p_user_id;
  INSERT INTO public.cycle_config (user_id, last_period_start, cycle_length, workout_prefs, dietary_prefs)
  VALUES (p_user_id, latest_period, p_cycle_length, p_workout_prefs, p_dietary_prefs)
  ON CONFLICT (user_id) DO UPDATE SET
    last_period_start = coalesce(excluded.last_period_start, cycle_config.last_period_start),
    cycle_length = excluded.cycle_length,
    workout_prefs = excluded.workout_prefs,
    dietary_prefs = excluded.dietary_prefs,
    updated_at = now();
END $$;

REVOKE ALL ON FUNCTION public.save_cycle_setup(uuid, jsonb, integer, text[], text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_cycle_setup(uuid, jsonb, integer, text[], text[]) TO authenticated;
