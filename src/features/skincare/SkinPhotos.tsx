'use client';

import React, { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import type { PhotoArea } from '@/lib/photos/progress';
import type { PrivatePhoto, useProgressPhotos } from '@/hooks/useProgressPhotos';
import { daysBetween, SKIN_PHOTO_AREAS, type SkinProduct } from '@/lib/skincare/skincare';
import { comparablePhotos, photoPair, togglePick } from '@/lib/skincare/changes';
import { areaLabel, photoCaption, placeLabel } from './photoText';
import { card, dashed, filterChip, primaryBtn, shortDate, softBtn, tag, title, type Lang } from './ui';

const Face = () => (
  <svg viewBox="0 0 96 110" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" className="w-[min(96px,60%)]">
    <path d="M18 46C18 22 31 12 48 12S78 22 78 46C78 74 62 94 48 94S18 74 18 46Z" /><path d="M33 46h7M56 46h7M39 70c6 5 12 5 18 0M48 50v9" />
  </svg>
);
const frame = 'relative flex aspect-[4/5] max-h-[360px] w-full flex-col items-center justify-center gap-2.5 rounded-3xl p-3 text-center text-sm font-semibold';

/** Before and after. Photos stay covered here; they only show inside the viewer. */
export default function SkinPhotos({ lang, products, store, onUpload, onView }: {
  lang: Lang; products: SkinProduct[]; store: ReturnType<typeof useProgressPhotos>; onUpload: () => void; onView: (photos: PrivatePhoto[]) => void;
}) {
  const es = lang === 'es';
  const { photos, loading, error, load } = store;
  const [filter, setFilter] = useState<PhotoArea | 'all'>('all');
  const [picked, setPicked] = useState<string[]>([]);

  const areas = SKIN_PHOTO_AREAS.filter((a) => photos.some((p) => p.area === a));
  const active = filter !== 'all' && areas.some((a) => a === filter) ? filter : 'all';
  const shown = active === 'all' ? photos : photos.filter((p) => p.area === active);
  const pair = photoPair(shown, picked);
  const [before, after] = pair;
  const same = Boolean(before && after && comparablePhotos(before, after));
  const days = before && after ? daysBetween(before.date, after.date) : 0;

  const text = after
    ? same
      ? (es ? `${days} ${days === 1 ? 'día' : 'días'} entre las dos. Misma zona y ángulo.` : `${days} ${days === 1 ? 'day' : 'days'} between them. Same area and angle.`)
      : (es ? 'La zona o el ángulo no coinciden. Elige otra foto para comparar.' : 'The area or angle do not match. Pick another photo to compare.')
    : before
      ? (shown.length > 1
        ? (es ? 'Elige abajo otra foto de la misma zona y ángulo para comparar.' : 'Pick another photo below with the same area and angle to compare.')
        : (es ? 'Con otra foto de la misma zona y ángulo podrás comparar.' : 'With another photo of the same area and angle you can compare.'))
      : (es ? 'Sube una antes de empezar un producto y otra unas semanas después.' : 'Upload one before starting a product and another a few weeks later.');

  const slot = (p: PrivatePhoto, name: string) => {
    const caption = photoCaption(p, products, lang);
    return (
      <button type="button" onClick={() => onView([p])} className="flex min-w-0 flex-col gap-2.5 rounded-3xl text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
        <span className={`${frame} bg-durazno-soft text-durazno-ink`}>
          <span className={`${tag} absolute left-2.5 top-2.5 bg-card text-foreground`}>{name}</span>
          <Face />
          <span className="inline-flex items-center gap-1.5"><Icon name="visibility" size={18} />{es ? 'Ver foto' : 'View photo'}</span>
          {p.upload_status === 'pending' && <span className={`${tag} absolute bottom-2.5 left-2.5 bg-card text-muted-foreground`}>{es ? 'Carga por confirmar' : 'Upload unconfirmed'}</span>}
        </span>
        <span className="text-xs text-muted-foreground">
          <span className="block text-[15px] font-semibold text-foreground">{shortDate(p.date, lang)}</span>
          <span className="block">{placeLabel(p, lang)}</span>
          {caption && <span className="line-clamp-3 [overflow-wrap:anywhere]">{caption}</span>}
        </span>
      </button>
    );
  };
  const empty = (icon: string, name: string, sub?: string) => (
    <button type="button" onClick={onUpload} className="flex min-w-0 flex-col gap-2.5 text-left cursor-pointer">
      <span className={`${frame} ${dashed}`}><Icon name={icon} size={26} />{name}</span>
      {sub && <span className="text-xs text-muted-foreground"><span className="block text-[15px] font-semibold text-foreground">{es ? 'En unas semanas' : 'In a few weeks'}</span>{sub}</span>}
    </button>
  );

  return (
    <section id="skin-photos" className={`${card} scroll-mt-6 flex flex-col gap-5`} aria-labelledby="skin-photos-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-[1_1_220px]">
          <div className="flex items-center gap-1.5">
            <h2 id="skin-photos-title" className={title}>{es ? 'Tu piel, antes y después' : 'Your skin, before and after'}</h2>
            <InfoTooltip label={es ? 'Sobre tus fotos' : 'About your photos'}>
              <p>{es ? 'Tus fotos son privadas: no se comparten con tu pareja ni se incluyen en el PDF o la IA. Se muestran solo cuando las abres y se ocultan al salir de la ventana.' : 'Your photos are private: they are not shared with your partner or included in PDFs or AI. They only show when you open them and hide when you leave the window.'}</p>
              <p>{es ? 'Cada foto muestra los productos que usabas ese día y cuántos días llevabas con ellos. No evalúan tu piel ni su tono.' : 'Each photo shows the products you were using that day and for how many days. They do not assess your skin or its tone.'}</p>
            </InfoTooltip>
          </div>
          {!loading && <p className="text-sm text-muted-foreground">{text}</p>}
        </div>
        <button type="button" onClick={onUpload} className={after ? softBtn : primaryBtn}><Icon name="add_a_photo" size={18} />{es ? 'Subir foto' : 'Upload photo'}</button>
      </div>

      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-destructive">{es ? 'No pudimos cargar tus fotos.' : 'Could not load your photos.'}</p>
          <button type="button" onClick={() => void load()} className={softBtn}>{es ? 'Reintentar' : 'Retry'}</button>
        </div>
      )}

      {areas.length > 1 && (
        <div role="group" aria-label={es ? 'Filtrar fotos por zona' : 'Filter photos by area'} className="flex gap-1.5 overflow-x-auto scrollbar-hide -mx-5 px-5 sm:-mx-6 sm:px-6">
          {(['all', ...areas] as const).map((a) => (
            <button key={a} type="button" aria-pressed={active === a} onClick={() => { setFilter(a); setPicked([]); }} className={filterChip(active === a)}>
              {a === 'all' ? (es ? 'Todas' : 'All') : areaLabel(a, lang)}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 gap-3">{[0, 1].map((i) => <div key={i} className="aspect-[4/5] max-h-[360px] rounded-3xl bg-secondary animate-pulse" />)}</div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            {before ? slot(before, after ? (es ? 'Antes' : 'Before') : shown.length > 1 ? (es ? 'Elegida' : 'Picked') : (es ? 'Tu primera foto' : 'Your first photo')) : empty('add_a_photo', es ? 'Tu primera foto' : 'Your first photo')}
            {after
              ? slot(after, es ? 'Después' : 'After')
              : before ? empty('add', es ? 'Tu próxima foto' : 'Your next photo', placeLabel(before, lang)) : empty('add', es ? 'Unas semanas después' : 'A few weeks later')}
          </div>
          {after && (
            <button type="button" disabled={!same} onClick={() => onView(pair)} className={`${primaryBtn} self-start max-sm:w-full`}><Icon name="compare" size={18} />{es ? 'Comparar' : 'Compare'}</button>
          )}
          {shown.length > 1 && (
            <div role="group" aria-label={es ? 'Elige dos fotos para comparar' : 'Pick two photos to compare'} className="flex gap-2 overflow-x-auto scrollbar-hide -mx-5 px-5 py-1 sm:-mx-6 sm:px-6">
              {shown.map((p) => {
                const on = pair.includes(p);
                return (
                  <button key={p.id} type="button" aria-pressed={on} onClick={() => setPicked(togglePick(pair.map((x) => x.id), p.id))}
                    className={`flex min-h-14 shrink-0 items-center gap-2.5 rounded-2xl py-2 pl-2 pr-4 text-left cursor-pointer transition-colors ${on ? 'bg-rosa-soft ring-2 ring-inset ring-rosa' : 'bg-secondary hover:bg-segmented'}`}>
                    <span className="grid size-10 place-items-center rounded-full bg-durazno-soft text-durazno-ink"><Icon name="face" size={22} /></span>
                    <span className="text-xs text-muted-foreground"><span className="block text-sm font-semibold text-foreground">{shortDate(p.date, lang)}</span>{placeLabel(p, lang)}</span>
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}
