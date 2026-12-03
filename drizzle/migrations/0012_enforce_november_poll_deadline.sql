-- Enforce the November 2026 poll deadline in Postgres, not only in the client.
-- This protects the published results from direct Supabase API writes and client clock changes.
CREATE OR REPLACE FUNCTION public.enforce_community_poll_write_rules()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  affects_november_poll boolean;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    affects_november_poll :=
      OLD.poll_key = 'november-2026'
      OR NEW.poll_key = 'november-2026';
  ELSE
    affects_november_poll := NEW.poll_key = 'november-2026';
  END IF;

  IF affects_november_poll THEN
    IF clock_timestamp() >= TIMESTAMPTZ '2026-12-01 05:00:00+00' THEN
      RAISE EXCEPTION 'The November 2026 community poll is closed.'
        USING ERRCODE = 'check_violation';
    END IF;

    IF NEW.poll_key = 'november-2026'
      AND NEW.choice NOT IN (
        'The Memory Police',
        'Small Things Like These',
        'The Vanishing Half'
      ) THEN
      RAISE EXCEPTION 'Invalid choice for the November 2026 community poll.'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- Keep vote deletion available for privacy requests and auth.users ON DELETE CASCADE.
-- Once closed, clients cannot add or change November votes.
CREATE TRIGGER community_poll_vote_write_guard
BEFORE INSERT OR UPDATE ON public.community_poll_votes
FOR EACH ROW
EXECUTE FUNCTION public.enforce_community_poll_write_rules();
