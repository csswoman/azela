'use client';
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AccountScope } from '@/components/AccountScope';
import { useAppStore } from '@/stores/appStore';
import { supabase } from '@/lib/supabase';
import { deleteProgressPhoto, readProgressPhoto, uploadProgressPhoto, recoverProgressPhotoUploads } from '@/services/progressPhotosService';
import { prepareProgressPhoto } from '@/lib/photos/prepare';
import { BODY_PHOTO_AREAS, PHOTO_AREAS, PHOTO_VIEWS, PROGRESS_PHOTO_BUCKET, photoFileName, type ProgressPhoto, type PhotoArea, type PhotoView } from '@/lib/photos/progress';
import { FG_AREAS, fgAreasForPhotoArea, type FGArea } from '@/lib/pmos/wellbeing';
import { RECORDS_REFRESH_EVENT } from '@/lib/sync/recordEvents';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { usePmosToolsVisible } from '@/hooks/useOnboardingAnswers';

/** Body photos only: skin areas are shown in the skincare view, so a photo never appears in both. */
const BODY_AREAS = new Set<string>(BODY_PHOTO_AREAS);
import { toLocalISO } from '@/lib/medications/schedule';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';

/** Angle filters shown as chips; other angles still appear under "all". */
const ANGLE_FILTERS = ['all', 'front', 'side', 'back'] as const satisfies readonly (PhotoView | 'all')[];

type Lang = 'es' | 'en';
type Photo = Omit<ProgressPhoto, 'path'>;
interface LatestHirsutism { date: string; total: number; scores: Partial<Record<FGArea, number>> }
const control = 'min-h-12 w-full min-w-0 rounded-xl border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary';
const button = 'min-h-11 rounded-full bg-secondary px-4 text-sm font-semibold text-foreground hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50';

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

function PhotoPanel({ lang, userId, defaultArea, showPmos }: { lang: Lang; userId: string | null; defaultArea: PhotoArea; showPmos: boolean }) {
  const es = lang === 'es';
  const id = useId();
  const revision = useRecordsRevision();
  const [area, setArea] = useState<PhotoArea>(defaultArea);
  const [angle, setAngle] = useState<PhotoView | 'all'>('all');
  const [view, setView] = useState<PhotoView>('unspecified');
  const [date, setDate] = useState(toLocalISO(new Date()));
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [latestMfg, setLatestMfg] = useState<LatestHirsutism | null>(null);
  const [selected, setSelected] = useState<[string, string]>(['', '']);
  const [all, setAll] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [uploadError, setUploadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [adding, setAdding] = useState(false);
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
  useEffect(() => {
    if (!userId || !showPmos) { setLatestMfg(null); return; }
    let live = true;
    const loadMfg = async () => {
      const { data, error: err } = await supabase
        .from('hirsutism_scores')
        .select('date,total,scores')
        .eq('user_id', userId)
        .order('date', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!live) return;
      if (err || !data) { setLatestMfg(null); return; }
      setLatestMfg({
        date: String(data.date).slice(0, 10),
        total: Number(data.total),
        scores: (data.scores as Partial<Record<FGArea, number>> | null) ?? {},
      });
    };
    void loadMfg();
    const onRefresh = () => { void loadMfg(); };
    window.addEventListener(RECORDS_REFRESH_EVENT, onRefresh);
    return () => {
      live = false;
      window.removeEventListener(RECORDS_REFRESH_EVENT, onRefresh);
    };
  }, [userId, showPmos, revision]);

  const matchingFgZones = useMemo(() => fgAreasForPhotoArea(area), [area]);
  const mfgCard = showPmos && latestMfg && matchingFgZones.length > 0 ? (
    <aside
      aria-label={es ? `Puntuación mFG de ${PHOTO_AREAS[area].es.toLowerCase()}` : `mFG score for ${PHOTO_AREAS[area].en.toLowerCase()}`}
      className="rounded-2xl bg-secondary p-4 flex flex-col gap-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
          <Icon name="spa" size={16} className="text-vino" />
          {es ? `Escala mFG · ${PHOTO_AREAS[area].es}` : `mFG score · ${PHOTO_AREAS[area].en}`}
        </span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {latestMfg.date} · {es ? `Total ${latestMfg.total}/36` : `Total ${latestMfg.total}/36`}
        </span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ul className="flex flex-wrap gap-2">
          {matchingFgZones.map((zoneKey) => {
            const meta = FG_AREAS.find((a) => a.key === zoneKey);
            const raw = latestMfg.scores[zoneKey];
            const val = raw != null && Number.isFinite(Number(raw)) ? Math.max(0, Math.min(4, Math.round(Number(raw)))) : null;
            return (
              <li key={zoneKey} className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1 text-xs font-semibold text-foreground tabular-nums">
                <span>{meta?.[lang] ?? zoneKey}:</span>
                <span className="text-vino">{val != null ? `${val}/4` : '—'}</span>
              </li>
            );
          })}
        </ul>
        <Link href="/pmos?tab=skin" className="inline-flex items-center gap-1 min-h-10 text-xs font-semibold text-vino hover:underline underline-offset-4">
          {es ? 'Actualizar en SOMP' : 'Update in PMOS'}
          <Icon name="arrow_forward" size={13} />
        </Link>
      </div>
    </aside>
  ) : null;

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
      setSaved(true); setAdding(false); setSelected(['', '']);
      if (angle !== 'all' && angle !== view) setAngle('all');
      await load();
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
  const chip = (on: boolean) => `shrink-0 min-h-11 px-4 rounded-full text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${on ? 'bg-foreground text-background font-semibold' : 'bg-secondary text-foreground hover:bg-accent'}`;
  const areaName = PHOTO_AREAS[area][lang];
  const header = <div className="flex items-start justify-between gap-3">
    <div className="flex items-center gap-2 min-w-0">
      <h2 id={`${id}-title`} className="text-xl font-semibold tracking-tight text-foreground">{es ? 'Fotos privadas del cuerpo' : 'Private body photos'}</h2>
      <InfoTooltip label={es ? 'Cómo se protegen tus fotos' : 'How your photos are protected'}>
        {es ? 'Abdomen, cintura y otras zonas del cuerpo; las fotos de piel están en Piel. El acceso desde la app está restringido a tu cuenta. Se muestran solo cuando lo decides y se ocultan al salir de esta ventana. Antes de subirla, la foto se convierte a JPG y se le quitan los metadatos, como la ubicación.' : 'Abdomen, waist and other body areas; skin photos live in Skin care. In-app access is restricted to your account. Photos appear only when you choose and hide when this window loses focus. Before upload, each photo is converted to JPG and stripped of metadata such as location.'}
      </InfoTooltip>
    </div>
    <span className="shrink-0 inline-flex items-center gap-1.5 min-h-9 px-3 rounded-full bg-secondary text-sm font-semibold text-foreground">
      <Icon name="lock" size={14} weight="bold" />{es ? 'Solo tú' : 'Only you'}
    </span>
  </div>;
  if (!userId) return <section className="flex flex-col gap-4 rounded-3xl bg-card p-5 sm:p-7 min-w-0" aria-labelledby={`${id}-title`}>
    {header}
    <p className="text-sm text-muted-foreground">{es ? 'Inicia sesión para guardar y ver tus fotos personales.' : 'Sign in to save and view your personal photos.'}</p>
  </section>;
  const form = <form onSubmit={upload} className="flex flex-col gap-3 rounded-2xl bg-secondary p-4 sm:p-5">
    <fieldset disabled={busy} className="flex flex-col gap-3 min-w-0"><legend className="mb-1 font-semibold text-foreground">{es ? `Nueva foto de ${areaName.toLowerCase()}` : `New ${areaName.toLowerCase()} photo`}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label htmlFor={`${id}-date`} className="block text-sm text-muted-foreground">{es ? 'Fecha de la foto' : 'Photo date'}</label>
          <input id={`${id}-date`} name="date" type="date" required max={toLocalISO(new Date())} className={`${control} mt-1`} value={date} onChange={(e) => setDate(e.target.value)} /></div>
        <div><label htmlFor={`${id}-view`} className="block text-sm text-muted-foreground">{es ? 'Ángulo' : 'Angle'}</label>
          <select id={`${id}-view`} name="view" className={`${control} mt-1`} value={view} onChange={(e) => setView(e.target.value as PhotoView)}>{Object.entries(PHOTO_VIEWS).map(([key,label]) => <option key={key} value={key}>{label[lang]}</option>)}</select></div>
      </div>
      <div><label htmlFor={`${id}-note`} className="block text-sm text-muted-foreground">{es ? 'Nota (opcional)' : 'Note (optional)'}</label>
        <input id={`${id}-note`} name="note" maxLength={200} className={`${control} mt-1`} value={note} onChange={(e) => setNote(e.target.value)} /></div>
      <div><label htmlFor={`${id}-file`} className="block text-sm text-muted-foreground">{es ? 'Archivo JPG, PNG o WebP (máximo 12 MB)' : 'JPG, PNG or WebP file (up to 12 MB)'}</label>
        <input id={`${id}-file`} ref={input} name="photo" type="file" required accept="image/jpeg,image/png,image/webp" className={`${control} mt-1 py-3`} onChange={(e) => { setFile(e.target.files?.[0] ?? null); setSaved(false); }} /></div>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="min-h-12 rounded-full bg-vino px-6 font-semibold text-card hover:opacity-90 disabled:opacity-50">{busy ? (es ? 'Guardando foto…' : 'Saving photo…') : (es ? 'Guardar foto' : 'Save photo')}</button>
        <button type="button" className="min-h-12 rounded-full px-4 text-sm font-semibold text-muted-foreground hover:text-foreground" onClick={() => { setAdding(false); setUploadError(false); }}>{es ? 'Cancelar' : 'Cancel'}</button>
      </div>
    </fieldset>
    {uploadError && <p role="alert" className="text-sm text-destructive">{es ? 'No pudimos guardar la foto. Revisa el formato, tamaño, sesión y conexión e inténtalo de nuevo.' : 'Could not save the photo. Check its format, size, your session and connection, then retry.'}</p>}
  </form>;
  return <section className="flex flex-col gap-5 rounded-3xl bg-card p-5 sm:p-7 min-w-0" aria-labelledby={`${id}-title`}>
    {header}
    <div className="flex flex-col gap-3">
      <div role="group" aria-label={es ? 'Zona corporal' : 'Body area'} className="flex gap-2 overflow-x-auto scrollbar-hide -mx-1 px-1 sm:flex-wrap">
        {BODY_PHOTO_AREAS.map((key) => <button key={key} type="button" aria-pressed={area === key} disabled={busy} className={chip(area === key)} onClick={() => { setArea(key); setSelected(['','']); setAll(false); }}>{PHOTO_AREAS[key][lang]}</button>)}
      </div>
      {/* Angle is a secondary filter: a segmented control, so it reads apart from the area chips. */}
      <div role="group" aria-label={es ? 'Ángulo' : 'Angle'} className="self-start flex gap-1 bg-segmented p-1 rounded-full overflow-x-auto scrollbar-hide max-w-full">
        {ANGLE_FILTERS.map((key) => <button key={key} type="button" aria-pressed={angle === key} className={`shrink-0 min-h-10 px-4 rounded-full text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${angle === key ? 'bg-card text-foreground font-semibold shadow-xs' : 'text-muted-foreground hover:text-foreground'}`} onClick={() => { setAngle(key); setSelected(['','']); if (key !== 'all') setView(key); }}>{key === 'all' ? (es ? 'Todos los ángulos' : 'All angles') : PHOTO_VIEWS[key][lang]}</button>)}
      </div>
    </div>
    {error && <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive"><p>{es ? 'No pudimos cargar tus fotos.' : 'Could not load your photos.'}</p><button type="button" className={button} onClick={() => void load()}>{es ? 'Reintentar' : 'Retry'}</button></div>}
    {saved && <p role="status" className="text-sm text-leaf font-medium">{es ? 'Foto guardada.' : 'Photo saved.'}</p>}
    {mfgCard}
    {loading ? <p role="status" className="py-10 text-center text-sm text-muted-foreground">{es ? 'Cargando fotos…' : 'Loading photos…'}</p> : !filtered.length ? (adding ? form : <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border-empty px-5 py-10 text-center">
      <Icon name="add_a_photo" size={36} weight="light" className="text-muted-foreground/60" />
      <p className="text-base font-semibold text-foreground">{angle === 'all' ? (es ? `Aún no hay fotos de ${areaName.toLowerCase()}` : `No ${areaName.toLowerCase()} photos yet`) : (es ? `Aún no hay fotos de ${areaName.toLowerCase()} de ${PHOTO_VIEWS[angle][lang].toLowerCase()}` : `No ${PHOTO_VIEWS[angle][lang].toLowerCase()} ${areaName.toLowerCase()} photos yet`)}</p>
      <p className="max-w-sm text-sm text-muted-foreground text-pretty">{es ? 'Para comparar, usa luz, postura, distancia y ángulo parecidos. Las fotos no calculan medidas ni evalúan tu piel.' : 'For comparison, use similar light, posture, distance and angle. Photos do not calculate measurements or assess your skin.'}</p>
      <button type="button" className="mt-1 min-h-12 rounded-full bg-vino px-6 font-semibold text-card hover:opacity-90" onClick={() => { setAdding(true); setSaved(false); }}>{es ? 'Añadir foto' : 'Add photo'}</button>
    </div>) : <>
      {filtered.length >= 2 && !all && <fieldset className="grid gap-3 sm:grid-cols-2"><legend className="mb-2 font-semibold text-foreground">{es ? 'Comparar dos fotos' : 'Compare two photos'}</legend>
        {[0,1].map((side) => <div key={side}><label htmlFor={`${id}-compare-${side}`} className="text-sm text-muted-foreground">{side === 0 ? (es ? 'Foto A' : 'Photo A') : (es ? 'Foto B' : 'Photo B')}</label><select id={`${id}-compare-${side}`} className={`${control} mt-1`} value={side === 0 ? first?.id : second?.id} onChange={(e) => setSelected(side === 0 ? [e.target.value, second?.id ?? ''] : [first?.id ?? '', e.target.value])}>
          {filtered.filter((p) => p.id !== (side === 0 ? second?.id : first?.id)).map((p) => <option key={p.id} value={p.id}>{p.date} · {PHOTO_VIEWS[p.view ?? 'unspecified'][lang]}{p.note ? ` · ${p.note}` : ''}</option>)}
        </select></div>)}
      </fieldset>}
      <div className="grid grid-cols-2 gap-3 sm:gap-5">{shown.map((photo) => <PhotoTile key={photo.id} photo={photo} owner={userId} lang={lang} onDelete={remove} />)}</div>
      <div className="flex flex-wrap gap-2">
        {filtered.length > 2 && <button type="button" className={button} onClick={() => setAll((v) => !v)}>{all ? (es ? 'Volver a comparar dos' : 'Compare two again') : es ? `Ver historial (${filtered.length})` : `View history (${filtered.length})`}</button>}
        {!adding && <button type="button" className={`${button} inline-flex items-center gap-2`} onClick={() => { setAdding(true); setSaved(false); }}><Icon name="add_a_photo" size={16} />{es ? 'Añadir foto' : 'Add photo'}</button>}
      </div>
      {adding && form}
    </>}
    <p className="text-sm text-muted-foreground text-pretty">{es ? 'No se comparten con tu pareja ni se incluyen en PDF o IA. Las descargas y capturas quedan fuera de la protección de Azela.' : 'Not shared with your partner or included in PDFs or AI. Downloads and screenshots are outside Azela’s protection.'}</p>
  </section>;
}
export const ProgressPhotos: React.FC<{ lang: Lang; defaultArea?: PhotoArea; showPmos?: boolean }> = ({ lang, defaultArea = 'abdomen', showPmos }) => {
  const pmosVisible = usePmosToolsVisible();
  const effectiveShowPmos = showPmos ?? pmosVisible;
  return <AccountScope>{(userId) => <PhotoPanel lang={lang} userId={userId} defaultArea={defaultArea} showPmos={effectiveShowPmos} />}</AccountScope>;
};
export default ProgressPhotos;
