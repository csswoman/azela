-- Monthly wellbeing check-in: "I prefer not to answer" is stored as NULL instead of 0,
-- so a skipped question is not confused with "not at all". The 0-3 CHECKs still apply
-- to answered values (a CHECK passes on NULL).
ALTER TABLE public.wellbeing_checks
  ALTER COLUMN phq_interest DROP NOT NULL,
  ALTER COLUMN phq_mood DROP NOT NULL,
  ALTER COLUMN gad_nervous DROP NOT NULL,
  ALTER COLUMN gad_worry DROP NOT NULL,
  ALTER COLUMN snoring DROP NOT NULL,
  ALTER COLUMN daytime_tiredness DROP NOT NULL,
  ALTER COLUMN observed_apnea DROP NOT NULL;
