'use client';

import React from 'react';
import { Icon } from '@/components/ui/Icon';
import { dashed, toneVars, type Lang } from '@/features/skincare/ui';
import { TRACKING_TEMPLATES, formatDuration, type TrackingTemplateId } from '@/lib/tracking/types';
import { AREAS, TemplateIcon } from './look';

const SPAN: Record<number, string> = { 1: 'sm:col-span-2 xl:col-span-2', 2: 'sm:col-span-4 xl:col-span-4', 3: 'sm:col-span-6 lg:col-span-3 xl:col-span-6' };
const COLS: Record<number, string> = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3' };

/** Templates to start from, one tinted panel per area. */
export function TemplateLibrary({ lang, onPick }: { lang: Lang; onPick: (id: TrackingTemplateId) => void }) {
  const es = lang === 'es';
  return (
    <div className="flex flex-col gap-3.5">
      <div className="grid gap-3.5 sm:grid-cols-6 xl:grid-cols-12">
        {AREAS.map((area) => (
          <section key={area.id} aria-labelledby={`area-${area.id}`} style={toneVars(area.tone)}
            className={`min-w-0 rounded-card bg-[var(--c1)] px-3 pb-3 pt-5 sm:px-4 ${area.id === 'skin' ? 'sm:col-span-6 xl:col-span-6' : SPAN[area.templates.length]}`}>
            <h3 id={`area-${area.id}`} className="mb-2 px-2 text-base font-semibold text-[var(--ct)]">{area[lang]}</h3>
            <div className={`grid gap-1 ${COLS[area.templates.length]}`}>
              {area.templates.map((id) => {
                const tpl = TRACKING_TEMPLATES.find((t) => t.id === id);
                if (!tpl) return null;
                return (
                  <button key={id} type="button" onClick={() => onPick(id)}
                    className="flex min-w-0 flex-col items-center gap-2.5 rounded-3xl px-1 py-3 text-center cursor-pointer transition-colors hover:bg-card/60">
                    <TemplateIcon name={tpl.icon} className="size-16" size={30} />
                    <span className="flex max-w-full flex-col gap-1">
                      <span className="text-[15px] font-semibold leading-tight text-foreground text-pretty">{tpl.title[lang]}</span>
                      <span className="text-[13px] font-medium text-[var(--ct)]">{formatDuration(tpl.defaultDurationValue, tpl.defaultDurationUnit, lang)}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      <button type="button" onClick={() => onPick('custom')} className={`${dashed} flex w-full items-center gap-4 rounded-card px-5 py-4 text-left`}>
        <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-full bg-rosa-soft text-vino"><Icon name="add" size={22} /></span>
        <span className="flex flex-col gap-0.5">
          <span className="text-base font-semibold text-foreground">{es ? 'Crear desde cero' : 'Start from scratch'}</span>
          <span className="text-sm text-muted-foreground">{es ? 'Ponle nombre y elige tú los síntomas, los datos y la duración.' : 'Name it and choose the symptoms, data and duration yourself.'}</span>
        </span>
      </button>
    </div>
  );
}
