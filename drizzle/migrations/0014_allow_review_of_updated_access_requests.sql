CREATE OR REPLACE FUNCTION public.review_community_application(
  _application_id uuid,
  _approve boolean,
  _admin_note text DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  application_record public.community_applications%ROWTYPE;
  assigned_id text;
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  position integer;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only community admins can review applications';
  END IF;

  IF _admin_note IS NOT NULL AND char_length(_admin_note) > 1000 THEN
    RAISE EXCEPTION 'Admin note is too long';
  END IF;

  SELECT * INTO application_record
  FROM public.community_applications
  WHERE id = _application_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Application not found';
  END IF;

  IF application_record.status NOT IN ('pending', 'payment_verification_pending', 'additional_information_required') THEN
    RAISE EXCEPTION 'This application has already been reviewed';
  END IF;

  IF NOT _approve THEN
    UPDATE public.community_applications
    SET status = 'rejected', admin_note = _admin_note,
        reviewed_by = auth.uid(), reviewed_at = now()
    WHERE id = application_record.id;

    INSERT INTO public.notifications (user_id, kind, title, body, link)
    VALUES (
      application_record.user_id,
      'community_application',
      'Community application update',
      COALESCE(_admin_note, 'Your request was not approved. You may apply again with updated details.'),
      '/community/join'
    );
    RETURN NULL;
  END IF;

  IF application_record.application_type = 'existing' THEN
    assigned_id := upper(trim(application_record.existing_member_id));
    IF assigned_id !~ '^MRC-[A-Z0-9-]{4,32}$' THEN
      RAISE EXCEPTION 'The existing ID must begin with MRC- and contain only letters, numbers, or hyphens';
    END IF;
  ELSE
    LOOP
      assigned_id := 'MRC-' || extract(year from now())::text || '-';
      FOR position IN 1..6 LOOP
        assigned_id := assigned_id || substr(alphabet, 1 + floor(random() * char_length(alphabet))::integer, 1);
      END LOOP;
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.community_members WHERE member_id = assigned_id)
        AND NOT EXISTS (SELECT 1 FROM public.community_applications WHERE member_id = assigned_id);
    END LOOP;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.community_members
    WHERE member_id = assigned_id AND user_id <> application_record.user_id
  ) OR EXISTS (
    SELECT 1 FROM public.community_applications
    WHERE member_id = assigned_id AND user_id <> application_record.user_id AND status = 'approved'
  ) THEN
    RAISE EXCEPTION 'This member ID is already assigned to another reader';
  END IF;

  INSERT INTO public.community_members (user_id, member_id)
  VALUES (application_record.user_id, assigned_id)
  ON CONFLICT (user_id) DO UPDATE SET member_id = EXCLUDED.member_id;

  UPDATE public.community_applications
  SET status = 'approved', member_id = assigned_id, admin_note = _admin_note,
      reviewed_by = auth.uid(), reviewed_at = now()
  WHERE id = application_record.id;

  INSERT INTO public.notifications (user_id, kind, title, body, link)
  VALUES (
    application_record.user_id,
    'community_application',
    'Welcome to The Midnight Readers',
    'Your community access is approved. Your member ID is ' || assigned_id || '.',
    '/community'
  );

  RETURN assigned_id;
END;
$$;
REVOKE ALL ON FUNCTION public.review_community_application(uuid, boolean, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.review_community_application(uuid, boolean, text) TO authenticated, service_role;