CREATE TABLE public.partner_connections (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  partner_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  invitation_hash text,
  invitation_expires_at timestamptz,
  message text CHECK (char_length(message) <= 500),
  message_expires_at timestamptz,
  CHECK (partner_id IS NULL OR partner_id <> user_id)
);
ALTER TABLE public.partner_connections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners manage partner connection" ON public.partner_connections
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.create_partner_invitation() RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE token text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  token := encode(gen_random_bytes(32), 'hex');
  INSERT INTO public.partner_connections (user_id, invitation_hash, invitation_expires_at)
    VALUES (auth.uid(), encode(digest(token, 'sha256'), 'hex'), now() + interval '24 hours')
    ON CONFLICT (user_id) DO UPDATE SET invitation_hash = EXCLUDED.invitation_hash,
      invitation_expires_at = EXCLUDED.invitation_expires_at;
  RETURN token;
END $$;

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
    invitation_expires_at = NULL, message = NULL, message_expires_at = NULL WHERE user_id = owner_id;
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.read_partner_messages()
RETURNS TABLE(message text, message_expires_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.message, p.message_expires_at FROM public.partner_connections p
    WHERE p.partner_id = auth.uid() AND p.message IS NOT NULL AND p.message_expires_at > now();
$$;
CREATE OR REPLACE FUNCTION public.leave_partner_connection() RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.partner_connections SET partner_id = NULL, message = NULL, message_expires_at = NULL
    WHERE partner_id = auth.uid();
$$;
REVOKE ALL ON FUNCTION public.create_partner_invitation() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.accept_partner_invitation(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.read_partner_messages() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.leave_partner_connection() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_partner_invitation() TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_partner_invitation(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.read_partner_messages() TO authenticated;
GRANT EXECUTE ON FUNCTION public.leave_partner_connection() TO authenticated;
