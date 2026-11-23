CREATE TABLE public.partner_email_invitations (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_email text NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.partner_email_invitations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners manage email invitations" ON public.partner_email_invitations
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.invite_partner_by_email(p_email text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE sender_email text; recipient text := lower(trim(p_email));
BEGIN
  SELECT lower(email) INTO sender_email FROM auth.users WHERE id = auth.uid() AND email_confirmed_at IS NOT NULL;
  IF sender_email IS NULL OR recipient !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' OR length(recipient) > 254 OR recipient = sender_email THEN
    RAISE EXCEPTION 'Invalid invitation';
  END IF;
  INSERT INTO public.partner_email_invitations (user_id, recipient_email, expires_at, created_at)
    VALUES (auth.uid(), recipient, now() + interval '7 days', now())
    ON CONFLICT (user_id) DO UPDATE SET recipient_email = EXCLUDED.recipient_email,
      expires_at = EXCLUDED.expires_at, created_at = EXCLUDED.created_at;
END $$;

CREATE OR REPLACE FUNCTION public.get_partner_email_invitations()
RETURNS TABLE(inviter_id uuid, inviter_email text, expires_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT i.user_id, sender.email::text, i.expires_at
  FROM public.partner_email_invitations i
  JOIN auth.users recipient ON recipient.id = auth.uid() AND recipient.email_confirmed_at IS NOT NULL
    AND lower(recipient.email) = i.recipient_email
  JOIN auth.users sender ON sender.id = i.user_id
  WHERE i.expires_at > now();
$$;

CREATE OR REPLACE FUNCTION public.accept_partner_email_invitation(p_inviter uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE verified_email text; invitation public.partner_email_invitations%ROWTYPE;
BEGIN
  SELECT lower(email) INTO verified_email FROM auth.users WHERE id = auth.uid() AND email_confirmed_at IS NOT NULL;
  IF verified_email IS NULL OR p_inviter = auth.uid() THEN RETURN false; END IF;
  SELECT * INTO invitation FROM public.partner_email_invitations
    WHERE user_id = p_inviter AND recipient_email = verified_email AND expires_at > now() FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO public.partner_connections (user_id, partner_id, share_periods, share_intimacy)
    VALUES (p_inviter, auth.uid(), false, false)
    ON CONFLICT (user_id) DO UPDATE SET partner_id = EXCLUDED.partner_id,
      share_periods = false, share_intimacy = false, message = NULL, message_expires_at = NULL,
      invitation_hash = NULL, invitation_expires_at = NULL;
  DELETE FROM public.partner_shared_dates WHERE user_id = p_inviter;
  DELETE FROM public.partner_email_invitations WHERE user_id = p_inviter;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.invite_partner_by_email(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_partner_email_invitations() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.accept_partner_email_invitation(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.invite_partner_by_email(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_partner_email_invitations() TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_partner_email_invitation(uuid) TO authenticated;
