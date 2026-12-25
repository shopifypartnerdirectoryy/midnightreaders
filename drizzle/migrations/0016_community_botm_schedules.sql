-- Canonical, administrator-managed Book of the Month schedule records.
-- Public readers can see published and completed schedules; draft planning stays private.
CREATE TABLE public.community_botm_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  schedule_key text NOT NULL UNIQUE CHECK (schedule_key ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$'),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 3 AND 120),
  description text CHECK (description IS NULL OR char_length(description) <= 1200),
  book_id uuid NOT NULL REFERENCES public.books(id) ON DELETE RESTRICT,
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'completed', 'cancelled')),
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_on >= starts_on)
);

CREATE INDEX community_botm_schedules_public_window_idx
  ON public.community_botm_schedules (starts_on, ends_on)
  WHERE status IN ('published', 'completed');

GRANT SELECT ON public.community_botm_schedules TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.community_botm_schedules TO authenticated;
GRANT ALL ON public.community_botm_schedules TO service_role;

ALTER TABLE public.community_botm_schedules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Readers can view published BOTM schedules"
  ON public.community_botm_schedules
  FOR SELECT TO anon, authenticated
  USING (status IN ('published', 'completed'));

CREATE POLICY "Administrators manage BOTM schedules"
  ON public.community_botm_schedules
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Serialize publication checks so two concurrent administrators cannot publish
-- overlapping date windows at the same time.
CREATE OR REPLACE FUNCTION public.guard_community_botm_schedule()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.created_by IS DISTINCT FROM OLD.created_by
      OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'BOTM schedule creator and creation time are immutable';
    END IF;
  END IF;

  NEW.updated_at := now();

  IF NEW.status IN ('published', 'completed') THEN
    PERFORM pg_advisory_xact_lock(hashtext('community_botm_schedules_publication'));
    IF EXISTS (
      SELECT 1
      FROM public.community_botm_schedules existing
      WHERE existing.id IS DISTINCT FROM NEW.id
        AND existing.status IN ('published', 'completed')
        AND existing.starts_on <= NEW.ends_on
        AND existing.ends_on >= NEW.starts_on
    ) THEN
      RAISE EXCEPTION 'Published BOTM schedules cannot have overlapping date ranges';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER community_botm_schedules_guard
  BEFORE INSERT OR UPDATE ON public.community_botm_schedules
  FOR EACH ROW EXECUTE FUNCTION public.guard_community_botm_schedule();
