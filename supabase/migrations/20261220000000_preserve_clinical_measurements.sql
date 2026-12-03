CREATE FUNCTION public.save_body_measures_safe(p_user_id uuid, p_date date, p_patch jsonb, p_entry_id uuid DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  target_id uuid;
  original public.pmos_metrics;
  values_row public.pmos_metrics;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'Account mismatch' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('body:' || p_user_id::text, 0));
  SELECT p.id INTO target_id FROM public.pmos_metrics p
  WHERE p.user_id = p_user_id AND p.date = p_date AND p.id IS DISTINCT FROM p_entry_id
    AND coalesce(p.weight_kg, p.waist_cm, p.hip_cm, p.abdomen_cm, p.chest_cm, p.arm_cm, p.thigh_cm) IS NOT NULL
  ORDER BY p.created_at DESC, p.id DESC LIMIT 1;
  IF p_entry_id IS NOT NULL THEN
    SELECT * INTO original FROM public.pmos_metrics WHERE id = p_entry_id AND user_id = p_user_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Body measurement unavailable' USING ERRCODE = 'P0002'; END IF;
    IF target_id IS NOT NULL AND original.date <> p_date THEN
      RAISE EXCEPTION 'Body measurement date is already in use' USING ERRCODE = '23505';
    END IF;
    target_id := p_entry_id;
  END IF;
  values_row := pg_catalog.jsonb_populate_record(COALESCE(original, NULL::public.pmos_metrics), p_patch);
  IF p_entry_id IS NOT NULL AND original.date <> p_date AND
     coalesce(original.glucose_mg_dl, original.insulin_uiu_ml, original.systolic, original.diastolic) IS NOT NULL THEN
    UPDATE public.pmos_metrics SET weight_kg = NULL, waist_cm = NULL, hip_cm = NULL,
      abdomen_cm = NULL, chest_cm = NULL, arm_cm = NULL, thigh_cm = NULL WHERE id = p_entry_id AND user_id = p_user_id;
    INSERT INTO public.pmos_metrics (user_id, date, weight_kg, waist_cm, hip_cm, abdomen_cm, chest_cm, arm_cm, thigh_cm)
    VALUES (p_user_id, p_date, values_row.weight_kg, values_row.waist_cm, values_row.hip_cm,
      values_row.abdomen_cm, values_row.chest_cm, values_row.arm_cm, values_row.thigh_cm);
    RETURN true;
  END IF;
  IF target_id IS NULL THEN
    INSERT INTO public.pmos_metrics (user_id, date, weight_kg, waist_cm, hip_cm, abdomen_cm, chest_cm, arm_cm, thigh_cm)
    VALUES (p_user_id, p_date, values_row.weight_kg, values_row.waist_cm, values_row.hip_cm,
      values_row.abdomen_cm, values_row.chest_cm, values_row.arm_cm, values_row.thigh_cm);
    RETURN false;
  END IF;
  UPDATE public.pmos_metrics SET date = p_date,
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

REVOKE ALL ON FUNCTION public.save_body_measures_safe(uuid, date, jsonb, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_body_measures_safe(uuid, date, jsonb, uuid) TO authenticated;

CREATE FUNCTION public.remove_body_measures(p_user_id uuid, p_entry_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE original public.pmos_metrics;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'Account mismatch' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('body:' || p_user_id::text, 0));
  SELECT * INTO original FROM public.pmos_metrics WHERE id = p_entry_id AND user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Body measurement unavailable' USING ERRCODE = 'P0002'; END IF;
  IF coalesce(original.glucose_mg_dl, original.insulin_uiu_ml, original.systolic, original.diastolic) IS NOT NULL THEN
    UPDATE public.pmos_metrics SET weight_kg = NULL, waist_cm = NULL, hip_cm = NULL,
      abdomen_cm = NULL, chest_cm = NULL, arm_cm = NULL, thigh_cm = NULL WHERE id = p_entry_id AND user_id = p_user_id;
  ELSE
    DELETE FROM public.pmos_metrics WHERE id = p_entry_id AND user_id = p_user_id;
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.remove_body_measures(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_body_measures(uuid, uuid) TO authenticated;
