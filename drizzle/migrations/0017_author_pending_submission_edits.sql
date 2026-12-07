-- Authors may revise their own submissions only while editorial review is pending.
-- Keep moderation fields and workflow state under administrator control.
REVOKE UPDATE ON public.book_submissions FROM authenticated;
GRANT UPDATE (title, author_name, genre, description, cover_url, buy_link, programs,
  synopsis, author_country, author_bio, author_website, newsletter_link, social_links,
  publication_date, language, series_info, content_warnings, other_purchase_links,
  status, admin_note) ON public.book_submissions TO authenticated;

DROP POLICY IF EXISTS "authors update pending own submissions" ON public.book_submissions;
CREATE POLICY "authors update pending own submissions" ON public.book_submissions
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid() AND status = 'pending')
  WITH CHECK (user_id = auth.uid() AND status = 'pending');

CREATE OR REPLACE FUNCTION public.guard_author_submission_review_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id
      OR NEW.status IS DISTINCT FROM OLD.status
      OR NEW.admin_note IS DISTINCT FROM OLD.admin_note
      OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Only administrators may change submission ownership or review fields'
        USING ERRCODE = '42501';
    END IF;
    IF OLD.status <> 'pending' THEN
      RAISE EXCEPTION 'Only pending submissions may be edited by their author'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS book_submissions_guard_review_fields ON public.book_submissions;
CREATE TRIGGER book_submissions_guard_review_fields
  BEFORE UPDATE ON public.book_submissions
  FOR EACH ROW EXECUTE FUNCTION public.guard_author_submission_review_fields();
