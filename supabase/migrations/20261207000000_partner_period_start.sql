ALTER TABLE public.partner_connections ADD COLUMN share_periods_from date;

-- Existing connections require an explicit start date before sharing resumes.
UPDATE public.partner_connections SET share_periods = false WHERE share_periods;
ALTER TABLE public.partner_connections ADD CONSTRAINT partner_period_start_required
  CHECK (NOT share_periods OR share_periods_from IS NOT NULL);

CREATE OR REPLACE FUNCTION public.reset_partner_period_start() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.partner_id IS DISTINCT FROM OLD.partner_id THEN
    NEW.share_periods := false;
    NEW.share_periods_from := NULL;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER partner_connection_reset_period_start BEFORE UPDATE ON public.partner_connections
  FOR EACH ROW EXECUTE FUNCTION public.reset_partner_period_start();

CREATE OR REPLACE FUNCTION public.read_partner_calendar()
RETURNS TABLE(kind text, start_date date, end_date date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT 'period'::text, greatest(p.start_date::date, c.share_periods_from), p.end_date::date
    FROM public.partner_connections c JOIN public.periods p ON p.user_id = c.user_id
    WHERE c.partner_id = auth.uid() AND c.share_periods AND c.share_periods_from IS NOT NULL
      AND coalesce(p.end_date::date, p.start_date::date) >= c.share_periods_from
  UNION ALL
  SELECT 'intimacy'::text, d.date, d.date
    FROM public.partner_connections c JOIN public.partner_shared_dates d ON d.user_id = c.user_id
    JOIN public.cycle_signs s ON s.user_id = d.user_id AND s.date = d.date AND s.sex_count > 0
    WHERE c.partner_id = auth.uid() AND c.share_intimacy;
$$;
