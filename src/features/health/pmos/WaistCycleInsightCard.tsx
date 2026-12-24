'use client';

import React, { useId } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import type { Insight } from '@/lib/pmos/insights';

/** Accessible standalone card surfacing the waist-vs-cycle-length observation. */
export const WaistCycleInsightCard: React.FC<{
  insight: Insight;
  lang: 'es' | 'en';
  href: string;
  linkLabel: string;
  /** Readings behind the observation, oldest first, to draw both trends. */
  waist?: number[];
  cycles?: number[];
}> = ({ insight, lang, href, linkLabel, waist = [], cycles = [] }) => {
  const es = lang === 'es';
  const titleId = useId();
  const positive = insight.tone === 'positive';

  return (
    <section
      aria-labelledby={titleId}
      className="bg-card rounded-[28px] p-5 sm:p-6 flex items-start gap-4"
    >
      <span
        aria-hidden="true"
        className={`size-11 shrink-0 rounded-full flex items-center justify-center ${
          positive ? 'bg-verde-soft text-verde-ink' : 'bg-durazno-soft text-durazno-ink'
        }`}
      >
        <Icon name={insight.icon} size={20} />
      </span>
      <div className="flex-1 min-w-0 flex flex-col gap-1.5">
        <h2 id={titleId} className="text-base sm:text-lg font-semibold text-foreground tracking-tight">
          {es ? 'Cintura y duración de ciclos' : 'Waist and cycle length'}
        </h2>
        {waist.length > 1 && cycles.length > 1 && (
          <div className="my-2 grid grid-cols-2 gap-5">
            <Trend es={es} values={waist} color="var(--rosa)" name={es ? 'Cintura' : 'Waist'} unit="cm" />
            <Trend es={es} values={cycles} color="var(--lila)" name={es ? 'Tus últimos ciclos' : 'Your latest cycles'} unit={es ? 'días' : 'days'} />
          </div>
        )}
        <p className="text-sm sm:text-base text-foreground/90 leading-relaxed text-pretty">{insight[lang]}</p>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <p className="text-xs text-muted-foreground">
            {es ? 'Observación de tus registros; no implica causalidad.' : 'Observation from your log; does not imply causality.'}
          </p>
          <Link
            href={href}
            className="inline-flex items-center gap-1 min-h-10 text-sm font-semibold text-primary hover:underline underline-offset-4"
          >
            {linkLabel}
            <Icon name="arrow_forward" size={14} />
          </Link>
        </div>
      </div>
    </section>
  );
};

const Trend: React.FC<{ values: number[]; color: string; name: string; unit: string; es: boolean }> = ({ values, color, name, unit, es }) => {
  const low = Math.min(...values);
  const span = Math.max(...values) - low || 1;
  const points = values.map((v, i) => [8 + (i * 184) / (values.length - 1), 62 - ((v - low) / span) * 52]);
  return (
    <figure className="min-w-0">
      <svg viewBox="0 0 200 72" aria-hidden="true" className="block w-full overflow-visible">
        <path d={`M${points.map((p) => p.join(' ')).join('L')}`} fill="none" stroke={color} strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p) => <circle key={p[0]} cx={p[0]} cy={p[1]} r="7" fill={color} stroke="var(--card)" strokeWidth="3" />)}
      </svg>
      <figcaption className="mt-1 text-[13px] leading-tight text-muted-foreground tabular-nums">
        <b className="block font-semibold text-foreground">{name}</b>
        {es ? 'De' : 'From'} {Math.round(values[0])} {es ? 'a' : 'to'} {Math.round(values[values.length - 1])} {unit}
      </figcaption>
    </figure>
  );
};
