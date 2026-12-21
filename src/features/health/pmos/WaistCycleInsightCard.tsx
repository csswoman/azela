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
}> = ({ insight, lang, href, linkLabel }) => {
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
