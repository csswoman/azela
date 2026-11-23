ALTER TABLE public.progress_photos DROP CONSTRAINT IF EXISTS progress_photos_area_check;
ALTER TABLE public.progress_photos ADD CONSTRAINT progress_photos_area_check CHECK (
  area IN ('face','chin','neck','armpits','scalp','abdomen','waist','hips','arms','thighs','chest','back','body','other')
);
ALTER TABLE public.progress_photos ADD COLUMN IF NOT EXISTS view text NOT NULL DEFAULT 'unspecified';
ALTER TABLE public.progress_photos ADD COLUMN IF NOT EXISTS upload_status text NOT NULL DEFAULT 'ready';
ALTER TABLE public.progress_photos ADD CONSTRAINT progress_photos_upload_status_check CHECK (upload_status IN ('pending','ready'));
ALTER TABLE public.progress_photos ADD CONSTRAINT progress_photos_view_check
  CHECK (view IN ('unspecified','front','side','back','detail'));
ALTER TABLE public.progress_photos ADD CONSTRAINT progress_photos_owner_path
  CHECK (split_part(path, '/', 1) = user_id::text AND path !~ '(^|/)\.\.(/|$)') NOT VALID;
CREATE UNIQUE INDEX IF NOT EXISTS progress_photos_owner_path_unique ON public.progress_photos(user_id, path);

-- A restrictive policy cannot be bypassed by an unrelated permissive policy.
CREATE POLICY "Progress photo rows remain owner only" ON public.progress_photos
  AS RESTRICTIVE FOR ALL TO public
  USING (auth.uid() = user_id AND split_part(path, '/', 1) = auth.uid()::text)
  WITH CHECK (auth.uid() = user_id AND split_part(path, '/', 1) = auth.uid()::text);

UPDATE storage.buckets SET public = false, file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp']
  WHERE id = 'progress-photos';

CREATE POLICY "Progress photo objects remain owner only" ON storage.objects
  AS RESTRICTIVE FOR ALL TO public
  USING (bucket_id <> 'progress-photos' OR (
    auth.uid() IS NOT NULL AND (storage.foldername(name))[1] = auth.uid()::text
    AND name !~ '(^|/)\.\.(/|$)'
  ))
  WITH CHECK (bucket_id <> 'progress-photos' OR (
    auth.uid() IS NOT NULL AND (storage.foldername(name))[1] = auth.uid()::text
    AND name !~ '(^|/)\.\.(/|$)'
  ));
