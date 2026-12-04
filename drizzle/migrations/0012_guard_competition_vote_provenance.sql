-- Keep competition vote identity and campaign attribution trustworthy.
-- Members may change the book they support, but cannot rewrite who voted,
-- when the vote was cast, or which campaign receives credit.
CREATE OR REPLACE FUNCTION public.guard_competition_book_vote_provenance()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.campaign_key <> 'reading-challenge-2026-2027' THEN
      RAISE EXCEPTION 'Unsupported competition campaign'
        USING ERRCODE = 'check_violation';
    END IF;

    -- Never accept a client-supplied timestamp for leaderboard participation.
    NEW.created_at := now();
    RETURN NEW;
  END IF;

  IF NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.campaign_key IS DISTINCT FROM OLD.campaign_key
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Competition vote identity and provenance are immutable'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS competition_book_vote_provenance_guard
  ON public.competition_book_votes;
CREATE TRIGGER competition_book_vote_provenance_guard
  BEFORE INSERT OR UPDATE ON public.competition_book_votes
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_competition_book_vote_provenance();
