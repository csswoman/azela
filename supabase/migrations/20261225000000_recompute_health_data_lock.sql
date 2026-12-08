-- Serialize daily health_data recomputation per user across concurrent webhook and manual writes.
CREATE OR REPLACE FUNCTION public.recompute_health_days(p_user_id uuid, p_dates date[])
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_dates date[];
BEGIN
  IF current_user <> 'service_role' AND (auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_user_id) THEN
    RAISE EXCEPTION 'Account mismatch' USING ERRCODE = '42501';
  END IF;

  SELECT array_agg(DISTINCT d) INTO v_dates FROM unnest(p_dates) AS d WHERE d IS NOT NULL;
  IF v_dates IS NULL OR array_length(v_dates, 1) IS NULL THEN
    RETURN;
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('health:' || p_user_id::text, 0));

  INSERT INTO public.health_data (
    user_id,
    date,
    steps,
    distance_meters,
    active_calories,
    total_calories,
    active_minutes,
    resting_heart_rate,
    avg_heart_rate,
    sleep_duration_seconds,
    sleep_stages,
    weight_kg,
    source,
    synced_at
  )
  SELECT
    p_user_id,
    d.local_date,
    round(coalesce(nullif(d.dev_steps, 0), d.man_steps, 0))::integer,
    coalesce(nullif(d.dev_distance, 0), d.man_distance, 0),
    coalesce(nullif(d.dev_active_cal, 0), d.man_activity_kcal + d.man_active_cal, 0),
    coalesce(nullif(d.dev_total_cal, 0), d.man_total_cal, 0),
    round(d.active_minutes)::integer,
    round(coalesce(d.dev_rhr, d.man_rhr))::integer,
    round(d.dev_hr_avg)::integer,
    round(coalesce(d.dev_sleep_sec, d.man_sleep_sec, 0))::integer,
    d.dev_sleep_stages,
    d.latest_weight,
    CASE WHEN d.has_device THEN 'health_connect' ELSE 'manual' END,
    now()
  FROM (
    SELECT
      r.local_date,
      coalesce(sum(r.value) FILTER (WHERE r.metric = 'steps' AND r.source = 'health_connect'), 0) AS dev_steps,
      coalesce(sum(r.value) FILTER (WHERE r.metric = 'steps' AND r.source = 'manual'), 0) AS man_steps,
      coalesce(sum(r.value) FILTER (WHERE r.metric = 'distance' AND r.source = 'health_connect'), 0) AS dev_distance,
      coalesce(sum(r.value) FILTER (WHERE r.metric = 'distance' AND r.source = 'manual'), 0) AS man_distance,
      coalesce(sum(r.value) FILTER (WHERE r.metric = 'active_calories' AND r.source = 'health_connect'), 0) AS dev_active_cal,
      coalesce(sum(r.value) FILTER (WHERE r.metric = 'active_calories' AND r.source = 'manual'), 0) AS man_active_cal,
      coalesce(sum(
        CASE
          WHEN r.metric = 'activity' AND r.source = 'manual' AND (r.details->>'kcal') ~ '^-?\d+(\.\d+)?$'
          THEN (r.details->>'kcal')::double precision
          ELSE 0
        END
      ), 0) AS man_activity_kcal,
      coalesce(sum(r.value) FILTER (WHERE r.metric = 'total_calories' AND r.source = 'health_connect'), 0) AS dev_total_cal,
      coalesce(sum(r.value) FILTER (WHERE r.metric = 'total_calories' AND r.source = 'manual'), 0) AS man_total_cal,
      coalesce(sum(r.value) FILTER (WHERE r.metric = 'activity'), 0) AS active_minutes,
      (array_agg(r.value ORDER BY r.start_time DESC) FILTER (WHERE r.metric = 'resting_heart_rate' AND r.source = 'health_connect'))[1] AS dev_rhr,
      (array_agg(r.value ORDER BY r.start_time DESC) FILTER (WHERE r.metric = 'resting_heart_rate' AND r.source = 'manual'))[1] AS man_rhr,
      avg(r.value) FILTER (WHERE r.metric = 'heart_rate' AND r.source = 'health_connect') AS dev_hr_avg,
      (array_agg(r.value ORDER BY r.value DESC) FILTER (WHERE r.metric = 'sleep' AND r.source = 'health_connect'))[1] AS dev_sleep_sec,
      (array_agg(r.details->'stages' ORDER BY r.value DESC) FILTER (WHERE r.metric = 'sleep' AND r.source = 'health_connect'))[1] AS dev_sleep_stages,
      sum(r.value) FILTER (WHERE r.metric = 'sleep' AND r.source = 'manual') AS man_sleep_sec,
      (array_agg(r.value ORDER BY r.start_time DESC) FILTER (WHERE r.metric = 'weight'))[1] AS latest_weight,
      bool_or(r.source = 'health_connect') AS has_device
    FROM public.health_records r
    WHERE r.user_id = p_user_id AND r.local_date = ANY(v_dates)
    GROUP BY r.local_date
  ) d
  ON CONFLICT (user_id, date) DO UPDATE SET
    steps = excluded.steps,
    distance_meters = excluded.distance_meters,
    active_calories = excluded.active_calories,
    total_calories = excluded.total_calories,
    active_minutes = excluded.active_minutes,
    resting_heart_rate = excluded.resting_heart_rate,
    avg_heart_rate = excluded.avg_heart_rate,
    sleep_duration_seconds = excluded.sleep_duration_seconds,
    sleep_stages = excluded.sleep_stages,
    weight_kg = excluded.weight_kg,
    source = excluded.source,
    synced_at = excluded.synced_at;

  DELETE FROM public.health_data hd
  WHERE hd.user_id = p_user_id
    AND hd.date = ANY(v_dates)
    AND NOT EXISTS (
      SELECT 1 FROM public.health_records r
      WHERE r.user_id = p_user_id AND r.local_date = hd.date
    );
END $$;

REVOKE ALL ON FUNCTION public.recompute_health_days(uuid, date[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recompute_health_days(uuid, date[]) TO authenticated, service_role;
