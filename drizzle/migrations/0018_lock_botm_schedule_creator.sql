-- Keep the creator identity as an immutable audit fact for BOTM schedules.
-- Admins may manage schedule content and status, but cannot rewrite who created it.
CREATE OR REPLACE FUNCTION public.guard_community_botm_schedule_creator()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := auth.uid();
  ELSIF NEW.created_by IS DISTINCT FROM OLD.created_by THEN
    RAISE EXCEPTION 'BOTM schedule creator cannot be changed'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER community_botm_schedules_creator_immutable
  BEFORE INSERT OR UPDATE OF created_by ON public.community_botm_schedules
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_community_botm_schedule_creator();
