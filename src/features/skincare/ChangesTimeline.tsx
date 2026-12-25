'use client';

import React, { useLayoutEffect, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import type { PrivatePhoto } from '@/hooks/useProgressPhotos';
import { productLabel, productsOnDate, type SkinProduct } from '@/lib/skincare/skincare';
import { timelineMoments, timelinePositions } from '@/lib/skincare/changes';
import { areaLabel } from './photoText';
import { statusText } from './productText';
import { Bottle, card, CATEGORY_TONE, categoryVars, shortDate, softBtn, title, toneVars, type Lang } from './ui';

const GAP = 76;

/** Product starts and photos on the same line, so a change on the skin can be read next to what was new. */
export default function ChangesTimeline({ lang, today, products, photos, onViewPhoto }: {
  lang: Lang; today: string; products: SkinProduct[]; photos: PrivatePhoto[]; onViewPhoto: (p: PrivatePhoto) => void;
}) {
  const es = lang === 'es';
  const track = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const moments = timelineMoments(products, photos);

  // The line is measured, not guessed: the tab may open hidden and phones scroll it sideways.
  useLayoutEffect(() => {
    const el = track.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      setWidth(el.clientWidth);
      if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [moments.length]);

  if (moments.length === 0) return null;

  const x = timelinePositions(moments.map((m) => m.date), today, width, GAP);
  const selected = moments.find((m) => m.date === picked) ?? [...moments].reverse().find((m) => m.products.length > 0) ?? moments[moments.length - 1];
  const using = productsOnDate(products, selected.date).length;

  return (
    <section className={`${card} flex flex-col gap-4`} aria-labelledby="skin-timeline-title">
      <div>
        <h2 id="skin-timeline-title" className={title}>{es ? 'Qué empezaste y cuándo' : 'What you started and when'}</h2>
        <p className="text-sm text-muted-foreground">{es ? 'Tus productos y tus fotos en la misma línea. Toca un momento para ver el detalle.' : 'Your products and photos on the same line. Tap a moment to see the detail.'}</p>
      </div>

      <div ref={scroller} className="overflow-x-auto scrollbar-hide -mx-5 px-5 sm:-mx-6 sm:px-6">
        <div ref={track} className="relative h-[118px]" style={{ minWidth: moments.length * GAP }}>
          <span aria-hidden className="absolute inset-x-0 top-[46px] h-2 rounded-full bg-border-separator" />
          <ol className={width ? '' : 'invisible'}>
            {moments.map((m, i) => {
              const first = m.products[0];
              const on = m === selected;
              const count = [
                m.products.length > 0 && `${m.products.length} ${es ? (m.products.length === 1 ? 'producto' : 'productos') : (m.products.length === 1 ? 'product' : 'products')}`,
                m.photos.length > 0 && `${m.photos.length} ${es ? (m.photos.length === 1 ? 'foto' : 'fotos') : (m.photos.length === 1 ? 'photo' : 'photos')}`,
              ].filter(Boolean).join(', ');
              const total = m.products.length + m.photos.length;
              return (
                <li key={m.date} className="absolute top-5 flex -translate-x-1/2 flex-col items-center gap-2.5" style={{ left: x[i], ...toneVars(first ? CATEGORY_TONE[first.category] : 'durazno') }}>
                  <button type="button" aria-pressed={on} aria-label={`${shortDate(m.date, lang)}: ${count}`} onClick={() => setPicked(m.date)}
                    className={`relative grid size-[60px] place-items-center rounded-full bg-card cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary ring-[3px] ring-offset-[3px] ring-offset-card ${on ? 'ring-[var(--c)]' : 'ring-card'}`}>
                    <span className="grid size-full place-items-center rounded-full bg-[var(--c1)] text-[var(--ct)]">
                      {first ? <Bottle product={first} className="h-[42px]" /> : <Icon name="photo_camera" size={24} />}
                    </span>
                    {total > 1 && <span aria-hidden className="absolute -right-1 -top-1 grid h-[22px] min-w-[22px] place-items-center rounded-full bg-foreground px-1 text-xs font-semibold text-background">{total}</span>}
                  </button>
                  <span className={`text-xs whitespace-nowrap ${on ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}>{m.date === today ? (es ? 'hoy' : 'today') : shortDate(m.date, lang)}</span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>

      {selected.products.length > 0 && (
        <ul className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-2">
          {selected.products.map((p) => (
            <li key={p.id} style={categoryVars(p.category)} className="flex items-end gap-3 rounded-2xl bg-[var(--c1)] px-3 pt-3">
              <Bottle product={p} className="h-[70px] shrink-0" />
              <div className="min-w-0 self-center pb-3 text-xs text-muted-foreground">
                <p className="text-[15px] font-semibold leading-tight text-foreground [overflow-wrap:anywhere]">{productLabel(p)}</p>
                <p className="mt-1 text-xs">{statusText(p, today, lang)}{p.entry_date! <= today ? `, ${es ? 'desde el' : 'since'} ${shortDate(p.entry_date!, lang)}` : ''}</p>
                {p.opened_at && p.opened_at !== p.entry_date && <p className="text-xs">{es ? 'Abierto el' : 'Opened'} {shortDate(p.opened_at, lang)}</p>}
                {p.paused_at && <p className="text-xs">{es ? 'Pausado el' : 'Paused'} {shortDate(p.paused_at, lang)}</p>}
                {p.end_date && <p className="text-xs">{es ? 'Hasta el' : 'Until'} {shortDate(p.end_date, lang)}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {selected.photos.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="text-sm text-muted-foreground">
            {es ? 'Foto de' : 'Photo of'} {selected.photos.map((f) => areaLabel(f.area, lang).toLowerCase()).join(es ? ' y ' : ' and ')}. {es
              ? `Usabas ${using} ${using === 1 ? 'producto' : 'productos'}.`
              : `You were using ${using} ${using === 1 ? 'product' : 'products'}.`}
          </p>
          <div className="flex flex-wrap gap-2">
            {selected.photos.map((f) => (
              <button key={f.id} type="button" onClick={() => onViewPhoto(f)} className={softBtn}>
                <Icon name="visibility" size={18} />{selected.photos.length > 1 ? `${es ? 'Ver' : 'View'} ${areaLabel(f.area, lang).toLowerCase()}` : (es ? 'Ver foto' : 'View photo')}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
