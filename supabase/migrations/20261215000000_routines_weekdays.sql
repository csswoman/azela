-- A routine can be planned on several days (0 = Monday ... 6 = Sunday).
-- `weekday` stays as the earliest of them so older readers keep working.
ALTER TABLE public.routines
  ADD COLUMN IF NOT EXISTS weekdays smallint[] NOT NULL DEFAULT '{}'
  CHECK (weekdays <@ ARRAY[0,1,2,3,4,5,6]::smallint[]);

UPDATE public.routines SET weekdays = ARRAY[weekday]::smallint[] WHERE weekday IS NOT NULL AND weekdays = '{}';
