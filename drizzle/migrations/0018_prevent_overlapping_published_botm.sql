-- A BOTM schedule represents one club-wide reading period. Published periods
-- must not overlap; half-open ranges allow one schedule to start exactly when
-- the previous schedule ends.
ALTER TABLE public.community_botm_schedules
  ADD CONSTRAINT community_botm_published_windows_do_not_overlap
  EXCLUDE USING gist (
    tstzrange(starts_at, ends_at, '[)') WITH &&
  )
  WHERE (status = 'published');
