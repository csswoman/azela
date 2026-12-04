'use client';

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { useAppStore } from '@/stores/appStore';
import { supabase } from '@/lib/supabase';
import { toLocalISO } from '@/lib/medications/schedule';
import { prepareProgressPhoto } from '@/lib/photos/prepare';
import { PHOTO_AREAS, PHOTO_VIEWS, PROGRESS_PHOTO_BUCKET, type PhotoArea, type PhotoView, type ProgressPhoto } from '@/lib/photos/progress';
import { deleteProgressPhoto, readProgressPhoto, recoverProgressPhotoUploads, uploadProgressPhoto } from '@/services/progressPhotosService';
import { dayOfUse, productLabel, productsOnDate, SKIN_PHOTO_AREAS, type SkinProduct } from '@/lib/skincare/skincare';

type Lang = 'es' | 'en';
type Photo = Omit<ProgressPhoto, 'path'>;
const COLUMNS = 'id,user_id,date,area,path,note,view,upload_status';
const SKIN_AREAS = new Set<string>(SKIN_PHOTO_AREAS);
const VISIBLE = 4;
const control = 'min-h-12 w-full min-w-0 rounded-xl border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-2 focus-visible:outline-primary';
const AREA_SHORT: Partial<Record<PhotoArea, { es: string; en: string }>> = { face: { es: 'Cara', en: 'Face' } };

const shortDate = (iso: string, es: boolean) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString(es ? 'es-ES' : 'en-US', { day: 'numeric', month: 'short' }).replace('.', '');
const areaLabel = (a: PhotoArea, lang: Lang) => (AREA_SHORT[a] ?? PHOTO_AREAS[a])[lang];
const viewLabel = (v: PhotoView | undefined, lang: Lang) => (v && v !== 'unspecified' ? PHOTO_VIEWS[v][lang].toLowerCase() : '');
const title = (p: Photo, lang: Lang) => [shortDate(p.date, lang === 'es'), areaLabel(p.area, lang), viewLabel(p.view, lang)].filter(Boolean).join(' · ');

/** Fetches photos only while the viewer is open; everything is revoked on close, blur or tab switch. */
function PhotoViewer({ lang, photos, owner, products, onClose, onDelete }: {
  lang: Lang; photos: Photo[]; owner: string; products: SkinProduct[];
  onClose: () => void; onDelete: (id: string) => Promise<boolean>;
}) {
  const es = lang === 'es';
  const id = useId();
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const made: string[] = [];
    void Promise.all(photos.map(async (p) => {
      try {
        const blob = await readProgressPhoto(p.id, controller.signal);
        if (controller.signal.aborted || useAppStore.getState().user?.id !== owner) return;
        const url = URL.createObjectURL(blob); made.push(url);
        setUrls((u) => ({ ...u, [p.id]: url }));
      } catch { if (!controller.signal.aborted) setFailed(true); }
    }));
    const hide = () => onClose();
    const onVisibility = () => { if (document.hidden) onClose(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('blur', hide);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('keydown', onKey);
    return () => {
      controller.abort();
      made.forEach((u) => URL.revokeObjectURL(u));
      window.removeEventListener('blur', hide);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('keydown', onKey);
    };
  }, [photos, owner, onClose]);

  const remove = async (photoId: string) => {
    setBusy(true);
    const ok = await onDelete(photoId);
    setBusy(false); setConfirm(null);
    if (!ok) setFailed(true);
    else if (photos.length === 1) onClose();
  };

  const viewer = (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[94dvh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] border border-border bg-card p-4 sm:p-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id={`${id}-title`} className="text-lg sm:text-xl font-semibold text-foreground">{photos.length > 1 ? (es ? 'Comparar fotos' : 'Compare photos') : (es ? 'Foto privada' : 'Private photo')}</h2>
          <button type="button" onClick={onClose} aria-label={es ? 'Cerrar y ocultar' : 'Close and hide'} className="size-11 -mr-1 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted"><Icon name="close" size={20} /></button>
        </div>
        <div className={`grid gap-4 sm:gap-5 ${photos.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 max-w-md mx-auto'}`}>
          {photos.map((p) => {
            const using = productsOnDate(products, p.date);
            return (
              <figure key={p.id} className="min-w-0 flex flex-col gap-2">
                <div className="aspect-[3/4] overflow-hidden rounded-2xl bg-muted flex items-center justify-center">
                  {urls[p.id]
                    ? <img src={urls[p.id]} alt={title(p, lang)} draggable={false} className="h-full w-full object-contain" />
                    : <p role="status" className="px-3 text-center text-sm text-muted-foreground">{es ? 'Cargando foto privada…' : 'Loading private photo…'}</p>}
                </div>
                <figcaption className="text-sm">
                  <p className="font-semibold text-foreground">{title(p, lang)}</p>
                  {p.note && <p className="text-muted-foreground break-words">{p.note}</p>}
                  {using.length > 0 && <p className="text-muted-foreground">{using.map((u) => `${productLabel(u)} · ${es ? 'día' : 'day'} ${dayOfUse(u, p.date)}`).join(' · ')}</p>}
                </figcaption>
                {confirm === p.id ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm text-foreground">{es ? '¿Eliminar de Azela?' : 'Delete from Azela?'}</span>
                    <button type="button" disabled={busy} onClick={() => void remove(p.id)} className="min-h-11 rounded-full bg-destructive px-4 text-sm font-semibold text-destructive-foreground">{es ? 'Eliminar' : 'Delete'}</button>
                    <button type="button" onClick={() => setConfirm(null)} className="min-h-11 px-3 text-sm">{es ? 'Cancelar' : 'Cancel'}</button>
                  </div>
                ) : (
                  <button type="button" onClick={() => setConfirm(p.id)} className="self-start min-h-11 px-1 text-sm font-semibold text-destructive">{es ? 'Eliminar foto' : 'Delete photo'}</button>
                )}
              </figure>
            );
          })}
        </div>
        {failed && <p role="alert" className="mt-3 text-sm text-destructive">{es ? 'No se pudo completar la acción. Comprueba tu sesión y conexión.' : 'Could not complete the action. Check your session and connection.'}</p>}
        <p className="mt-4 text-sm text-muted-foreground">{es ? 'Las fotos se ocultan al cerrar o al salir de esta ventana. Las capturas de pantalla quedan fuera de la protección de Azela.' : 'Photos hide when you close or leave this window. Screenshots are outside Azela’s protection.'}</p>
      </div>
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(viewer, document.body) : viewer;
}

function UploadDialog({ lang, userId, onClose, onSaved }: { lang: Lang; userId: string; onClose: () => void; onSaved: () => void }) {
  const es = lang === 'es';
  const id = useId();
  const [area, setArea] = useState<PhotoArea>('face');
  const [view, setView] = useState<PhotoView>('front');
  const [date, setDate] = useState(toLocalISO(new Date()));
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setBusy(true); setFailed(false);
    try {
      const blob = await prepareProgressPhoto(file);
      if (useAppStore.getState().user?.id !== userId) return;
      await uploadProgressPhoto(supabase, userId, blob, { area, view, date, note: note.trim() });
      onSaved(); onClose();
    } catch { setFailed(true); onSaved(); }
    finally { setBusy(false); }
  };

  const dialog = (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm" onClick={() => !busy && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[92dvh] overflow-y-auto scrollbar-hide rounded-t-[28px] sm:rounded-[28px] border border-border bg-card p-5 sm:p-7 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="mb-1 flex items-center justify-between gap-3">
          <h2 id={`${id}-title`} className="text-xl font-semibold text-foreground">{es ? 'Subir foto privada' : 'Upload private photo'}</h2>
          <button type="button" disabled={busy} onClick={onClose} aria-label={es ? 'Cerrar' : 'Close'} className="size-11 -mr-2 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted cursor-pointer disabled:opacity-50"><Icon name="close" size={20} /></button>
        </div>
        <p className="mb-4 text-sm text-muted-foreground">{es ? 'Para comparar, usa una luz, postura, distancia y ángulo parecidos.' : 'For comparison, use similar light, posture, distance and angle.'}</p>
        <form onSubmit={submit}>
          <fieldset disabled={busy} className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor={`${id}-area`} className="text-sm text-foreground">{es ? 'Zona' : 'Area'}</label>
                <select id={`${id}-area`} className={`${control} appearance-none mt-1`} value={area} onChange={(e) => setArea(e.target.value as PhotoArea)}>
                  {SKIN_PHOTO_AREAS.map((a) => <option key={a} value={a}>{PHOTO_AREAS[a][lang]}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor={`${id}-view`} className="text-sm text-foreground">{es ? 'Ángulo' : 'Angle'}</label>
                <select id={`${id}-view`} className={`${control} appearance-none mt-1`} value={view} onChange={(e) => setView(e.target.value as PhotoView)}>
                  {Object.entries(PHOTO_VIEWS).map(([k, l]) => <option key={k} value={k}>{l[lang]}</option>)}
                </select>
              </div>
            </div>
            <label htmlFor={`${id}-date`} className="text-sm text-foreground">{es ? 'Fecha' : 'Date'}</label>
            <input id={`${id}-date`} type="date" required max={toLocalISO(new Date())} className={`${control} -mt-2`} value={date} onChange={(e) => setDate(e.target.value)} />
            <label htmlFor={`${id}-note`} className="text-sm text-foreground">{es ? 'Nota (opcional)' : 'Note (optional)'}</label>
            <input id={`${id}-note`} maxLength={200} className={`${control} -mt-2`} value={note} onChange={(e) => setNote(e.target.value)} placeholder={es ? 'ej., Antes de la niacinamida' : 'e.g., Before niacinamide'} />
            <label htmlFor={`${id}-file`} className="text-sm text-foreground">{es ? 'Archivo JPG, PNG o WebP (máx. 12 MB)' : 'JPG, PNG or WebP file (max 12 MB)'}</label>
            <input id={`${id}-file`} type="file" required accept="image/jpeg,image/png,image/webp" className={`${control} -mt-2 py-3`} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            <p className="text-sm text-muted-foreground">{es ? 'Se convierte a JPG y se reduce antes de subirla, quitando metadatos como la ubicación.' : 'It is converted to JPG and resized before upload, removing metadata such as location.'}</p>
          </fieldset>
          {failed && <p role="alert" className="mt-3 text-sm text-destructive">{es ? 'No pudimos guardar la foto. Revisa el formato, tamaño y conexión.' : 'Could not save the photo. Check its format, size and connection.'}</p>}
          <div className="mt-5 flex justify-end gap-3">
            <button type="button" disabled={busy} onClick={onClose} className="min-h-11 rounded-full border border-border px-5 text-sm font-semibold text-foreground hover:bg-muted">{es ? 'Cancelar' : 'Cancel'}</button>
            <button type="submit" disabled={busy || !file} className="cta-bloom min-h-11 rounded-full px-5 text-sm font-bold disabled:opacity-50">{busy ? (es ? 'Guardando…' : 'Saving…') : (es ? 'Guardar foto' : 'Save photo')}</button>
          </div>
        </form>
      </div>
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(dialog, document.body) : dialog;
}

export default function SkinPhotos({ lang, userId, products }: { lang: Lang; userId: string; products: SkinProduct[] }) {
  const es = lang === 'es';
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState<PhotoArea | 'all'>('all');
  const [selected, setSelected] = useState<string[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [viewing, setViewing] = useState<Photo[] | null>(null);
  const [uploading, setUploading] = useState(false);
  const seq = useRef(0);

  const load = useCallback(async () => {
    const token = ++seq.current;
    setError(false);
    const own = () => token === seq.current && useAppStore.getState().user?.id === userId;
    try {
      let result = await supabase.from('progress_photos').select(COLUMNS).eq('user_id', userId).order('date').order('created_at');
      if (!own()) return;
      if (!result.error) {
        const recovered = await recoverProgressPhotoUploads(supabase, userId, new Set((result.data ?? []).map((p) => p.path))).catch(() => 0);
        if (recovered) result = await supabase.from('progress_photos').select(COLUMNS).eq('user_id', userId).order('date').order('created_at');
      }
      if (!own()) return;
      if (result.error) { setError(true); return; }
      setPhotos((result.data ?? []).filter((p) => p.user_id === userId && SKIN_AREAS.has(p.area) && (!p.view || Object.hasOwn(PHOTO_VIEWS, p.view))) as Photo[]);
    } catch { if (own()) setError(true); }
    finally { if (own()) setLoading(false); }
  }, [userId]);
  useEffect(() => { void load(); return () => { seq.current++; }; }, [load]);

  const areas = SKIN_PHOTO_AREAS.filter((a) => photos.some((p) => p.area === a));
  const filtered = photos.filter((p) => filter === 'all' || p.area === filter);
  const shown = showAll ? filtered : filtered.slice(-VISIBLE);
  const picks = selected.map((sid) => photos.find((p) => p.id === sid)).filter((p): p is Photo => !!p);
  const comparable = picks.length === 2 && picks[0].area === picks[1].area && (picks[0].view ?? 'unspecified') === (picks[1].view ?? 'unspecified');

  const pick = (photoId: string) => setSelected((s) => (s.includes(photoId) ? s.filter((x) => x !== photoId) : [...s.slice(-1), photoId]));
  const remove = async (photoId: string) => {
    const result = await deleteProgressPhoto(supabase, PROGRESS_PHOTO_BUCKET, photoId).catch(() => ({ ok: false }));
    if (result.ok) {
      setPhotos((list) => list.filter((p) => p.id !== photoId));
      setSelected((s) => s.filter((x) => x !== photoId));
      setViewing((v) => v && v.filter((p) => p.id !== photoId));
    }
    return result.ok;
  };
  const closeViewer = useCallback(() => setViewing(null), []);
  const closeUpload = useCallback(() => setUploading(false), []);
  const caption = (p: Photo) => {
    if (p.note) return p.note;
    const using = productsOnDate(products, p.date).filter((u) => u.concentration || u.category === 'treatment' || u.category === 'exfoliant' || u.category === 'night');
    return using.map((u) => `${productLabel(u)} · ${es ? 'día' : 'day'} ${dayOfUse(u, p.date)}`).join(' · ');
  };

  const footer = picks.length === 0
    ? (es ? 'Elige dos fotos de la misma zona y ángulo para comparar.' : 'Pick two photos of the same area and angle to compare.')
    : picks.length === 1
      ? (es ? '1 foto elegida. Elige otra para comparar.' : '1 photo picked. Pick another to compare.')
      : comparable
        ? (es ? '2 fotos elegidas: misma zona y ángulo.' : '2 photos picked: same area and angle.')
        : (es ? '2 fotos elegidas: la zona o el ángulo no coinciden.' : '2 photos picked: area or angle differ.');

  return (
    <section id="skin-photos" className="scroll-mt-6 rounded-[28px] bg-card border border-border p-5 sm:p-7 flex flex-col gap-4" aria-labelledby="skin-photos-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h3 id="skin-photos-title" className="text-lg sm:text-xl font-semibold text-foreground tracking-tight">{es ? 'Fotos y cambios' : 'Photos & changes'}</h3>
          <InfoTooltip label={es ? 'Sobre tus fotos' : 'About your photos'}>
            <p>{es ? 'Tus fotos son privadas: no se comparten con tu pareja ni se incluyen en el PDF o la IA. Se muestran solo cuando las abres y se ocultan al salir de la ventana.' : 'Your photos are private: they are not shared with your partner or included in PDFs or AI. They only show when you open them and hide when you leave the window.'}</p>
            <p>{es ? 'Cada foto muestra los productos que usabas ese día y cuántos días llevabas con ellos. No evalúan tu piel ni su tono.' : 'Each photo shows the products you were using that day and for how many days. They do not assess your skin or its tone.'}</p>
          </InfoTooltip>
        </div>
        <button type="button" onClick={() => setUploading(true)} className="inline-flex items-center gap-2 min-h-11 rounded-full bg-muted px-4 text-sm font-semibold text-foreground hover:bg-segmented">
          <Icon name="add_a_photo" size={18} />{es ? 'Subir' : 'Upload'}
        </button>
      </div>

      {areas.length > 1 && (
        <div role="group" aria-label={es ? 'Filtrar por zona' : 'Filter by area'} className="flex flex-wrap gap-2">
          {(['all', ...areas] as const).map((a) => (
            <button key={a} type="button" aria-pressed={filter === a} onClick={() => { setFilter(a); setShowAll(false); }}
              className={`min-h-11 rounded-full px-4 text-sm transition-colors ${filter === a ? 'bg-foreground text-background font-semibold' : 'bg-muted text-foreground hover:bg-segmented'}`}>
              {a === 'all' ? (es ? 'Todas' : 'All') : areaLabel(a, lang)}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive">
          <p>{es ? 'No pudimos cargar tus fotos.' : 'Could not load your photos.'}</p>
          <button type="button" onClick={() => void load()} className="min-h-11 rounded-full border border-border px-4 font-semibold text-foreground">{es ? 'Reintentar' : 'Retry'}</button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 gap-3">{[0, 1].map((i) => <div key={i} className="aspect-[4/3] rounded-3xl bg-muted animate-pulse" />)}</div>
      ) : filtered.length === 0 ? (
        <div className="rounded-3xl bg-muted px-5 py-6 text-sm text-muted-foreground">
          <p className="font-semibold text-foreground">{es ? 'Aún no hay fotos de piel' : 'No skin photos yet'}</p>
          <p className="mt-1">{es ? 'Sube una antes de empezar un producto y otra unas semanas después, con la misma luz y ángulo.' : 'Upload one before starting a product and another a few weeks later, with the same light and angle.'}</p>
        </div>
      ) : (
        <>
          <ul className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
            {shown.map((p) => {
              const n = selected.indexOf(p.id);
              const on = n >= 0;
              const sub = caption(p);
              return (
                <li key={p.id}>
                  <button type="button" aria-pressed={on} onClick={() => pick(p.id)}
                    aria-label={`${title(p, lang)}${sub ? `. ${sub}` : ''}. ${on ? (es ? 'Elegida para comparar' : 'Picked to compare') : (es ? 'Elegir para comparar' : 'Pick to compare')}`}
                    className={`w-full h-full flex flex-col gap-2.5 rounded-3xl border p-1.5 pb-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-primary ${on ? 'border-rosa bg-rosa-soft/50' : 'border-transparent bg-muted hover:bg-segmented'}`}>
                    <span className="relative flex aspect-[16/10] w-full items-center justify-center rounded-[20px] bg-durazno-soft">
                      <Icon name="face" size={36} className="text-durazno-ink/60" />
                      {on && <span className="absolute top-2.5 right-2.5 size-7 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-sm font-bold">{n + 1}</span>}
                      {p.upload_status === 'pending' && <span className="absolute bottom-2 left-2 rounded-full bg-card px-2 py-0.5 text-xs text-muted-foreground">{es ? 'Carga por confirmar' : 'Upload unconfirmed'}</span>}
                    </span>
                    <span className="px-2">
                      <span className="block text-sm font-semibold text-foreground">{title(p, lang)}</span>
                      {sub && <span className="block text-sm text-muted-foreground line-clamp-2">{sub}</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {filtered.length > VISIBLE && (
            <button type="button" onClick={() => setShowAll((v) => !v)} className="self-start min-h-11 px-1 text-sm font-semibold text-vino underline-offset-4 hover:underline">
              {showAll ? (es ? 'Ver solo las últimas' : 'Show only the latest') : (es ? `Ver todas (${filtered.length})` : `View all (${filtered.length})`)}
            </button>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-muted p-3 sm:pl-5">
            <p className="text-sm text-muted-foreground flex-1 min-w-[10rem] px-2 sm:px-0">{footer}</p>
            <button type="button" disabled={picks.length === 0 || (picks.length === 2 && !comparable)} onClick={() => setViewing(picks)}
              className="cta-bloom w-full sm:w-auto justify-center inline-flex items-center gap-2 min-h-11 rounded-full px-5 text-sm font-bold disabled:opacity-50 cursor-pointer">
              <Icon name={picks.length === 2 ? 'compare' : 'visibility'} size={18} />
              {picks.length === 2 ? (es ? 'Comparar' : 'Compare') : (es ? 'Ver foto' : 'View photo')}
            </button>
          </div>
        </>
      )}

      {viewing && viewing.length > 0 && (
        <PhotoViewer lang={lang} photos={viewing} owner={userId} products={products} onClose={closeViewer} onDelete={remove} />
      )}
      {uploading && <UploadDialog lang={lang} userId={userId} onClose={closeUpload} onSaved={() => void load()} />}
    </section>
  );
}
