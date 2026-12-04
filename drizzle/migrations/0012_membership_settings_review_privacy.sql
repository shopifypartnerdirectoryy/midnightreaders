CREATE OR REPLACE FUNCTION public.sync_book_review_name()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE profile_name text;
BEGIN
  SELECT nullif(trim(p.display_name), '') INTO profile_name
  FROM public.profiles p WHERE p.id = NEW.user_id;
  NEW.reviewer_name := COALESCE(profile_name, 'Reader');
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS book_reviews_sync_name ON public.book_reviews;
CREATE TRIGGER book_reviews_sync_name
  BEFORE INSERT OR UPDATE ON public.book_reviews
  FOR EACH ROW EXECUTE FUNCTION public.sync_book_review_name();

REVOKE SELECT ON public.book_reviews FROM anon, authenticated;
GRANT SELECT (id, book_id, reviewer_name, rating, body, created_at, updated_at) ON public.book_reviews TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.current_user_book_review(_book_id uuid)
RETURNS TABLE(id uuid, rating smallint, body text, updated_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT r.id, r.rating, r.body, r.updated_at
  FROM public.book_reviews r
  WHERE r.book_id = _book_id AND r.user_id = auth.uid()
  LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.current_user_book_review(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_book_review(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_author_spotlight_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    IF TG_OP = 'INSERT' AND NEW.spotlight_qualified_at IS NOT NULL THEN
      RAISE EXCEPTION 'Only administrators can assign spotlight recognition';
    ELSIF TG_OP = 'UPDATE' AND NEW.spotlight_qualified_at IS DISTINCT FROM OLD.spotlight_qualified_at THEN
      RAISE EXCEPTION 'Only administrators can change spotlight recognition';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS author_profiles_guard_spotlight ON public.author_profiles;
CREATE TRIGGER author_profiles_guard_spotlight
  BEFORE INSERT OR UPDATE ON public.author_profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_author_spotlight_status();

CREATE TABLE public.community_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  membership_fee numeric(10,2),
  currency text NOT NULL DEFAULT 'USD',
  accepted_payment_methods text,
  payment_account_details text,
  payment_instructions text,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.community_settings TO authenticated;
GRANT INSERT, UPDATE ON public.community_settings TO authenticated;
GRANT ALL ON public.community_settings TO service_role;
ALTER TABLE public.community_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Applicants can read membership instructions" ON public.community_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins manage membership settings" ON public.community_settings FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.log_community_application_event()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.community_application_events(application_id, actor_user_id, previous_status, new_status, note)
    VALUES (NEW.id, auth.uid(), NULL, NEW.status, NULL);
    RETURN NEW;
  END IF;
  IF OLD.status IS DISTINCT FROM NEW.status OR OLD.admin_note IS DISTINCT FROM NEW.admin_note THEN
    INSERT INTO public.community_application_events(application_id, actor_user_id, previous_status, new_status, note)
    VALUES (NEW.id, auth.uid(), OLD.status, NEW.status, NEW.admin_note);
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS community_application_status_audit ON public.community_applications;
CREATE TRIGGER community_application_status_audit
  AFTER INSERT OR UPDATE ON public.community_applications
  FOR EACH ROW EXECUTE FUNCTION public.log_community_application_event();