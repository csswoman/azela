'use client';
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AccountScope } from '@/components/AccountScope';
import { useAppStore } from '@/stores/appStore';
import { supabase } from '@/lib/supabase';
import { readProgressPhoto } from '@/services/progressPhotosService';
import { savePreparedPhoto, useProgressPhotos, useWindowConceal, type PrivatePhoto as Photo } from '@/hooks/useProgressPhotos';
import { BODY_PHOTO_AREAS, PHOTO_AREAS, PHOTO_VIEWS, photoFileName, type PhotoArea, type PhotoView } from '@/lib/photos/progress';
import { FG_AREAS, fgAreasForPhotoArea, type FGArea } from '@/lib/pmos/wellbeing';
import { RECORDS_REFRESH_EVENT } from '@/lib/sync/recordEvents';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { usePmosToolsVisible } from '@/hooks/useOnboardingAnswers';

import { BodySilhouette } from '@/features/health/components/body/BodySilhouette';
import { fmtDate } from '@/features/health/components/body/measureText';
import { toLocalISO } from '@/lib/medications/schedule';
import { Icon } from '@/components/ui/Icon';
import { Dialog } from '@/components/ui/Dialog';
import { InfoTooltip } from '@/components/ui/InfoTooltip';

/** Angle filters shown as chips; other angles still appear under "all". */
const ANGLE_FILTERS = ['all', 'front', 'side', 'back'] as const satisfies readonly (PhotoView | 'all')[];

type Lang = 'es' | 'en';
interface LatestHirsutism { date: string; total: number; scores: Partial<Record<FGArea, number>> }
const control = 'min-h-12 w-full min-w-0 rounded-2xl border-0 bg-secondary px-4 py-2 text-base text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary';
const solid = 'inline-flex items-center justify-center gap-2 min-h-12 rounded-full bg-primary px-6 font-semibold text-primary-foreground hover:bg-primary-hover transition-colors cursor-pointer disabled:opacity-50';
const round = 'grid size-11 place-items-center rounded-full bg-secondary transition-colors hover:bg-segmented cursor-pointer disabled:opacity-50';
const button = 'min-h-11 rounded-full bg-secondary px-4 text-sm font-semibold text-foreground hover:bg-segmented transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50';

function PhotoTile({ photo, owner, lang, onDelete, picker }: { photo: Photo; owner: string; lang: Lang; onDelete: (id: string) => Promise<boolean>; picker?: React.ReactNode }) {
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
  const conceal = useCallback(() => { hide(); downloadRequest.current?.abort(); }, [hide]);
  useWindowConceal(conceal);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false; request.current?.abort(); downloadRequest.current?.abort();
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
      for (const [value, timer] of downloadUrls.current) { clearTimeout(timer); URL.revokeObjectURL(value); }
      downloadUrls.current.clear();
    };
  }, []);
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
  const when = fmtDate(photo.date, !es);
  const name = es ? `foto del ${when}` : `photo from ${when}`;
  return <figure className="flex min-w-0 flex-col gap-2">
    <button type="button" onClick={() => void reveal()} aria-pressed={!!url} aria-label={url || busy ? (es ? `Ocultar ${name}` : `Hide ${name}`) : (es ? `Mostrar ${name}` : `Show ${name}`)}
      className="grid aspect-[4/5] w-full place-items-center overflow-hidden rounded-2xl bg-lila-soft text-sm font-semibold text-lila-ink cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
      {url
        ? <img src={url} alt={`${PHOTO_AREAS[photo.area][lang]}, ${when}`} className="h-full w-full object-contain" draggable={false} />
        : <span className="flex flex-col items-center gap-1.5 px-2 text-center">{!busy && <Icon name="visibility" size={26} />}{busy ? (es ? 'Cargando foto privada…' : 'Loading private photo…') : (es ? 'Mostrar foto' : 'Show photo')}</span>}
    </button>
    {picker}
    <figcaption className="space-y-1 text-[13px] text-muted-foreground">
      {!picker && <p><b className="font-semibold text-foreground">{when}</b>, {PHOTO_VIEWS[photo.view ?? 'unspecified'][lang].toLowerCase()}</p>}
      {photo.note && <p className="break-words">{photo.note}</p>}
      {photo.upload_status === 'pending' && <p>{es ? 'Carga por confirmar. Si la foto no abre, puedes eliminar este registro y volver a subirla.' : 'Upload unconfirmed. If the photo does not open, delete this record and upload it again.'}</p>}
    </figcaption>
    <div className="flex gap-1.5">
      <button type="button" disabled={action} className={`${round} text-foreground`} title={es ? 'Descargar' : 'Download'} aria-label={es ? `Descargar ${name}` : `Download ${name}`} onClick={() => void download()}><Icon name="download" size={20} /></button>
      <button type="button" disabled={action} className={`${round} text-destructive`} title={es ? 'Eliminar' : 'Delete'} aria-label={es ? `Eliminar ${name}` : `Delete ${name}`} onClick={() => void remove()}><Icon name="delete" size={20} /></button>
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
  const { photos, loading, error, load, remove, own } = useProgressPhotos(userId, BODY_PHOTO_AREAS);
  const [latestMfg, setLatestMfg] = useState<LatestHirsutism | null>(null);
  const [selected, setSelected] = useState<[string, string]>(['', '']);
  const [all, setAll] = useState(false);
  const [uploadError, setUploadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [adding, setAdding] = useState(false);
  const input = useRef<HTMLInputElement>(null);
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
  const comparing = filtered.length >= 2 && !all;
  const comparePicker = (side: number) => <label className="block text-[13px] text-muted-foreground">{side === 0 ? (es ? 'Foto A' : 'Photo A') : (es ? 'Foto B' : 'Photo B')}
    <select className={`${control} mt-1 !pl-3 !pr-8 text-ellipsis`} value={side === 0 ? first?.id : second?.id} onChange={(e) => setSelected(side === 0 ? [e.target.value, second?.id ?? ''] : [first?.id ?? '', e.target.value])}>
      {filtered.filter((p) => p.id !== (side === 0 ? second?.id : first?.id)).map((p) => <option key={p.id} value={p.id}>{fmtDate(p.date, !es)}, {PHOTO_VIEWS[p.view ?? 'unspecified'][lang].toLowerCase()}{p.note ? `, ${p.note}` : ''}</option>)}
    </select></label>;
  const upload = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!file || !userId || !own()) return;
    setBusy(true); setUploadError(false); setSaved(false);
    try {
      if (!(await savePreparedPhoto(userId, file, { area, view, date, note })) || !own()) return;
      setNote(''); setFile(null); if (input.current) input.current.value = '';
      setSaved(true); setAdding(false); setSelected(['', '']);
      if (angle !== 'all' && angle !== view) setAngle('all');
      await load();
    } catch { if (own()) { setUploadError(true); await load(); } }
    finally { if (own()) setBusy(false); }
  };
  const chip = (on: boolean) => `shrink-0 min-h-11 px-4 rounded-full text-sm transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${on ? 'bg-rosa-soft text-vino font-semibold ring-[1.5px] ring-inset ring-rosa' : 'bg-secondary text-foreground font-medium hover:bg-segmented'}`;
  const areaName = PHOTO_AREAS[area][lang];
  const header = <div className="flex items-start justify-between gap-3">
    <div className="flex items-center gap-2 min-w-0">
      <h2 id={`${id}-title`} className="text-xl font-semibold tracking-tight text-foreground">{es ? 'Fotos privadas del cuerpo' : 'Private body photos'}</h2>
      <InfoTooltip label={es ? 'Cómo se protegen tus fotos' : 'How your photos are protected'}>
        {es ? 'Abdomen, cintura y otras zonas del cuerpo; las fotos de piel están en Piel. El acceso desde la app está restringido a tu cuenta. Se muestran solo cuando lo decides y se ocultan al salir de esta ventana. Antes de subirla, la foto se convierte a JPG y se le quitan los metadatos, como la ubicación.' : 'Abdomen, waist and other body areas; skin photos live in Skin care. In-app access is restricted to your account. Photos appear only when you choose and hide when this window loses focus. Before upload, each photo is converted to JPG and stripped of metadata such as location.'}
      </InfoTooltip>
    </div>
    <span className="shrink-0 inline-flex items-center gap-1.5 min-h-9 text-sm font-semibold text-verde-ink whitespace-nowrap">
      <Icon name="lock" size={16} weight="bold" />{es ? 'Solo tú' : 'Only you'}
    </span>
  </div>;
  if (!userId) return <section className="flex flex-col gap-4 h-full rounded-card bg-card p-5 sm:p-6 min-w-0" aria-labelledby={`${id}-title`}>
    {header}
    <p className="text-sm text-muted-foreground">{es ? 'Inicia sesión para guardar y ver tus fotos personales.' : 'Sign in to save and view your personal photos.'}</p>
  </section>;
  const closeForm = () => { if (busy) return; setAdding(false); setUploadError(false); setFile(null); };
  const openForm = () => { setAdding(true); setSaved(false); };
  const form = adding && <Dialog title={es ? `Nueva foto de ${areaName.toLowerCase()}` : `New ${areaName.toLowerCase()} photo`} onClose={closeForm}><form onSubmit={upload} className="flex flex-col gap-3">
    <fieldset disabled={busy} className="flex flex-col gap-3 min-w-0 border-0 p-0 m-0">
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
      <button type="submit" className={`${solid} mt-1`}>{busy ? (es ? 'Guardando foto…' : 'Saving photo…') : (es ? 'Guardar foto' : 'Save photo')}</button>
    </fieldset>
    {uploadError && <p role="alert" className="text-sm text-destructive">{es ? 'No pudimos guardar la foto. Revisa el formato, tamaño, sesión y conexión e inténtalo de nuevo.' : 'Could not save the photo. Check its format, size, your session and connection, then retry.'}</p>}
  </form></Dialog>;
  return <section className="flex flex-col gap-5 h-full rounded-card bg-card p-5 sm:p-6 min-w-0" aria-labelledby={`${id}-title`}>
    {header}
    <div className="flex flex-col gap-3">
      <div role="group" aria-label={es ? 'Zona corporal' : 'Body area'} className="flex gap-2 overflow-x-auto scrollbar-hide -mx-1 px-1 sm:flex-wrap">
        {BODY_PHOTO_AREAS.map((key) => <button key={key} type="button" aria-pressed={area === key} disabled={busy} className={chip(area === key)} onClick={() => { setArea(key); setSelected(['','']); setAll(false); }}>{PHOTO_AREAS[key][lang]}</button>)}
      </div>
      <div role="group" aria-label={es ? 'Ángulo' : 'Angle'} className="flex gap-x-5 overflow-x-auto scrollbar-hide px-1 text-sm">
        {ANGLE_FILTERS.map((key) => <button key={key} type="button" aria-pressed={angle === key} className={`shrink-0 min-h-11 transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${angle === key ? 'text-vino font-semibold underline decoration-2 underline-offset-8' : 'text-muted-foreground hover:text-foreground'}`} onClick={() => { setAngle(key); setSelected(['','']); if (key !== 'all') setView(key); }}>{key === 'all' ? (es ? 'Todos los ángulos' : 'All angles') : PHOTO_VIEWS[key][lang]}</button>)}
      </div>
    </div>
    {error && <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive"><p>{es ? 'No pudimos cargar tus fotos.' : 'Could not load your photos.'}</p><button type="button" className={button} onClick={() => void load()}>{es ? 'Reintentar' : 'Retry'}</button></div>}
    {saved && <p role="status" className="text-sm text-verde-ink font-medium">{es ? 'Foto guardada.' : 'Photo saved.'}</p>}
    {mfgCard}
    {loading ? <p role="status" className="py-10 text-center text-sm text-muted-foreground">{es ? 'Cargando fotos…' : 'Loading photos…'}</p> : !filtered.length ? <div className="my-auto flex flex-col items-center gap-2.5 py-3 text-center">
      <svg viewBox="60 0 320 400" aria-hidden="true" className="h-40"><BodySilhouette fill="var(--border-separator)" /></svg>
      <h3 className="text-base font-semibold text-foreground">{angle === 'all' ? (es ? `Aún no hay fotos de ${areaName.toLowerCase()}` : `No ${areaName.toLowerCase()} photos yet`) : (es ? `Aún no hay fotos de ${areaName.toLowerCase()} de ${PHOTO_VIEWS[angle][lang].toLowerCase()}` : `No ${PHOTO_VIEWS[angle][lang].toLowerCase()} ${areaName.toLowerCase()} photos yet`)}</h3>
      <p className="max-w-sm text-sm text-muted-foreground text-pretty">{es ? 'Para comparar, usa luz, postura, distancia y ángulo parecidos. Las fotos no calculan medidas ni evalúan tu piel.' : 'For comparison, use similar light, posture, distance and angle. Photos do not calculate measurements or assess your skin.'}</p>
      <button type="button" className={`${solid} mt-1`} onClick={openForm}><Icon name="add_a_photo" size={18} />{es ? 'Añadir foto' : 'Add photo'}</button>
    </div> : <>
      <div className={`grid gap-3 sm:gap-4 ${comparing ? 'grid-cols-2' : 'grid-cols-[repeat(auto-fill,minmax(9rem,1fr))]'}`}>{shown.map((photo, side) => <PhotoTile key={photo.id} photo={photo} owner={userId} lang={lang} onDelete={remove} picker={comparing ? comparePicker(side) : undefined} />)}</div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <button type="button" className={`${button} inline-flex items-center gap-2`} onClick={openForm}><Icon name="add_a_photo" size={18} />{es ? 'Añadir foto' : 'Add photo'}</button>
        {filtered.length > 2 && <button type="button" className="min-h-11 text-sm font-semibold text-vino underline underline-offset-4 cursor-pointer" onClick={() => setAll((v) => !v)}>{all ? (es ? 'Volver a comparar dos' : 'Compare two again') : es ? `Ver historial (${filtered.length})` : `View history (${filtered.length})`}</button>}
      </div>
    </>}
    {form}
    <p className="text-sm text-muted-foreground text-pretty">{es ? 'No se comparten con tu pareja ni se incluyen en PDF o IA. Las descargas y capturas quedan fuera de la protección de Azela.' : 'Not shared with your partner or included in PDFs or AI. Downloads and screenshots are outside Azela’s protection.'}</p>
  </section>;
}
export const ProgressPhotos: React.FC<{ lang: Lang; defaultArea?: PhotoArea; showPmos?: boolean }> = ({ lang, defaultArea = 'abdomen', showPmos }) => {
  const pmosVisible = usePmosToolsVisible();
  const effectiveShowPmos = showPmos ?? pmosVisible;
  return <AccountScope>{(userId) => <PhotoPanel lang={lang} userId={userId} defaultArea={defaultArea} showPmos={effectiveShowPmos} />}</AccountScope>;
};
export default ProgressPhotos;
