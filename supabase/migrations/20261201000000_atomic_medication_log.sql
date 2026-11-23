-- Serialize changes to a medication so retries do not adjust stock twice.
CREATE OR REPLACE FUNCTION public.set_medication_taken(
  p_medication_id uuid, p_date date, p_time text, p_taken boolean
) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public
AS $$
DECLARE
  med public.medications%ROWTYPE;
  was_taken boolean;
BEGIN
  SELECT * INTO med FROM public.medications
    WHERE id = p_medication_id AND user_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Medication not found'; END IF;

  SELECT taken INTO was_taken FROM public.medication_logs
    WHERE medication_id = p_medication_id AND date = p_date AND scheduled_time = p_time
      AND user_id = auth.uid();
  was_taken := COALESCE(was_taken, false);

  INSERT INTO public.medication_logs (user_id, medication_id, date, scheduled_time, taken, taken_at)
    VALUES (auth.uid(), p_medication_id, p_date, p_time, p_taken, CASE WHEN p_taken THEN now() ELSE NULL END)
    ON CONFLICT (medication_id, date, scheduled_time) DO UPDATE
      SET taken = EXCLUDED.taken, taken_at = CASE
        WHEN public.medication_logs.taken = EXCLUDED.taken THEN public.medication_logs.taken_at
        ELSE EXCLUDED.taken_at END;

  IF med.stock IS NOT NULL AND was_taken IS DISTINCT FROM p_taken THEN
    UPDATE public.medications SET stock = GREATEST(0, med.stock +
      CASE WHEN p_taken THEN -COALESCE(med.units_per_dose, 1) ELSE COALESCE(med.units_per_dose, 1) END)
      WHERE id = p_medication_id AND user_id = auth.uid();
  END IF;
END;
$$;
