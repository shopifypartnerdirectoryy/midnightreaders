-- Persist reader registrations and administrator-confirmed attendance for real BOTM events.
-- A registration is not an attendance claim; only an administrator can record attendance/no-show.

CREATE TABLE public.community_botm_event_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.community_botm_events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'registered'
    CHECK (status IN ('registered', 'cancelled', 'attended', 'no_show')),
  registered_at timestamptz NOT NULL DEFAULT now(),
  cancelled_at timestamptz,
  marked_at timestamptz,
  marked_by uuid,
  CONSTRAINT community_botm_event_registration_unique UNIQUE (event_id, user_id),
  CONSTRAINT community_botm_event_registration_audit_valid CHECK (
    (status = 'registered' AND cancelled_at IS NULL AND marked_at IS NULL AND marked_by IS NULL)
    OR (status = 'cancelled' AND cancelled_at IS NOT NULL AND marked_at IS NULL AND marked_by IS NULL)
    OR (status IN ('attended', 'no_show') AND cancelled_at IS NULL AND marked_at IS NOT NULL AND marked_by IS NOT NULL)
  )
);

CREATE INDEX community_botm_event_registrations_user_idx
  ON public.community_botm_event_registrations (user_id, registered_at DESC);
CREATE INDEX community_botm_event_registrations_event_status_idx
  ON public.community_botm_event_registrations (event_id, status);

ALTER TABLE public.community_botm_event_registrations ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.community_botm_event_registrations TO authenticated;
GRANT ALL ON public.community_botm_event_registrations TO service_role;

CREATE POLICY "Readers view own BOTM event registrations"
  ON public.community_botm_event_registrations FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Approved members register for published BOTM events"
  ON public.community_botm_event_registrations FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND status = 'registered'
    AND EXISTS (
      SELECT 1 FROM public.community_members m
      WHERE m.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1
      FROM public.community_botm_events e
      JOIN public.community_botm_schedules s ON s.id = e.schedule_id
      WHERE e.id = event_id
        AND e.status = 'published'
        AND s.status = 'published'
        AND e.starts_at > now()
    )
  );

CREATE POLICY "Readers cancel or restore own future registrations"
  ON public.community_botm_event_registrations FOR UPDATE TO authenticated
  USING (
    user_id = auth.uid()
    AND status IN ('registered', 'cancelled')
  )
  WITH CHECK (
    user_id = auth.uid()
    AND status IN ('registered', 'cancelled')
  );

CREATE POLICY "Admins manage BOTM event registrations"
  ON public.community_botm_event_registrations FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.guard_community_botm_event_registration()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  event_record public.community_botm_events%ROWTYPE;
  is_admin boolean := public.has_role(auth.uid(), 'admin');
BEGIN
  SELECT * INTO event_record
  FROM public.community_botm_events
  WHERE id = NEW.event_id
  FOR KEY SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'BOTM event not found' USING ERRCODE = 'foreign_key_violation';
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.user_id := auth.uid();
    NEW.status := 'registered';
    NEW.registered_at := now();
    NEW.cancelled_at := NULL;
    NEW.marked_at := NULL;
    NEW.marked_by := NULL;
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
    OR NEW.event_id IS DISTINCT FROM OLD.event_id
    OR NEW.user_id IS DISTINCT FROM OLD.user_id
    OR NEW.registered_at IS DISTINCT FROM OLD.registered_at THEN
    RAISE EXCEPTION 'BOTM registration identity and creation time are immutable'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF is_admin THEN
    IF NEW.status IN ('attended', 'no_show') THEN
      IF event_record.ends_at > now() THEN
        RAISE EXCEPTION 'Attendance can only be recorded after the event ends'
          USING ERRCODE = 'check_violation';
      END IF;
      NEW.cancelled_at := NULL;
      NEW.marked_at := now();
      NEW.marked_by := auth.uid();
    ELSIF NEW.status = 'cancelled' THEN
      NEW.cancelled_at := COALESCE(OLD.cancelled_at, now());
      NEW.marked_at := NULL;
      NEW.marked_by := NULL;
    ELSIF NEW.status = 'registered' THEN
      NEW.cancelled_at := NULL;
      NEW.marked_at := NULL;
      NEW.marked_by := NULL;
    ELSE
      RAISE EXCEPTION 'Invalid BOTM registration status' USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.status NOT IN ('registered', 'cancelled')
    OR NEW.status NOT IN ('registered', 'cancelled')
    OR NEW.status = OLD.status THEN
    RAISE EXCEPTION 'Readers may only cancel or restore their own registration'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF event_record.starts_at <= now() THEN
    RAISE EXCEPTION 'BOTM event registration can only change before the event starts'
      USING ERRCODE = 'check_violation';
  END IF;

  NEW.cancelled_at := CASE WHEN NEW.status = 'cancelled' THEN now() ELSE NULL END;
  NEW.marked_at := NULL;
  NEW.marked_by := NULL;
  RETURN NEW;
END;
$$;

CREATE TRIGGER community_botm_event_registrations_guard
  BEFORE INSERT OR UPDATE ON public.community_botm_event_registrations
  FOR EACH ROW EXECUTE FUNCTION public.guard_community_botm_event_registration();
