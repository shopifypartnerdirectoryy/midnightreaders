CREATE OR REPLACE FUNCTION public.prevent_author_submission_status_changes()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') AND NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'Authors cannot change submission review status';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS book_submissions_protect_status ON public.book_submissions;
CREATE TRIGGER book_submissions_protect_status
  BEFORE UPDATE ON public.book_submissions
  FOR EACH ROW EXECUTE FUNCTION public.prevent_author_submission_status_changes();
GRANT UPDATE ON public.book_submissions TO authenticated;
CREATE POLICY "Authors update own unreviewed submissions" ON public.book_submissions FOR UPDATE TO authenticated
  USING (user_id = auth.uid() AND status IN ('pending', 'additional_information_required'))
  WITH CHECK (user_id = auth.uid() AND status IN ('pending', 'additional_information_required'));