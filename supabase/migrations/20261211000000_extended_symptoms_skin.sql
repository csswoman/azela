-- Keep the original six columns and all pending legacy writes intact.
ALTER TABLE public.pcos_symptoms
  ADD COLUMN IF NOT EXISTS symptom_scores jsonb,
  ADD COLUMN IF NOT EXISTS skin_areas text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS skin_notes text NOT NULL DEFAULT '';

CREATE OR REPLACE FUNCTION public.valid_symptom_scores(scores jsonb)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE item record;
BEGIN
  IF scores IS NULL THEN RETURN true; END IF;
  IF jsonb_typeof(scores) <> 'object' THEN RETURN false; END IF;
  FOR item IN SELECT * FROM jsonb_each(scores) LOOP
    IF item.key NOT IN (
      'acne','fatigue','hirsutism','hair_loss','mood_swings','bloating',
      'acanthosis','oily_skin','dry_skin','skin_irritation','post_acne_marks','itching',
      'anxiety','low_mood','sleep_difficulty','brain_fog','cravings','constipation',
      'diarrhea','headache','cramps','pelvic_pain','breast_tenderness','hot_flushes'
    ) OR jsonb_typeof(item.value) <> 'number' OR item.value::text NOT IN ('0','1','2','3') THEN
      RETURN false;
    END IF;
  END LOOP;
  RETURN true;
END;
$$;

ALTER TABLE public.pcos_symptoms
  ADD CONSTRAINT pcos_symptom_scores_valid CHECK (public.valid_symptom_scores(symptom_scores)),
  ADD CONSTRAINT pcos_skin_notes_length CHECK (length(skin_notes) <= 2000),
  ADD CONSTRAINT pcos_skin_areas_valid CHECK (
    cardinality(skin_areas) <= 7 AND
    skin_areas <@ ARRAY['face','neck','armpits','folds','chest','scalp','other']::text[]
  );

-- Existing owner RLS and account-delete cascade apply to these additional columns.
ALTER TABLE public.self_care_entries ADD COLUMN IF NOT EXISTS end_date date;
ALTER TABLE public.self_care_entries ADD CONSTRAINT self_care_dates_valid
  CHECK (end_date IS NULL OR (entry_date IS NOT NULL AND end_date >= entry_date));
