'use client';

import React, { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { productStatus, SKIN_ZONES, ZONE_KEYS, zoneCounts, type SkinProduct, type SkinZone } from '@/lib/skincare/skincare';
import type { useSkincare } from './useSkincare';
import { BodyMap, Bottle, card, categoryVars, chip, title, type Lang } from './ui';

/** Which products go on each area, and which areas come first in the daily check. */
export default function CareZones({ lang, today, skin }: { lang: Lang; today: string; skin: ReturnType<typeof useSkincare> }) {
  const es = lang === 'es';
  const { products, zones: cared } = skin;
  const [zone, setZone] = useState<SkinZone>('face');
  const counts = zoneCounts(products, today);
  const n = counts[zone];
  const usable = products.filter((p) => productStatus(p, today) !== 'ended');
  const toggle = (p: SkinProduct) => void skin.patchProduct(p.id, { zones: p.zones.includes(zone) ? p.zones.filter((z) => z !== zone) : [...p.zones, zone] });

  return (
    <section className={`${card} flex flex-col gap-4`} aria-labelledby="skin-zones-title">
      <div>
        <div className="flex items-center gap-1.5">
          <h2 id="skin-zones-title" className={title}>{es ? 'Zonas que cuidas' : 'Areas you care for'}</h2>
          <InfoTooltip label={es ? 'Sobre las zonas' : 'About areas'}>
            <p>{es ? 'El número indica cuántos de tus productos usas en cada zona. Las zonas que marques para mostrar primero aparecen al inicio cuando anotas cómo está tu piel.' : 'The number shows how many of your products you use on each area. Areas you choose to show first come at the start when you note how your skin is.'}</p>
          </InfoTooltip>
        </div>
        <p className="text-sm text-muted-foreground">{es ? 'Toca una zona para elegir qué usas ahí.' : 'Tap an area to pick what you use there.'}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)] md:items-center xl:grid-cols-1">
        <BodyMap lang={lang} isOn={(z) => z === zone} isMarked={(z) => counts[z] > 0 || cared.includes(z)} onPick={setZone} />
        <div className="flex min-w-0 flex-col gap-4">
          <div role="group" aria-label={es ? 'Zona' : 'Area'} className="flex flex-wrap gap-1.5">
            {ZONE_KEYS.map((z) => (
              <button key={z} type="button" aria-pressed={z === zone} onClick={() => setZone(z)} className={chip(z === zone)}
                aria-label={counts[z] ? `${SKIN_ZONES[z][lang]}, ${counts[z]} ${es ? (counts[z] === 1 ? 'producto' : 'productos') : (counts[z] === 1 ? 'product' : 'products')}` : undefined}>
                {SKIN_ZONES[z][lang]}
                {counts[z] > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-verde-soft-alt px-1 text-xs font-semibold text-verde-ink tabular-nums">{counts[z]}</span>}
              </button>
            ))}
          </div>
          <div>
            <h3 className="text-base font-semibold text-foreground">{SKIN_ZONES[zone][lang]}</h3>
            <p className="text-sm text-muted-foreground">
              {n > 0
                ? (es ? `${n} ${n === 1 ? 'producto' : 'productos'}. Toca para añadir o quitar.` : `${n} ${n === 1 ? 'product' : 'products'}. Tap to add or remove.`)
                : usable.length > 0
                  ? (es ? 'Aún sin productos. Toca los que uses aquí.' : 'No products yet. Tap the ones you use here.')
                  : (es ? 'Añade un producto para asignarlo.' : 'Add a product to assign it.')}
            </p>
          </div>
          {usable.length > 0 && (
            <div role="group" aria-label={es ? 'Productos en esta zona' : 'Products on this area'} className="grid grid-cols-[repeat(auto-fill,minmax(78px,1fr))] gap-1.5">
              {usable.map((p) => {
                const on = p.zones.includes(zone);
                return (
                  <button key={p.id} type="button" aria-pressed={on} onClick={() => toggle(p)} style={categoryVars(p.category)}
                    className={`relative flex flex-col items-center gap-1.5 rounded-2xl bg-[var(--c1)] px-1 pb-2 pt-2.5 text-xs leading-tight text-foreground cursor-pointer ${on ? 'font-semibold ring-2 ring-inset ring-[var(--c)]' : ''}`}>
                    {on && <span className="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-[var(--c)] text-white dark:text-[#2A1A22]"><Icon name="check" size={12} weight="bold" /></span>}
                    <Bottle product={p} className={`h-[62px] ${on ? '' : 'opacity-35'}`} />
                    <span className="line-clamp-2 max-w-full [overflow-wrap:anywhere]">{p.title}</span>
                  </button>
                );
              })}
            </div>
          )}
          <button type="button" role="switch" aria-checked={cared.includes(zone)} onClick={() => void skin.toggleZone(zone)}
            className="flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl text-left text-sm font-medium text-foreground cursor-pointer">
            {es ? 'Mostrar esta zona primero cada día' : 'Show this area first every day'}
            <span aria-hidden className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${cared.includes(zone) ? 'bg-primary' : 'bg-border-separator'}`}>
              <span className={`absolute left-[3px] top-[3px] size-[22px] rounded-full bg-card transition-transform motion-reduce:transition-none ${cared.includes(zone) ? 'translate-x-5' : ''}`} />
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}
