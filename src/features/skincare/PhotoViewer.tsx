'use client';

import React, { useEffect, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { useAppStore } from '@/stores/appStore';
import { readProgressPhoto } from '@/services/progressPhotosService';
import { useWindowConceal, type PrivatePhoto } from '@/hooks/useProgressPhotos';
import { dayOfUse, productLabel, productsOnDate, type SkinProduct } from '@/lib/skincare/skincare';
import { photoTitle } from './photoText';
import { categoryVars, primaryBtn, Segmented, shortDate, softBtn, tag, type Lang } from './ui';

type Mode = 'slide' | 'side';

/** Fetches photos only while the viewer is open; everything is revoked on close, blur or tab switch. */
export default function PhotoViewer({ lang, photos, owner, products, onClose, onDelete }: {
  lang: Lang; photos: PrivatePhoto[]; owner: string; products: SkinProduct[];
  onClose: () => void; onDelete: (id: string) => Promise<boolean>;
}) {
  const es = lang === 'es';
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<Mode>('slide');
  const [split, setSplit] = useState(50);

  useWindowConceal(onClose);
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
    return () => {
      controller.abort();
      made.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [photos, owner]);

  const remove = async (photoId: string) => {
    setBusy(true); setFailed(false);
    const ok = await onDelete(photoId);
    setBusy(false); setConfirm(null);
    if (!ok) setFailed(true);
  };

  const image = (p: PrivatePhoto, fit: string) => (urls[p.id]
    ? <img src={urls[p.id]} alt={photoTitle(p, lang)} draggable={false} className={`block size-full select-none ${fit}`} />
    : <span role="status" className="grid size-full place-items-center px-3 text-center text-sm text-muted-foreground">{failed ? (es ? 'No se pudo cargar' : 'Could not load') : (es ? 'Cargando foto privada…' : 'Loading private photo…')}</span>);

  const about = (p: PrivatePhoto) => {
    const using = productsOnDate(products, p.date);
    return (
      <div key={p.id} className="flex min-w-0 flex-col gap-2">
        <p className="text-sm font-semibold text-foreground">{photoTitle(p, lang)}</p>
        {p.note && <p className="text-sm text-muted-foreground break-words">{p.note}</p>}
        <div className="flex flex-wrap gap-1.5">
          {using.length === 0
            ? <span className="text-sm text-muted-foreground">{es ? 'Sin productos en uso ese día' : 'No products in use that day'}</span>
            : using.map((u) => <span key={u.id} style={categoryVars(u.category)} className={`${tag} !whitespace-normal bg-[var(--c1)] text-[var(--ct)]`}>{productLabel(u)}, {es ? 'día' : 'day'} {dayOfUse(u, p.date)}</span>)}
        </div>
        {confirm === p.id ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-foreground">{es ? '¿Eliminar de Azela?' : 'Delete from Azela?'}</span>
            <button type="button" disabled={busy} onClick={() => void remove(p.id)} className={primaryBtn}>{es ? 'Eliminar' : 'Delete'}</button>
            <button type="button" onClick={() => setConfirm(null)} className={softBtn}>{es ? 'Cancelar' : 'Cancel'}</button>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirm(p.id)} className="self-start min-h-11 text-sm font-semibold text-destructive hover:underline underline-offset-4 cursor-pointer">{es ? 'Eliminar foto' : 'Delete photo'}</button>
        )}
      </div>
    );
  };

  const [before, after] = photos;
  const ready = Boolean(before && after && urls[before.id] && urls[after.id]);
  return (
    <Dialog onClose={onClose} size={after ? 'lg' : 'md'} title={after ? (es ? 'Antes y después' : 'Before and after') : (es ? 'Foto privada' : 'Private photo')}>
      {after ? (
        <>
          <div className="self-center max-sm:w-full">
            <Segmented<Mode> label={es ? 'Cómo comparar' : 'How to compare'} value={mode} onChange={setMode}
              options={[{ id: 'slide', label: es ? 'Deslizar' : 'Slide' }, { id: 'side', label: es ? 'Lado a lado' : 'Side by side' }]} />
          </div>
          {mode === 'side' ? (
            <div className="grid grid-cols-2 gap-2.5">
              {photos.map((p) => <div key={p.id} className="aspect-[4/5] overflow-hidden rounded-2xl bg-secondary">{image(p, 'object-cover')}</div>)}
            </div>
          ) : (
            <div className="mx-auto w-full max-w-[calc(54dvh*0.8)]">
              <div className="relative aspect-[4/5] overflow-hidden rounded-3xl bg-secondary">
                {image(ready || !urls[after.id] ? after : before, 'object-cover')}
                {ready && <div className="absolute inset-0 bg-secondary" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>{image(before, 'object-cover')}</div>}
                {ready && <span aria-hidden className="absolute inset-y-0 -ml-0.5 w-1 bg-white" style={{ left: `${split}%` }}>
                  <span className="absolute left-1/2 top-1/2 grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-[#2A1A22]"><Icon name="swap_horiz" size={18} weight="bold" /></span>
                </span>}
                <span className={`${tag} absolute left-2.5 top-2.5 bg-card text-foreground`}>{shortDate(before.date, lang)}</span>
                <span className={`${tag} absolute right-2.5 top-2.5 bg-card text-foreground`}>{shortDate(after.date, lang)}</span>
                {/* Covers the photo: dragging anywhere on it moves the line. */}
                <input type="range" min={0} max={100} value={split} onChange={(e) => setSplit(Number(e.target.value))}
                  aria-label={es ? 'Desliza para comparar' : 'Slide to compare'} aria-valuetext={es ? `${split} % del antes` : `${split}% of before`}
                  className="absolute inset-0 !h-full !w-full cursor-ew-resize opacity-0" />
              </div>
            </div>
          )}
          <div className="grid gap-5 sm:grid-cols-2">{about(before)}{about(after)}</div>
        </>
      ) : before && (
        <>
          <div className="mx-auto h-[52dvh] w-full max-w-[380px] overflow-hidden rounded-3xl bg-secondary">{image(before, 'object-contain')}</div>
          {about(before)}
        </>
      )}
      {failed && <p role="alert" className="text-sm text-destructive">{es ? 'No se pudo completar la acción. Comprueba tu sesión y conexión.' : 'Could not complete the action. Check your session and connection.'}</p>}
      <p className="text-xs text-muted-foreground">{es ? 'Las fotos se ocultan al cerrar o al salir de esta ventana. Las capturas de pantalla quedan fuera de la protección de Azela.' : 'Photos hide when you close or leave this window. Screenshots are outside Azela’s protection.'}</p>
    </Dialog>
  );
}
