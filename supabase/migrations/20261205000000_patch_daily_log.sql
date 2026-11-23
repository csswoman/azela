-- Apply only the fields edited on this device, under the owner's RLS policy.
CREATE OR REPLACE FUNCTION public.patch_daily_log(p_date date, p_patch jsonb) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE values_row public.daily_logs%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR jsonb_typeof(p_patch) <> 'object' THEN
    RAISE EXCEPTION 'Invalid request';
  END IF;
  values_row := jsonb_populate_record(NULL::public.daily_logs, p_patch);
  INSERT INTO public.daily_logs (user_id, date) VALUES (auth.uid(), p_date)
    ON CONFLICT (user_id, date) DO NOTHING;
  UPDATE public.daily_logs SET
    mood = CASE WHEN p_patch ? 'mood' THEN values_row.mood ELSE mood END,
    energy_level = CASE WHEN p_patch ? 'energy_level' THEN values_row.energy_level ELSE energy_level END,
    sleep_hours = CASE WHEN p_patch ? 'sleep_hours' THEN values_row.sleep_hours ELSE sleep_hours END,
    sleep_quality = CASE WHEN p_patch ? 'sleep_quality' THEN values_row.sleep_quality ELSE sleep_quality END,
    symptoms = CASE
      WHEN p_patch ? 'symptoms' THEN values_row.symptoms
      WHEN p_patch ? 'cravings' THEN array_remove(COALESCE(symptoms, '{}'), 'Sugar Cravings') ||
        CASE WHEN 'sweet' = ANY(COALESCE(values_row.cravings, '{}')) THEN ARRAY['Sugar Cravings'] ELSE ARRAY[]::text[] END
      ELSE symptoms END,
    notes = CASE WHEN p_patch ? 'notes' THEN values_row.notes ELSE notes END,
    cravings = CASE WHEN p_patch ? 'cravings' THEN values_row.cravings ELSE cravings END,
    craving_intensity = CASE WHEN p_patch ? 'craving_intensity' THEN values_row.craving_intensity ELSE craving_intensity END,
    motivation = CASE WHEN p_patch ? 'motivation' THEN values_row.motivation ELSE motivation END
    WHERE user_id = auth.uid() AND date = p_date;
END $$;
REVOKE ALL ON FUNCTION public.patch_daily_log(date, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.patch_daily_log(date, jsonb) TO authenticated;
