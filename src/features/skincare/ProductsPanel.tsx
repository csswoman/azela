'use client';

import React, { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { CATEGORY_KEYS, PRODUCT_CATEGORIES, productLabel, productStatus, SKIN_ZONES, type ProductCategory, type SkinProduct } from '@/lib/skincare/skincare';
import type { useSkincare } from './useSkincare';
import { productWarnings, statusText, timesLabel } from './productText';
import { Bottle, card, categoryVars, dashed, filterChip, primaryBtn, tag, title, type Lang, type Notify } from './ui';

const ORDER = { active: 0, upcoming: 1, paused: 2, ended: 3 };

export default function ProductsPanel({ lang, today, skin, notify, onOpen, onNew }: {
  lang: Lang; today: string; skin: ReturnType<typeof useSkincare>; notify: Notify; onOpen: (p: SkinProduct) => void; onNew: () => void;
}) {
  const es = lang === 'es';
  const [filter, setFilter] = useState<ProductCategory | 'all'>('all');
  const sorted = [...skin.products].sort((a, b) => ORDER[productStatus(a, today)] - ORDER[productStatus(b, today)]);
  const used = CATEGORY_KEYS.filter((c) => sorted.some((p) => p.category === c));
  const active = filter !== 'all' && used.includes(filter) ? filter : 'all';
  const list = active === 'all' ? sorted : sorted.filter((p) => p.category === active);
  const addCard = `flex min-h-[230px] flex-col items-center justify-center gap-2.5 rounded-3xl p-4 text-center text-sm font-semibold ${dashed}`;

  return (
    <section className={`${card} flex flex-col gap-5`} aria-labelledby="skin-products-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-[1_1_220px]">
          <div className="flex items-center gap-1.5">
            <h2 id="skin-products-title" className={title}>{es ? 'Tus productos' : 'Your products'}</h2>
            <InfoTooltip label={es ? 'Sobre tus productos' : 'About your products'}>
              <p>{es ? 'El contador de días te ayuda a dar tiempo a cada producto antes de juzgarlo. La fecha de inicio aparece en tus fotos y en la comparación antes y después.' : 'The day counter helps you give each product time before judging it. The start date shows up on your photos and in the before and after.'}</p>
              <p>{es ? 'El líquido del frasco muestra cuánto queda. Si no lo has indicado, se dibuja lleno.' : 'The liquid in the bottle shows how much is left. If you have not said, it is drawn full.'}</p>
              <p>{es ? 'Los medicamentos recetados se registran en Medicación.' : 'Prescribed medication belongs in Medication.'}</p>
            </InfoTooltip>
          </div>
          <p className="text-sm text-muted-foreground">
            {sorted.length > 0
              ? (es ? 'Toca un frasco para ver cuánto queda, pausarlo o volver a comprarlo.' : 'Tap a bottle to see how much is left, pause it or buy it again.')
              : (es ? 'Aquí verás desde cuándo usas cada uno.' : 'Here you will see how long you have used each one.')}
          </p>
        </div>
        <button type="button" onClick={onNew} className={primaryBtn}><Icon name="add" size={18} weight="bold" />{es ? 'Añadir producto' : 'Add product'}</button>
      </div>

      {used.length > 1 && (
        <div role="group" aria-label={es ? 'Filtrar por tipo' : 'Filter by type'} className="flex gap-1.5 overflow-x-auto scrollbar-hide -mx-5 px-5 sm:-mx-6 sm:px-6">
          {(['all', ...used] as const).map((c) => (
            <button key={c} type="button" aria-pressed={active === c} onClick={() => setFilter(c)} className={filterChip(active === c)}>
              {c === 'all' ? (es ? 'Todos' : 'All') : PRODUCT_CATEGORIES[c][lang]}
            </button>
          ))}
        </div>
      )}

      <ul className="grid grid-cols-2 sm:grid-cols-3 2xl:grid-cols-4 gap-3">
        {skin.loading ? [0, 1, 2].map((i) => <li key={i} className="h-[250px] rounded-3xl bg-secondary animate-pulse" />) : (
          <>
            {list.map((p) => {
              const status = productStatus(p, today);
              const idle = status === 'paused' || status === 'ended';
              const sub = [p.brand?.trim(), p.zones.map((z) => SKIN_ZONES[z][lang]).join(', ') || (es ? 'Sin zona' : 'No area')].filter(Boolean).join(', ');
              return (
                <li key={p.id}>
                  <button type="button" onClick={() => onOpen(p)} style={categoryVars(p.category)}
                    className="group flex size-full flex-col overflow-hidden rounded-3xl bg-secondary text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                    <span className="relative flex h-[172px] w-full items-end justify-center border-b-[10px] border-[color-mix(in_srgb,var(--c)_45%,var(--card))] bg-[var(--c1)]">
                      <span className={`${tag} absolute left-2.5 top-2.5 bg-card text-foreground tabular-nums`}>{statusText(p, today, lang)}</span>
                      <span className="absolute right-2.5 top-3 flex gap-1 text-[var(--ct)]">
                        <span className="sr-only">{timesLabel(p.routine_times, lang)}</span>
                        {p.routine_times.includes('morning') && <Icon name="wb_sunny" size={18} />}
                        {p.routine_times.includes('evening') && <Icon name="nightlight" size={18} />}
                      </span>
                      <Bottle product={p} className={`h-[126px] transition-transform duration-300 group-hover:-translate-y-1 motion-reduce:transition-none ${idle ? 'opacity-45 saturate-50' : ''}`} />
                    </span>
                    <span className="flex flex-1 flex-col items-start gap-1 px-3.5 pb-3.5 pt-3">
                      <span className="text-[15px] font-semibold leading-tight text-foreground [overflow-wrap:anywhere]">{productLabel(p)}</span>
                      <span className="text-xs text-muted-foreground">{sub}</span>
                      {p.rating != null && <span className="inline-flex items-center gap-1 text-xs font-semibold text-foreground"><Icon name="star" size={14} weight="fill" className="text-rosa" /><span className="sr-only">{es ? 'Valoración:' : 'Rating:'}</span>{p.rating}</span>}
                      {productWarnings(p, today, lang).map((w) => <span key={w.text} className={`${tag} ${w.urgent ? 'bg-rosa-soft text-vino' : 'bg-durazno-soft text-durazno-ink'}`}>{w.text}</span>)}
                    </span>
                  </button>
                </li>
              );
            })}
            {sorted.length === 0 && (
              <li>
                <button type="button" onClick={() => void skin.seedDefaultBasics(lang)} className={`${addCard} size-full`}>
                  <Icon name="sparkle" size={24} />{es ? 'Añadir rutina básica' : 'Add basic routine'}
                  <span className="font-normal">{es ? 'Limpiador, hidratante y protector solar' : 'Cleanser, moisturizer and sunscreen'}</span>
                </button>
              </li>
            )}
            <li><button type="button" onClick={onNew} className={`${addCard} size-full`}><Icon name="add" size={24} />{es ? 'Añadir producto' : 'Add product'}</button></li>
          </>
        )}
      </ul>

      {skin.notes.length > 0 && (
        <details className="rounded-3xl bg-secondary px-5 py-2">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-foreground">{es ? `Notas de rutina anteriores (${skin.notes.length})` : `Earlier routine notes (${skin.notes.length})`}</summary>
          <p className="text-sm text-muted-foreground">{es ? 'Las guardaste como texto. Puedes pasarlas a productos y luego borrarlas.' : 'You saved these as text. You can turn them into products and then delete them.'}</p>
          <ul className="py-2">
            {skin.notes.map((n) => (
              <li key={n.id} className="flex items-start gap-3 py-2">
                <div className="min-w-0 flex-1 text-sm">
                  <p className="text-sm font-semibold text-foreground">{n.title} <span className="font-normal text-muted-foreground">({timesLabel([n.kind], lang).toLowerCase()})</span></p>
                  {n.details && <p className="text-sm whitespace-pre-wrap break-words text-muted-foreground">{n.details}</p>}
                </div>
                <button type="button" aria-label={es ? `Borrar nota ${n.title}` : `Delete note ${n.title}`}
                  onClick={async () => { if (await skin.deleteProduct(n.id)) notify(es ? 'Nota borrada' : 'Note deleted'); }}
                  className="grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-card hover:text-foreground cursor-pointer"><Icon name="delete" size={18} /></button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
