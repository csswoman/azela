-- Preserve minute-level sleep when the dashboard and diary use the same duration.
ALTER TABLE public.daily_logs ALTER COLUMN sleep_hours TYPE numeric(8,5);

-- Keep the legacy cycle anchor in step with history in the same transaction.
CREATE FUNCTION public.save_period_history(p_user_id uuid, p_periods jsonb DEFAULT '[]', p_delete uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  latest_period date;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'Account mismatch' USING ERRCODE = '42501';
  END IF;
  -- Same lock as save_cycle_setup, so history and setup cannot race.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 0));
  IF p_delete IS NOT NULL THEN
    DELETE FROM public.periods WHERE user_id = p_user_id AND id = p_delete;
    IF NOT FOUND THEN RETURN; END IF;
  ELSE
    INSERT INTO public.periods (user_id, start_date, end_date)
    SELECT p_user_id, candidate.start_date, max(candidate.end_date)
    FROM pg_catalog.jsonb_to_recordset(p_periods) AS candidate(start_date date, end_date date)
    WHERE NOT EXISTS (
      SELECT 1 FROM public.periods existing
      WHERE existing.user_id = p_user_id AND existing.start_date = candidate.start_date
    )
    GROUP BY candidate.start_date;
    IF NOT FOUND THEN RETURN; END IF;
  END IF;
  SELECT max(start_date) INTO latest_period FROM public.periods WHERE user_id = p_user_id;
  INSERT INTO public.cycle_config (user_id, last_period_start)
  VALUES (p_user_id, latest_period)
  ON CONFLICT (user_id) DO UPDATE SET last_period_start = excluded.last_period_start;
END $$;

REVOKE ALL ON FUNCTION public.save_period_history(uuid, jsonb, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_period_history(uuid, jsonb, uuid) TO authenticated;

-- Existing rows take precedence over a stale cached start. Preserve legacy accounts
-- that have a configured start but no historical rows to distinguish its origin.
UPDATE public.cycle_config AS config SET last_period_start = history.latest
FROM (SELECT user_id, max(start_date) AS latest FROM public.periods GROUP BY user_id) AS history
WHERE config.user_id = history.user_id AND config.last_period_start IS DISTINCT FROM history.latest;

-- Patch only the specified body measures, including across concurrent first saves.
CREATE FUNCTION public.save_body_measures(p_user_id uuid, p_date date, p_patch jsonb, p_entry_id uuid DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  target_id uuid;
  values_row public.pmos_metrics;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'Account mismatch' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('body:' || p_user_id::text, 0));
  SELECT p.id INTO target_id FROM public.pmos_metrics p
  WHERE p.user_id = p_user_id AND p.date = p_date
    AND p.id IS DISTINCT FROM p_entry_id
    AND coalesce(p.weight_kg, p.waist_cm, p.hip_cm, p.abdomen_cm, p.chest_cm, p.arm_cm, p.thigh_cm) IS NOT NULL
  ORDER BY p.created_at DESC, p.id DESC LIMIT 1;
  IF p_entry_id IS NOT NULL AND target_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.pmos_metrics WHERE id = p_entry_id AND user_id = p_user_id AND date = p_date
  ) THEN
    RAISE EXCEPTION 'Body measurement date is already in use' USING ERRCODE = '23505';
  END IF;
  target_id := coalesce(p_entry_id, target_id);
  values_row := pg_catalog.jsonb_populate_record(NULL::public.pmos_metrics, p_patch);
  IF target_id IS NULL THEN
    INSERT INTO public.pmos_metrics (user_id, date, weight_kg, waist_cm, hip_cm, abdomen_cm, chest_cm, arm_cm, thigh_cm)
    VALUES (p_user_id, p_date, values_row.weight_kg, values_row.waist_cm, values_row.hip_cm,
      values_row.abdomen_cm, values_row.chest_cm, values_row.arm_cm, values_row.thigh_cm);
    RETURN false;
  END IF;
  UPDATE public.pmos_metrics SET
    date = p_date,
    weight_kg = CASE WHEN p_patch ? 'weight_kg' THEN values_row.weight_kg ELSE weight_kg END,
    waist_cm = CASE WHEN p_patch ? 'waist_cm' THEN values_row.waist_cm ELSE waist_cm END,
    hip_cm = CASE WHEN p_patch ? 'hip_cm' THEN values_row.hip_cm ELSE hip_cm END,
    abdomen_cm = CASE WHEN p_patch ? 'abdomen_cm' THEN values_row.abdomen_cm ELSE abdomen_cm END,
    chest_cm = CASE WHEN p_patch ? 'chest_cm' THEN values_row.chest_cm ELSE chest_cm END,
    arm_cm = CASE WHEN p_patch ? 'arm_cm' THEN values_row.arm_cm ELSE arm_cm END,
    thigh_cm = CASE WHEN p_patch ? 'thigh_cm' THEN values_row.thigh_cm ELSE thigh_cm END
  WHERE id = target_id AND user_id = p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Body measurement unavailable' USING ERRCODE = 'P0002'; END IF;
  RETURN true;
END $$;

REVOKE ALL ON FUNCTION public.save_body_measures(uuid, date, jsonb, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_body_measures(uuid, date, jsonb, uuid) TO authenticated;
