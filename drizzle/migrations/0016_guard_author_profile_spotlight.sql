-- Public author profiles are editable by their owners, but spotlight eligibility
-- is an editorial decision and must never be self-assigned by an author.
CREATE OR REPLACE FUNCTION public.guard_author_profile_editorial_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.spotlight_qualified_at IS NOT NULL THEN
        RAISE EXCEPTION 'Author spotlight eligibility is assigned by administrators'
          USING ERRCODE = '42501';
      END IF;
      IF NEW.user_id IS DISTINCT FROM auth.uid() THEN
        RAISE EXCEPTION 'Authors may only create their own profile'
          USING ERRCODE = '42501';
      END IF;
      NEW.created_at := now();
    ELSE
      IF NEW.user_id IS DISTINCT FROM OLD.user_id
        OR NEW.spotlight_qualified_at IS DISTINCT FROM OLD.spotlight_qualified_at
        OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
        RAISE EXCEPTION 'Author identity and spotlight eligibility are administrator-controlled'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS author_profile_editorial_fields_guard ON public.author_profiles;
CREATE TRIGGER author_profile_editorial_fields_guard
  BEFORE INSERT OR UPDATE ON public.author_profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_author_profile_editorial_fields();

COMMENT ON FUNCTION public.guard_author_profile_editorial_fields() IS
  'Allows owner-managed profile content while reserving spotlight eligibility and profile identity for administrators.';
