'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppStore } from '@/stores/appStore';
import { supabase } from '@/lib/supabase';
import { prepareProgressPhoto } from '@/lib/photos/prepare';
import { PHOTO_VIEWS, PROGRESS_PHOTO_BUCKET, type PhotoArea, type PhotoView, type ProgressPhoto } from '@/lib/photos/progress';
import { deleteProgressPhoto, recoverProgressPhotoUploads, uploadProgressPhoto } from '@/services/progressPhotosService';

export type PrivatePhoto = Omit<ProgressPhoto, 'path'>;

const PHOTO_COLUMNS = 'id,user_id,date,area,path,note,view,upload_status';

/** Conceals open private photos whenever the window loses focus or the tab is hidden. */
export function useWindowConceal(onConceal: () => void) {
  useEffect(() => {
    const onVisibility = () => { if (document.hidden) onConceal(); };
    window.addEventListener('blur', onConceal);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', onConceal);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [onConceal]);
}

/** Prepares (strips EXIF, converts to JPEG) and uploads a private photo if the account is still active. */
export async function savePreparedPhoto(
  userId: string,
  file: File,
  input: { area: PhotoArea; view: PhotoView; date: string; note: string },
): Promise<boolean> {
  const blob = await prepareProgressPhoto(file);
  if (useAppStore.getState().user?.id !== userId) return false;
  await uploadProgressPhoto(supabase, userId, blob, input);
  return useAppStore.getState().user?.id === userId;
}

/** Shared loader, orphan recovery and deletion for private progress photos scoped to `allowedAreas`. */
export function useProgressPhotos(userId: string | null, allowedAreas: readonly PhotoArea[]) {
  const [photos, setPhotos] = useState<PrivatePhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const active = useRef(true);
  const sequence = useRef(0);
  const areaSet = useMemo(() => new Set<string>(allowedAreas), [allowedAreas]);

  const own = useCallback(
    () => active.current && !!userId && useAppStore.getState().user?.id === userId,
    [userId],
  );

  const load = useCallback(async () => {
    const token = ++sequence.current;
    if (!userId) { setLoading(false); return; }
    setLoading(true);
    setError(false);
    try {
      let result = await supabase
        .from('progress_photos')
        .select(PHOTO_COLUMNS)
        .eq('user_id', userId)
        .order('date')
        .order('created_at');
      if (!own() || token !== sequence.current) return;
      if (result.error) { setPhotos([]); setError(true); return; }
      try {
        const recovered = await recoverProgressPhotoUploads(
          supabase,
          userId,
          new Set((result.data ?? []).map((p) => p.path)),
        );
        if (recovered) {
          result = await supabase
            .from('progress_photos')
            .select(PHOTO_COLUMNS)
            .eq('user_id', userId)
            .order('date')
            .order('created_at');
        }
      } catch {
        if (own()) setError(true);
      }
      if (!own() || token !== sequence.current) return;
      if (result.error) { setError(true); return; }
      setPhotos(
        (result.data ?? []).filter(
          (p) => p.user_id === userId && areaSet.has(p.area) && (!p.view || Object.hasOwn(PHOTO_VIEWS, p.view)),
        ) as PrivatePhoto[],
      );
    } catch {
      if (own() && token === sequence.current) { setPhotos([]); setError(true); }
    } finally {
      if (own() && token === sequence.current) setLoading(false);
    }
  }, [userId, own, areaSet]);

  useEffect(() => {
    active.current = true;
    void load();
    return () => { active.current = false; ++sequence.current; };
  }, [load]);

  const remove = useCallback(async (photoId: string): Promise<boolean> => {
    if (!own()) return false;
    const result = await deleteProgressPhoto(supabase, PROGRESS_PHOTO_BUCKET, photoId).catch(() => ({ ok: false }));
    if (!own()) return false;
    if (result.ok) setPhotos((previous) => previous.filter((p) => p.id !== photoId));
    return result.ok;
  }, [own]);

  return { photos, loading, error, load, remove, own };
}
