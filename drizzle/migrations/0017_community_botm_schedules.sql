-- Database foundation for administrator-managed Book of the Month schedules.
-- Public readers can only see published schedules; drafts and archived records stay private.

CREATE TABLE public.community_botm_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  book_id uuid REFERENCES public.books(id) ON DELETE SET NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'archived')),
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT community_botm_schedule_dates_valid CHECK (ends_at > starts_at),
  CONSTRAINT community_botm_published_requires_book CHECK (status <> 'published' OR book_id IS NOT NULL),
  CONSTRAINT community_botm_title_length CHECK (char_length(trim(title)) BETWEEN 1 AND 180),
  CONSTRAINT community_botm_description_length CHECK (description IS NULL OR char_length(description) <= 5000)
);

CREATE INDEX community_botm_schedules_public_window_idx
  ON public.community_botm_schedules (starts_at, ends_at)
  WHERE status = 'published';

CREATE INDEX community_botm_schedules_admin_status_idx
  ON public.community_botm_schedules (status, starts_at DESC);

ALTER TABLE public.community_botm_schedules ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.community_botm_schedules TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.community_botm_schedules TO authenticated;
GRANT ALL ON public.community_botm_schedules TO service_role;

CREATE POLICY "Public can read published BOTM schedules"
  ON public.community_botm_schedules FOR SELECT TO anon, authenticated
  USING (status = 'published');

CREATE POLICY "Admins manage BOTM schedules"
  ON public.community_botm_schedules FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.set_community_botm_schedule_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER community_botm_schedules_updated_at
  BEFORE UPDATE ON public.community_botm_schedules
  FOR EACH ROW EXECUTE FUNCTION public.set_community_botm_schedule_updated_at();
