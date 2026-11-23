ALTER TABLE public.daily_logs
  ADD COLUMN IF NOT EXISTS stress smallint CHECK (stress BETWEEN 1 AND 3);

-- Use a separate entry point so clients retain pending edits until this migration is installed.
CREATE FUNCTION public.patch_daily_log_with_stress(p_date date, p_patch jsonb) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE values_row public.daily_logs%ROWTYPE;
BEGIN
  PERFORM public.patch_daily_log(p_date, p_patch - 'stress');
  IF p_patch ? 'stress' THEN
    values_row := jsonb_populate_record(NULL::public.daily_logs, p_patch);
    UPDATE public.daily_logs SET stress = values_row.stress
    WHERE user_id = auth.uid() AND date = p_date;
  END IF;
END $$;

REVOKE ALL ON FUNCTION public.patch_daily_log_with_stress(date, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.patch_daily_log_with_stress(date, jsonb) TO authenticated;
