-- Approved members may register for published BOTM events before they start.
-- Registration is private; attendance remains a separate administrator-verified record.
CREATE TABLE public.community_botm_event_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.community_botm_events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'registered' CHECK (status IN ('registered', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  cancelled_at timestamptz,
  UNIQUE (event_id, user_id),
  CHECK ((status = 'registered' AND cancelled_at IS NULL) OR (status = 'cancelled' AND cancelled_at IS NOT NULL))
);
CREATE INDEX community_botm_event_registrations_user_idx ON public.community_botm_event_registrations (user_id, created_at DESC);
CREATE INDEX community_botm_event_registrations_event_status_idx ON public.community_botm_event_registrations (event_id, status);
GRANT SELECT, INSERT, UPDATE ON public.community_botm_event_registrations TO authenticated;
GRANT ALL ON public.community_botm_event_registrations TO service_role;
ALTER TABLE public.community_botm_event_registrations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Readers view own BOTM event registrations" ON public.community_botm_event_registrations
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Administrators view BOTM event registrations" ON public.community_botm_event_registrations
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Approved members register for BOTM events" ON public.community_botm_event_registrations
  FOR INSERT TO authenticated WITH CHECK (
    auth.uid() = user_id AND status = 'registered' AND cancelled_at IS NULL
    AND EXISTS (SELECT 1 FROM public.community_members member WHERE member.user_id = auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.community_botm_events event
      JOIN public.community_botm_schedules schedule ON schedule.id = event.schedule_id
      WHERE event.id = event_id AND event.status = 'published'
        AND schedule.status IN ('published', 'completed') AND event.starts_at > now()
    )
  );
CREATE POLICY "Readers cancel or restore own future registrations" ON public.community_botm_event_registrations
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id AND EXISTS (
    SELECT 1 FROM public.community_botm_events event WHERE event.id = event_id AND event.starts_at > now()
  ))
  WITH CHECK (auth.uid() = user_id AND status IN ('registered', 'cancelled'));

CREATE OR REPLACE FUNCTION public.guard_community_botm_event_registration()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE parent_event public.community_botm_events%ROWTYPE;
BEGIN
  IF TG_OP = 'UPDATE' AND (
    NEW.event_id IS DISTINCT FROM OLD.event_id OR NEW.user_id IS DISTINCT FROM OLD.user_id
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
  ) THEN RAISE EXCEPTION 'BOTM registration identity and creation time are immutable'; END IF;
  SELECT * INTO parent_event FROM public.community_botm_events WHERE id = NEW.event_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'BOTM registration requires an existing event'; END IF;
  IF parent_event.status <> 'published' OR parent_event.starts_at <= now() THEN
    RAISE EXCEPTION 'Registration is only available before a published event starts';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.community_members member WHERE member.user_id = NEW.user_id) THEN
    RAISE EXCEPTION 'Only approved community members can register for BOTM events';
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'registered' OR NEW.cancelled_at IS NOT NULL THEN
      RAISE EXCEPTION 'New BOTM registrations must start as registered';
    END IF;
  ELSIF OLD.status = 'registered' AND NEW.status = 'cancelled' THEN
    NEW.cancelled_at := now();
  ELSIF OLD.status = 'cancelled' AND NEW.status = 'registered' THEN
    NEW.cancelled_at := NULL;
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'Unsupported BOTM registration status transition';
  ELSE
    NEW.cancelled_at := OLD.cancelled_at;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
CREATE TRIGGER community_botm_event_registrations_guard
  BEFORE INSERT OR UPDATE ON public.community_botm_event_registrations
  FOR EACH ROW EXECUTE FUNCTION public.guard_community_botm_event_registration();
