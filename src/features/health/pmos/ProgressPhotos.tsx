'use client';
import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { AccountScope } from '@/components/AccountScope';
import { useAppStore } from '@/stores/appStore';
import { supabase } from '@/lib/supabase';
import { deleteProgressPhoto, readProgressPhoto, uploadProgressPhoto, recoverProgressPhotoUploads } from '@/services/progressPhotosService';
import { prepareProgressPhoto } from '@/lib/photos/prepare';
import { BODY_PHOTO_AREAS, PHOTO_AREAS, PHOTO_VIEWS, PROGRESS_PHOTO_BUCKET, photoFileName, type ProgressPhoto, type PhotoArea, type PhotoView } from '@/lib/photos/progress';

/** Body photos only: skin areas are shown in the skincare view, so a photo never appears in both. */
const BODY_AREAS = new Set<string>(BODY_PHOTO_AREAS);
import { toLocalISO } from '@/lib/medications/schedule';

type Lang = 'es' | 'en';
type Photo = Omit<ProgressPhoto, 'path'>;
const control = 'min-h-12 w-full min-w-0 rounded-xl border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary';
const button = 'min-h-12 rounded-full border border-border px-4 text-sm font-semibold text-foreground hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50';

function PhotoTile({ photo, owner, lang, onDelete }: { photo: Photo; owner: string; lang: Lang; onDelete: (id: string) => Promise<boolean> }) {
  const es = lang === 'es';
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [action, setAction] = useState(false);
  const [error, setError] = useState(false);
  const objectUrl = useRef<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const downloadRequest = useRef<AbortController | null>(null);
  const downloadUrls = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const alive = useRef(true);
  const own = () => alive.current && useAppStore.getState().user?.id === owner;
  const hide = useCallback(() => {
    request.current?.abort(); request.current = null;
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null; setUrl(null); setBusy(false);
  }, []);
  useEffect(() => {
    alive.current = true;
    const conceal = () => { hide(); downloadRequest.current?.abort(); };
    window.addEventListener('blur', conceal);
    const visibility = () => { if (document.hidden) conceal(); };
    document.addEventListener('visibilitychange', visibility);
    return () => {
      alive.current = false; request.current?.abort(); downloadRequest.current?.abort();
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
      for (const [value, timer] of downloadUrls.current) { clearTimeout(timer); URL.revokeObjectURL(value); }
      downloadUrls.current.clear();
      window.removeEventListener('blur', conceal); document.removeEventListener('visibilitychange', visibility);
    };
  }, [hide]);
  const reveal = async () => {
    if (url || busy) { hide(); return; }
    const controller = new AbortController(); request.current = controller;
    setBusy(true); setError(false);
    try {
      const blob = await readProgressPhoto(photo.id, controller.signal);
      if (!own() || controller.signal.aborted || document.hidden) return;
      const next = URL.createObjectURL(blob); objectUrl.current = next; setUrl(next);
    } catch { if (own() && !controller.signal.aborted) setError(true); }
    finally { if (own() && request.current === controller) setBusy(false); }
  };
  const download = async () => {
    if (!window.confirm(es ? 'La copia descargada quedará en tu dispositivo y podría entrar en sus copias de seguridad. Azela no podrá protegerla ni borrarla. ¿Descargar esta foto?' : 'The downloaded copy stays on your device and may enter its backups. Azela cannot protect or delete it. Download this photo?')) return;
    const controller = new AbortController(); downloadRequest.current = controller;
    setAction(true); setError(false);
    try {
      const blob = await readProgressPhoto(photo.id, controller.signal);
      if (!own() || controller.signal.aborted) return;
      const value = URL.createObjectURL(blob);
      const anchor = document.createElement('a'); anchor.href = value;
      anchor.download = photoFileName(photo).replace(/\.jpg$/, blob.type === 'image/png' ? '.png' : blob.type === 'image/webp' ? '.webp' : '.jpg');
      document.body.append(anchor); anchor.click(); anchor.remove();
      const timer = setTimeout(() => { URL.revokeObjectURL(value); downloadUrls.current.delete(value); }, 1000);
      downloadUrls.current.set(value, timer);
    } catch { if (own() && !controller.signal.aborted) setError(true); }
    finally { if (own()) setAction(false); }
  };
  const remove = async () => {
    if (!window.confirm(es ? '¿Eliminar esta foto de Azela? Las copias que descargaste no se borran.' : 'Delete this photo from Azela? Previously downloaded copies are not deleted.')) return;
    hide(); setAction(true); setError(false);
    const ok = await onDelete(photo.id);
    if (own()) { setError(!ok); setAction(false); }
  };
  return <figure className="min-w-0 space-y-3">
    <div className="flex aspect-[3/4] items-center justify-center overflow-hidden rounded-2xl border border-border bg-secondary/50">
      {url ? <img src={url} alt={`${PHOTO_AREAS[photo.area][lang]} · ${photo.date}`} className="h-full w-full object-contain" draggable={false} /> : <p className="px-4 text-center text-sm text-muted-foreground">{busy ? (es ? 'Cargando foto privada…' : 'Loading private photo…') : (es ? 'Foto oculta' : 'Photo hidden')}</p>}
    </div>
    <figcaption className="space-y-1 text-sm text-muted-foreground">
      <p className="font-semibold text-foreground">{photo.date} · {PHOTO_VIEWS[photo.view ?? 'unspecified'][lang]}</p>
      {photo.note && <p className="break-words">{photo.note}</p>}
      {photo.upload_status === 'pending' && <p>{es ? 'Carga por confirmar. Si la foto no abre, puedes eliminar este registro y volver a subirla.' : 'Upload unconfirmed. If the photo does not open, delete this record and upload it again.'}</p>}
    </figcaption>
    <div className="flex flex-wrap gap-2">
      <button type="button" className={button} onClick={() => void reveal()} aria-pressed={!!url}>{url || busy ? (es ? 'Ocultar foto' : 'Hide photo') : (es ? 'Mostrar foto' : 'Show photo')}</button>
      <button type="button" disabled={action} className={button} onClick={() => void download()}>{es ? 'Descargar' : 'Download'}</button>
      <button type="button" disabled={action} className={`${button} text-destructive`} onClick={() => void remove()}>{es ? 'Eliminar' : 'Delete'}</button>
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{es ? 'No se pudo completar la acción. Comprueba tu sesión y conexión e inténtalo de nuevo.' : 'Could not complete the action. Check your session and connection, then retry.'}</p>}
  </figure>;
}

function PhotoPanel({ lang, userId, defaultArea }: { lang: Lang; userId: string | null; defaultArea: PhotoArea }) {
  const es = lang === 'es';
  const id = useId();
  const [area, setArea] = useState<PhotoArea>(defaultArea);
  const [angle, setAngle] = useState<PhotoView | 'all'>('all');
  const [view, setView] = useState<PhotoView>('unspecified');
  const [date, setDate] = useState(toLocalISO(new Date()));
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [selected, setSelected] = useState<[string, string]>(['', '']);
  const [all, setAll] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [uploadError, setUploadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const active = useRef(true);
  const sequence = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const own = useCallback(() => active.current && !!userId && useAppStore.getState().user?.id === userId, [userId]);
  const load = useCallback(async () => {
    const token = ++sequence.current;
    if (!userId) { setLoading(false); return; }
    setLoading(true); setError(false);
    try {
      let result = await supabase.from('progress_photos').select('id,user_id,date,area,path,note,view,upload_status')
        .eq('user_id', userId).order('date').order('created_at');
      if (!own() || token !== sequence.current) return;
      if (result.error) { setPhotos([]); setError(true); return; }
      try {
        const recovered = await recoverProgressPhotoUploads(supabase, userId, new Set((result.data ?? []).map((p) => p.path)));
        if (recovered) result = await supabase.from('progress_photos').select('id,user_id,date,area,path,note,view,upload_status')
          .eq('user_id', userId).order('date').order('created_at');
      } catch { if (own()) setError(true); }
      if (!own() || token !== sequence.current) return;
      if (result.error) { setError(true); return; }
      setPhotos((result.data ?? []).filter((p) => p.user_id === userId && BODY_AREAS.has(p.area) && (!p.view || Object.hasOwn(PHOTO_VIEWS, p.view))) as Photo[]);
    } catch { if (own() && token === sequence.current) { setPhotos([]); setError(true); } }
    finally { if (own() && token === sequence.current) setLoading(false); }
  }, [userId, own]);
  useEffect(() => { active.current = true; void load(); return () => { active.current = false; ++sequence.current; }; }, [load]);
  const filtered = photos.filter((p) => p.area === area && (angle === 'all' || (p.view ?? 'unspecified') === angle));
  const first = filtered.find((p) => p.id === selected[0]) ?? filtered[0];
  const second = filtered.find((p) => p.id === selected[1] && p.id !== first?.id) ?? [...filtered].reverse().find((p) => p.id !== first?.id);
  const shown = all ? filtered : [first, second].filter((p): p is Photo => !!p);
  const upload = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!file || !userId || !own()) return;
    setBusy(true); setUploadError(false); setSaved(false);
    try {
      const blob = await prepareProgressPhoto(file);
      if (!own()) return;
      await uploadProgressPhoto(supabase, userId, blob, { area, view, date, note });
      if (!own()) return;
      setNote(''); setFile(null); if (input.current) input.current.value = '';
      setSaved(true); setSelected(['', '']); await load();
    } catch { if (own()) { setUploadError(true); await load(); } }
    finally { if (own()) setBusy(false); }
  };
  const remove = async (photoId: string) => {
    if (!own()) return false;
    const result = await deleteProgressPhoto(supabase, PROGRESS_PHOTO_BUCKET, photoId).catch(() => ({ ok: false }));
    if (!own()) return false;
    if (result.ok) setPhotos((previous) => previous.filter((p) => p.id !== photoId));
    return result.ok;
  };
  if (!userId) return <p className="text-sm text-muted-foreground">{es ? 'Inicia sesión para guardar y ver tus fotos personales.' : 'Sign in to save and view your personal photos.'}</p>;
  return <section className="space-y-5 rounded-2xl border border-border bg-card p-5 sm:p-6" aria-labelledby={`${id}-title`}>
    <div>
      <h2 id={`${id}-title`} className="text-xl font-semibold text-foreground">{es ? 'Mis fotos privadas' : 'My private photos'}</h2>
      <p className="mt-2 max-w-prose text-sm text-muted-foreground">{es ? 'Abdomen, cintura y otras zonas del cuerpo; las fotos de piel están en Piel. El acceso desde la app está restringido a tu cuenta: no se comparten con tu pareja ni se incluyen en el PDF o la IA. Se muestran solo cuando lo decides y se ocultan al salir de esta ventana.' : 'Abdomen, waist and other body areas; skin photos live in Skin care. In-app access is restricted to your account: photos are not shared with your partner or included in PDFs or AI. They appear only when you choose and hide when this window loses focus.'}</p>
    </div>
    <div className="grid gap-4 sm:grid-cols-2">
      <div><label htmlFor={`${id}-area`} className="text-sm text-foreground">{es ? 'Zona corporal' : 'Body area'}</label>
        <select id={`${id}-area`} className={`${control} mt-1`} value={area} disabled={busy} onChange={(e) => { setArea(e.target.value as PhotoArea); setSelected(['','']); setAll(false); }}>{BODY_PHOTO_AREAS.map((key) => <option key={key} value={key}>{PHOTO_AREAS[key][lang]}</option>)}</select>
      </div>
      <div><label htmlFor={`${id}-filter`} className="text-sm text-foreground">{es ? 'Filtrar por ángulo' : 'Filter by angle'}</label>
        <select id={`${id}-filter`} className={`${control} mt-1`} value={angle} onChange={(e) => { setAngle(e.target.value as PhotoView | 'all'); setSelected(['','']); }}>{[['all', es ? 'Todos los ángulos' : 'All angles'], ...Object.entries(PHOTO_VIEWS).map(([key,label]) => [key,label[lang]])].map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select>
      </div>
    </div>
    <p className="text-sm text-muted-foreground">{es ? 'Para comparar, usa una luz, postura, distancia y ángulo similares. Las fotos no calculan medidas ni evalúan el tono de tu piel.' : 'For comparison, use similar light, posture, distance and angle. Photos do not calculate measurements or assess your skin tone.'}</p>
    {error && <div role="alert" className="text-sm text-destructive"><p>{es ? 'No pudimos cargar tus fotos.' : 'Could not load your photos.'}</p><button type="button" className={button} onClick={() => void load()}>{es ? 'Reintentar' : 'Retry'}</button></div>}
    <button type="button" disabled={busy || loading} className={button} onClick={() => void load()}>{es ? 'Actualizar y recuperar cargas' : 'Refresh and recover uploads'}</button>
    {loading ? <p role="status">{es ? 'Cargando registros…' : 'Loading records…'}</p> : !filtered.length ? <p className="py-5 text-sm text-muted-foreground">{es ? 'No hay fotos de esta zona y ángulo. Puedes agregar la primera abajo.' : 'No photos for this area and angle. Add your first one below.'}</p> : <>
      {filtered.length >= 2 && !all && <fieldset className="grid gap-4 sm:grid-cols-2"><legend className="mb-3 font-semibold text-foreground">{es ? 'Comparar dos fotos' : 'Compare two photos'}</legend>
        {[0,1].map((side) => <div key={side}><label htmlFor={`${id}-compare-${side}`} className="text-sm text-foreground">{side === 0 ? (es ? 'Foto A' : 'Photo A') : (es ? 'Foto B' : 'Photo B')}</label><select id={`${id}-compare-${side}`} className={`${control} mt-1`} value={side === 0 ? first?.id : second?.id} onChange={(e) => setSelected(side === 0 ? [e.target.value, second?.id ?? ''] : [first?.id ?? '', e.target.value])}>
          {filtered.filter((p) => p.id !== (side === 0 ? second?.id : first?.id)).map((p) => <option key={p.id} value={p.id}>{p.date} · {PHOTO_VIEWS[p.view ?? 'unspecified'][lang]}{p.note ? ` · ${p.note}` : ''}</option>)}
        </select></div>)}
      </fieldset>}
      <div className="grid grid-cols-2 gap-3 sm:gap-6">{shown.map((photo) => <PhotoTile key={photo.id} photo={photo} owner={userId} lang={lang} onDelete={remove} />)}</div>
      {filtered.length > 2 && <button type="button" className={button} onClick={() => setAll((v) => !v)}>{all ? (es ? 'Volver a comparar dos' : 'Compare two again') : es ? `Ver historial (${filtered.length})` : `View history (${filtered.length})`}</button>}
    </>}
    <details className="border-t border-border pt-4">
      <summary className="min-h-12 cursor-pointer font-semibold text-foreground">{es ? 'Agregar foto personal' : 'Add personal photo'}</summary>
      <form onSubmit={upload} className="mt-3 space-y-3">
        <fieldset disabled={busy} className="space-y-3"><legend className="sr-only">{es ? 'Datos de la foto' : 'Photo information'}</legend>
          <label htmlFor={`${id}-date`} className="block text-sm text-foreground">{es ? 'Fecha de la foto' : 'Photo date'}</label>
          <input id={`${id}-date`} name="date" type="date" required max={toLocalISO(new Date())} className={control} value={date} onChange={(e) => setDate(e.target.value)} />
          <label htmlFor={`${id}-view`} className="block text-sm text-foreground">{es ? 'Ángulo de la foto' : 'Photo angle'}</label>
          <select id={`${id}-view`} name="view" className={control} value={view} onChange={(e) => setView(e.target.value as PhotoView)}>{Object.entries(PHOTO_VIEWS).map(([key,label]) => <option key={key} value={key}>{label[lang]}</option>)}</select>
          <label htmlFor={`${id}-note`} className="block text-sm text-foreground">{es ? 'Nota de la foto (opcional)' : 'Photo note (optional)'}</label>
          <input id={`${id}-note`} name="note" maxLength={200} className={control} value={note} onChange={(e) => setNote(e.target.value)} />
          <label htmlFor={`${id}-file`} className="block text-sm text-foreground">{es ? 'Archivo JPG, PNG o WebP (máximo 12 MB)' : 'JPG, PNG or WebP file (up to 12 MB)'}</label>
          <input id={`${id}-file`} ref={input} name="photo" type="file" required accept="image/jpeg,image/png,image/webp" className={`${control} py-3`} onChange={(e) => { setFile(e.target.files?.[0] ?? null); setSaved(false); }} />
          <p className="text-sm text-muted-foreground">{es ? 'La foto se convierte a JPG y se reduce antes de subirla, quitando los metadatos EXIF, como la ubicación. Requiere conexión.' : 'The photo is converted to JPG and resized before upload, removing EXIF metadata such as location. Requires a connection.'}</p>
          <button type="submit" className="min-h-12 rounded-full bg-primary px-5 font-semibold text-primary-foreground disabled:opacity-50">{busy ? (es ? 'Guardando foto…' : 'Saving photo…') : (es ? 'Guardar foto privada' : 'Save private photo')}</button>
        </fieldset>
        {saved && <p role="status" className="text-sm text-muted-foreground">{es ? 'Foto guardada. Si no aparece, revisa el filtro de ángulo.' : 'Photo saved. If it is not visible, check the angle filter.'}</p>}
        {uploadError && <p role="alert" className="text-sm text-destructive">{es ? 'No pudimos guardar la foto. Revisa el formato, tamaño, sesión y conexión e inténtalo de nuevo.' : 'Could not save the photo. Check its format, size, your session and connection, then retry.'}</p>}
      </form>
    </details>
    <p className="text-sm text-muted-foreground">{es ? 'Descargar es opcional. Las copias descargadas o capturas de pantalla quedan fuera de la protección de Azela. Al eliminar una foto aquí, esas copias no se borran.' : 'Downloading is optional. Downloads and screenshots are outside Azela’s protection. Deleting a photo here does not delete those copies.'}</p>
  </section>;
}
export const ProgressPhotos: React.FC<{ lang: Lang; defaultArea?: PhotoArea }> = ({ lang, defaultArea = 'abdomen' }) =>
  <AccountScope>{(userId) => <PhotoPanel lang={lang} userId={userId} defaultArea={defaultArea} />}</AccountScope>;
export default ProgressPhotos;
