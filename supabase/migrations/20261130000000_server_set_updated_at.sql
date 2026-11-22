-- Plan 005: the server, not the client, sets updated_at, so clients can safely compare it
-- ("update only if the row is still the one I read") when two devices edit offline.
-- Test locally or on a Supabase branch first; do not run against the hosted project unreviewed.
CREATE OR REPLACE FUNCTION public.set_updated_at_now()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS user_food_preferences_set_updated_at ON public.user_food_preferences;
CREATE TRIGGER user_food_preferences_set_updated_at
  BEFORE INSERT OR UPDATE ON public.user_food_preferences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at_now();

DROP TRIGGER IF EXISTS cycle_config_set_updated_at ON public.cycle_config;
CREATE TRIGGER cycle_config_set_updated_at
  BEFORE INSERT OR UPDATE ON public.cycle_config
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at_now();
