'use client';
import React from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { CardFlowers } from '@/components/ui/CardFlowers';
import type { CycleOverview } from '@/hooks/useCycleOverview';

const COPY = {
    es: {
        title: 'Tu ciclo en números',
        cycle: 'Ciclo típico',
        period: 'Regla',
        tracked: 'Ciclos medidos',
        variation: 'Variación',
        days: 'días',
        recent: 'Últimos ciclos',
        avg: (n: number) => `promedio ${n}`,
        current: (n: number) => `Ciclo en curso: día ${n}`,
        range: (a: number, b: number) => `Tus ciclos duran entre ${a} y ${b} días.`,
        outside: ' Algunos quedan fuera del rango habitual (21 a 35 días).',
        inside: ' Están dentro del rango habitual (21 a 35 días).',
        needMore: 'Registra dos o más reglas para comparar la duración de tus ciclos.',
        history: 'Ver historial',
        dayLabel: (n: number) => `${n} días`,
    },
    en: {
        title: 'Your cycle in numbers',
        cycle: 'Typical cycle',
        period: 'Period',
        tracked: 'Cycles measured',
        variation: 'Variation',
        days: 'days',
        recent: 'Recent cycles',
        avg: (n: number) => `average ${n}`,
        current: (n: number) => `Current cycle: day ${n}`,
        range: (a: number, b: number) => `Your cycles last between ${a} and ${b} days.`,
        outside: ' Some fall outside the usual range (21 to 35 days).',
        inside: ' They sit inside the usual range (21 to 35 days).',
        needMore: 'Log two or more periods to compare your cycle lengths.',
        history: 'See history',
        dayLabel: (n: number) => `${n} days`,
    },
};

/** Typical cycle and period length, how many cycles back them, and a small bar for each recent cycle. */
export const CycleStatsCard: React.FC<{ overview: CycleOverview; lang: 'es' | 'en'; embedded?: boolean }> = ({ overview, lang, embedded = false }) => {
    const { estimate } = overview;
    if (!estimate) return null;
    const c = COPY[lang];
    const lengths = estimate.lengths.slice(-6);
    const day = overview.info?.cycleDay;
    const max = Math.max(...lengths, estimate.cycleLength, day ?? 0);
    const pct = (n: number) => Math.max(8, (n / max) * 100);

    const stats = [
        { label: c.cycle, value: `${estimate.cycleLength}`, unit: c.days },
        { label: c.period, value: `${Math.round(estimate.periodLength)}`, unit: c.days },
        { label: c.tracked, value: `${estimate.lengths.length}`, unit: '' },
        { label: c.variation, value: estimate.lengths.length > 1 ? `±${Math.round(estimate.variability)}` : '–', unit: estimate.lengths.length > 1 ? c.days : '' },
    ];

    return (
        <section aria-labelledby="cycle-stats-title" className={embedded ? 'flex flex-col gap-4 h-full' : 'relative isolate overflow-hidden bg-card rounded-3xl border border-border shadow-sm p-5 flex flex-col gap-4'}>
            {!embedded && <CardFlowers variant="stats" />}
            <div className="flex items-center justify-between gap-2">
                <h3 id="cycle-stats-title" className="flex items-center gap-2 text-foreground text-base font-semibold">
                    <Icon name="insights" size={20} className="text-blossom" />{c.title}
                </h3>
                <Link href="/period-history" className="-mr-2 px-2 min-h-10 inline-flex items-center gap-1 text-sm font-semibold text-blossom hover:text-blossom/80">
                    {c.history}<Icon name="arrow_forward" size={14} />
                </Link>
            </div>

            <dl className={embedded ? 'grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2' : 'grid grid-cols-2 gap-2'}>
                {stats.map((s) => (
                    <div key={s.label} className={`rounded-xl bg-secondary/40 ${embedded ? 'px-3 py-2' : 'p-3'}`}>
                        <dt className="text-sm font-medium text-muted-foreground">{s.label}</dt>
                        <dd className={`text-foreground font-semibold tabular-nums leading-tight ${embedded ? 'text-xl' : 'text-2xl'}`}>
                            {s.value}{s.unit && <span className="text-sm font-medium text-muted-foreground ml-1">{s.unit}</span>}
                        </dd>
                    </div>
                ))}
            </dl>

            {lengths.length > 1 ? (
                <div className="flex flex-col flex-1 min-h-0">
                    <div className="flex items-baseline justify-between gap-2 mb-2">
                        <p className="text-sm font-semibold text-muted-foreground">{c.recent}</p>
                        <p className="text-xs text-muted-foreground">{c.avg(estimate.cycleLength)}</p>
                    </div>
                    <div className="relative h-40 mt-5 lg:h-auto lg:flex-1 lg:min-h-36 lg:max-h-60">
                        <div className="absolute inset-x-0 border-t border-dashed border-foreground/40 pointer-events-none" style={{ bottom: `${pct(estimate.cycleLength)}%` }} aria-hidden="true" />
                        <ul className="relative h-full flex items-end gap-1.5" aria-label={c.recent}>
                            {lengths.map((len, i) => {
                                const out = len < 21 || len > 35;
                                return (
                                    <li key={i} className="flex-1 min-w-0 h-full flex items-end justify-center" aria-label={c.dayLabel(len)}>
                                        <span aria-hidden="true" className={`relative w-full max-w-10 rounded-t-lg ${out ? 'bg-sun' : 'bg-petal'}`} style={{ height: `${pct(len)}%` }}>
                                            <span className="absolute -top-4 inset-x-0 text-center text-xs tabular-nums text-muted-foreground">{len}</span>
                                        </span>
                                    </li>
                                );
                            })}
                            {day != null && (
                                <li className="flex-1 min-w-0 h-full flex items-end justify-center" aria-label={c.current(day)}>
                                    <span aria-hidden="true" className="relative w-full max-w-10 rounded-t-lg border-2 border-dashed border-blossom bg-blossom/20" style={{ height: `${pct(day)}%` }}>
                                        <span className="absolute -top-4 inset-x-0 text-center text-xs tabular-nums text-blossom font-semibold">{day}</span>
                                    </span>
                                </li>
                            )}
                        </ul>
                    </div>
                    <p className="text-sm text-foreground/80 text-pretty mt-3">
                        {c.range(Math.min(...lengths), Math.max(...lengths))}
                        {lengths.some((n) => n < 21 || n > 35) ? c.outside : c.inside}
                    </p>
                </div>
            ) : (
                <p className="text-sm text-muted-foreground">{c.needMore}</p>
            )}
        </section>
    );
};
