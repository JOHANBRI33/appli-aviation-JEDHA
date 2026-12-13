-- Allow a first Google sign-in to create the Auth user before the person has
-- chosen an Avion username. The callback then sends profile-less Google users
-- to /choisir-pseudo. Email/password signups still require a username and
-- create their profile immediately.

BEGIN;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF coalesce(NEW.raw_user_meta_data ->> 'username', '') = '' THEN
    IF coalesce(NEW.raw_app_meta_data ->> 'provider', '') = 'google' THEN
      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'Pseudo manquant à l''inscription';
  END IF;

  INSERT INTO public.profiles (id, username)
  VALUES (NEW.id, NEW.raw_user_meta_data ->> 'username');
  RETURN NEW;
END;
$$;

COMMIT;
