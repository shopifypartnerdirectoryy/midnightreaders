-- Persist real BOTM programme events without manufacturing attendance or activity.
-- Events are visible publicly only when both the event and parent schedule are published.

CREATE TABLE public.community_botm_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  schedule_id uuid NOT NULL REFERENCES public.community_botm_schedules(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  event_type text NOT NULL DEFAULT 'other'
    CHECK (event_type IN ('kickoff', 'discussion', 'check_in', 'wrap_up', 'other')),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'cancelled')),
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT community_botm_event_dates_valid CHECK (ends_at > starts_at),
  CONSTRAINT community_botm_event_title_length CHECK (char_length(trim(title)) BETWEEN 1 AND 180),
  CONSTRAINT community_botm_event_description_length CHECK (description IS NULL OR char_length(description) <= 5000)
);

CREATE INDEX community_botm_events_schedule_window_idx
  ON public.community_botm_events (schedule_id, starts_at);

ALTER TABLE public.community_botm_events ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.community_botm_events TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.community_botm_events TO authenticated;
GRANT ALL ON public.community_botm_events TO service_role;

CREATE POLICY "Public can read published BOTM events"
  ON public.community_botm_events FOR SELECT TO anon, authenticated
  USING (
    status = 'published'
    AND EXISTS (
      SELECT 1 FROM public.community_botm_schedules s
      WHERE s.id = schedule_id AND s.status = 'published'
    )
  );

CREATE POLICY "Admins manage BOTM events"
  ON public.community_botm_events FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.validate_community_botm_event_window()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE schedule_record public.community_botm_schedules%ROWTYPE;
BEGIN
  SELECT * INTO schedule_record
  FROM public.community_botm_schedules
  WHERE id = NEW.schedule_id
  FOR KEY SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'BOTM schedule not found' USING ERRCODE = 'foreign_key_violation';
  END IF;

  IF NEW.starts_at < schedule_record.starts_at OR NEW.ends_at > schedule_record.ends_at THEN
    RAISE EXCEPTION 'BOTM event must fall within its parent schedule window'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.status = 'published' AND schedule_record.status <> 'published' THEN
    RAISE EXCEPTION 'BOTM events can only be published under a published schedule'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER community_botm_events_validate_window
  BEFORE INSERT OR UPDATE ON public.community_botm_events
  FOR EACH ROW EXECUTE FUNCTION public.validate_community_botm_event_window();

CREATE OR REPLACE FUNCTION public.guard_community_botm_schedule_event_windows()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.community_botm_events e
    WHERE e.schedule_id = NEW.id
      AND (e.starts_at < NEW.starts_at OR e.ends_at > NEW.ends_at)
  ) THEN
    RAISE EXCEPTION 'Schedule dates cannot exclude an existing BOTM event'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.status <> 'published' AND EXISTS (
    SELECT 1 FROM public.community_botm_events e
    WHERE e.schedule_id = NEW.id AND e.status = 'published'
  ) THEN
    RAISE EXCEPTION 'Unpublish or cancel BOTM events before unpublishing their schedule'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER community_botm_schedules_guard_events
  BEFORE UPDATE OF starts_at, ends_at, status ON public.community_botm_schedules
  FOR EACH ROW EXECUTE FUNCTION public.guard_community_botm_schedule_event_windows();

CREATE OR REPLACE FUNCTION public.set_community_botm_event_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER community_botm_events_updated_at
  BEFORE UPDATE ON public.community_botm_events
  FOR EACH ROW EXECUTE FUNCTION public.set_community_botm_event_updated_at();

CREATE OR REPLACE FUNCTION public.guard_community_botm_event_creator()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := auth.uid();
  ELSIF NEW.created_by IS DISTINCT FROM OLD.created_by THEN
    RAISE EXCEPTION 'BOTM event creator cannot be changed' USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER community_botm_events_creator_immutable
  BEFORE INSERT OR UPDATE OF created_by ON public.community_botm_events
  FOR EACH ROW EXECUTE FUNCTION public.guard_community_botm_event_creator();
