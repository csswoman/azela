ALTER TABLE public.partner_connections ADD COLUMN share_periods boolean NOT NULL DEFAULT false;
ALTER TABLE public.partner_connections ADD COLUMN share_intimacy boolean NOT NULL DEFAULT false;

CREATE TABLE public.partner_shared_dates (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date date NOT NULL,
  PRIMARY KEY (user_id, date)
);
ALTER TABLE public.partner_shared_dates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners manage shared dates" ON public.partner_shared_dates
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.read_partner_calendar()
RETURNS TABLE(kind text, start_date date, end_date date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT 'period'::text, p.start_date::date, p.end_date::date
    FROM public.partner_connections c JOIN public.periods p ON p.user_id = c.user_id
    WHERE c.partner_id = auth.uid() AND c.share_periods
  UNION ALL
  SELECT 'intimacy'::text, d.date, d.date
    FROM public.partner_connections c JOIN public.partner_shared_dates d ON d.user_id = c.user_id
    JOIN public.cycle_signs s ON s.user_id = d.user_id AND s.date = d.date AND s.sex_count > 0
    WHERE c.partner_id = auth.uid() AND c.share_intimacy;
$$;
REVOKE ALL ON FUNCTION public.read_partner_calendar() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.read_partner_calendar() TO authenticated;

-- A new connection requires a fresh decision about both calendars.
CREATE OR REPLACE FUNCTION public.accept_partner_invitation(token text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE owner_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT user_id INTO owner_id FROM public.partner_connections
    WHERE invitation_hash = encode(digest(token, 'sha256'), 'hex')
      AND invitation_expires_at > now() FOR UPDATE;
  IF owner_id IS NULL OR owner_id = auth.uid() THEN RETURN false; END IF;
  UPDATE public.partner_connections SET partner_id = auth.uid(), invitation_hash = NULL,
    invitation_expires_at = NULL, message = NULL, message_expires_at = NULL,
    share_periods = false, share_intimacy = false WHERE user_id = owner_id;
  DELETE FROM public.partner_shared_dates WHERE user_id = owner_id;
  RETURN true;
END $$;
