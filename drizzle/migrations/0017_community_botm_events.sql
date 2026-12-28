-- Persist real MRC events against the canonical BOTM schedule.
-- Registrations and attendance are intentionally separate follow-up work.
CREATE TABLE public.community_botm_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  schedule_id uuid NOT NULL REFERENCES public.community_botm_schedules(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 120),
  description text CHECK (description IS NULL OR char_length(description) <= 1600),
  event_type text NOT NULL DEFAULT 'other'
    CHECK (event_type IN ('kickoff', 'discussion', 'check_in', 'wrap_up', 'other')),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'cancelled')),
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);

CREATE INDEX community_botm_events_schedule_start_idx
  ON public.community_botm_events (schedule_id, starts_at);

CREATE INDEX community_botm_events_public_start_idx
  ON public.community_botm_events (starts_at)
  WHERE status = 'published';

GRANT SELECT ON public.community_botm_events TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.community_botm_events TO authenticated;
GRANT ALL ON public.community_botm_events TO service_role;

ALTER TABLE public.community_botm_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Readers can view published BOTM events"
  ON public.community_botm_events
  FOR SELECT TO anon, authenticated
  USING (
    status = 'published'
    AND EXISTS (
      SELECT 1
      FROM public.community_botm_schedules schedule
      WHERE schedule.id = community_botm_events.schedule_id
        AND schedule.status IN ('published', 'completed')
    )
  );

CREATE POLICY "Administrators manage BOTM events"
  ON public.community_botm_events
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.guard_community_botm_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  parent_schedule public.community_botm_schedules%ROWTYPE;
BEGIN
  IF TG_OP = 'INSERT' AND auth.uid() IS NOT NULL AND NEW.created_by IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'BOTM event creator must match the authenticated administrator';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.created_by IS DISTINCT FROM OLD.created_by
      OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'BOTM event creator and creation time are immutable';
    END IF;
  END IF;

  -- Lock the parent while validating so schedule edits cannot race publication.
  SELECT *
    INTO parent_schedule
    FROM public.community_botm_schedules
    WHERE id = NEW.schedule_id
    FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'BOTM event requires an existing schedule';
  END IF;

  IF (NEW.starts_at AT TIME ZONE 'UTC')::date < parent_schedule.starts_on
    OR (NEW.ends_at AT TIME ZONE 'UTC')::date > parent_schedule.ends_on THEN
    RAISE EXCEPTION 'BOTM event must fit within its parent schedule date window';
  END IF;

  IF NEW.status = 'published' AND parent_schedule.status <> 'published' THEN
    RAISE EXCEPTION 'BOTM events can only be published while their schedule is published';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER community_botm_events_guard
  BEFORE INSERT OR UPDATE ON public.community_botm_events
  FOR EACH ROW EXECUTE FUNCTION public.guard_community_botm_event();

-- Do not let a schedule transition or date edit strand already-published events.
CREATE OR REPLACE FUNCTION public.guard_community_botm_schedule_events()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.community_botm_events event
    WHERE event.schedule_id = OLD.id
      AND event.status = 'published'
      AND (
        NEW.status NOT IN ('published', 'completed')
        OR (event.starts_at AT TIME ZONE 'UTC')::date < NEW.starts_on
        OR (event.ends_at AT TIME ZONE 'UTC')::date > NEW.ends_on
      )
  ) THEN
    RAISE EXCEPTION 'Schedule changes cannot hide or invalidate published BOTM events';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER community_botm_schedules_events_guard
  BEFORE UPDATE OF starts_on, ends_on, status ON public.community_botm_schedules
  FOR EACH ROW EXECUTE FUNCTION public.guard_community_botm_schedule_events();
