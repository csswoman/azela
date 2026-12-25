'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { useLanguage } from '@/i18n/LanguageContext';
import { useGuest } from '@/hooks/useGuest';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { useWorkoutLogs } from '@/hooks/useWorkoutLogs';
import { localDateString } from '@/hooks/useMedications';
import type { TodayCheckinState } from '@/hooks/useTodayCheckin';
import { addDays } from '@/lib/planner/week';
import { readDailyLogs } from '@/lib/sync/readRecords';
import { STRENGTH_DAYS_GOAL, WEEKLY_MINUTES_GOAL, summarizeWeek } from '@/lib/exercise/weeklyActivity';
import { Rings } from './TodayRings';
import { CHECKIN_ENERGY_ID } from './CheckinBand';
import { SHORT_SLEEP_HOURS, energyTier, weekEnergyHeadline, type EnergyTier } from '../homeSummary';
import { qualitativeEnergyLabel, qualitativeHabitStatus } from '../todaySummary';

const COPY = {
    es: {
        title: 'Tu energía en los últimos 7 días', levels: { high: 'Alta', mid: 'Media', low: 'Baja' }, today: 'hoy', sleep: 'Sueño', none: 'sin registro',
        log: 'Registrar mi energía de hoy', movement: 'Movimiento', strength: 'Fuerza', of: 'de', min: 'min', days: 'días',
        error: 'No pudimos cargar tu semana.', retry: 'Reintentar',
    },
    en: {
        title: 'Your energy over the last 7 days', levels: { high: 'High', mid: 'Medium', low: 'Low' }, today: 'today', sleep: 'Sleep', none: 'not logged',
        log: 'Log today’s energy', movement: 'Movement', strength: 'Strength', of: 'of', min: 'min', days: 'days',
        error: 'Could not load your week.', retry: 'Retry',
    },
};

type Series = (number | null)[];
const SAMPLE = { energy: [9, 6, 6, 3, 3, 6] as Series, sleep: [7.8, 7.5, 7.2, 5.9, 6.2, 7.4, 7.2] as Series, minutes: 90, strengthDays: 1 };
const EMPTY: Series = Array(7).fill(null);

/** Energy (1-10) and sleep hours for the last 7 days, oldest first; null where nothing was logged. */
function useWeek(checkin: TodayCheckinState) {
    const { userId } = checkin;
    const revision = useRecordsRevision();
    const [rows, setRows] = useState<{ energy: Series; sleep: Series }>({ energy: EMPTY, sleep: EMPTY });
    const [error, setError] = useState(false);
    const load = useCallback(async () => {
        if (!userId) return;
        const today = localDateString();
        try {
            const { data } = await readDailyLogs(userId, addDays(today, -6), today);
            const byDate = new Map(data.map((r) => [r.date.slice(0, 10), r]));
            const dates = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
            setRows({
                energy: dates.map((d) => byDate.get(d)?.energy_level ?? null),
                sleep: dates.map((d) => { const h = byDate.get(d)?.sleep_hours; return h == null ? null : Number(h); }),
            });
            setError(false);
        } catch {
            setError(true);
        }
    }, [userId]);
    useEffect(() => { void load(); }, [load, revision]);
    const { energyLevel, sleepHours } = checkin.log;
    // Today's check-in shows at once, before the week is read again.
    return {
        energy: [...rows.energy.slice(0, 6), energyLevel ?? rows.energy[6]],
        sleep: [...rows.sleep.slice(0, 6), sleepHours ?? rows.sleep[6]],
        error,
        retry: load,
    };
}

const W = 700;
const H = 96;
const LEVEL_Y: Record<EnergyTier, number> = { high: 14, mid: 48, low: 82 };
const xAt = (i: number) => (W / 7) * (i + 0.5);

/** Runs of consecutive logged days, so a day without a log leaves a gap instead of a made-up line. */
function toRuns(tiers: (EnergyTier | null)[]) {
    const runs: { x: number; y: number }[][] = [];
    let open = false;
    tiers.forEach((tier, i) => {
        if (!tier) { open = false; return; }
        if (!open) runs.push([]);
        open = true;
        runs[runs.length - 1].push({ x: xAt(i), y: LEVEL_Y[tier] });
    });
    return runs;
}

function smoothPath(points: { x: number; y: number }[]) {
    return points.map((p, i) => {
        if (i === 0) return `M ${p.x} ${p.y}`;
        const prev = points[i - 1];
        const mid = (prev.x + p.x) / 2;
        return `C ${mid} ${prev.y} ${mid} ${p.y} ${p.x} ${p.y}`;
    }).join(' ');
}

function dayLabels(lang: 'es' | 'en', today: string) {
    const fmt = new Intl.DateTimeFormat(lang, { weekday: 'short' });
    const now = new Date();
    return Array.from({ length: 7 }, (_, i) =>
        i === 6 ? today : fmt.format(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - i))).replace('.', ''));
}

const Goal: React.FC<{ icon: string; label: string; value: number; goal: number; main: string }> = ({ icon, label, value, goal, main }) => (
    <div className="flex items-center gap-3 min-w-0">
        <div className="size-11 shrink-0">
            <Rings rings={[{ value: value / goal, color: 'var(--verde)' }]} size={44} stroke={4}>
                <Icon name={icon} size={18} className="text-verde-ink" />
            </Rings>
        </div>
        <div className="min-w-0">
            <p className="text-base font-semibold text-foreground leading-tight tabular-nums">{main}</p>
            <p className="text-sm text-muted-foreground">{label}</p>
        </div>
    </div>
);

/** The week at a glance: energy line, sleep under each day, and the two weekly movement targets. */
export const EnergyWeekCard: React.FC<{ checkin: TodayCheckinState; guestEnergy: number | null }> = ({ checkin, guestEnergy }) => {
    const { language } = useLanguage();
    const lang = language === 'es' ? 'es' : 'en';
    const c = COPY[lang];
    const { isGuest } = useGuest();
    const { hideNumbers } = useDisplayPrefs();
    const week = useWeek(checkin);
    const { logs } = useWorkoutLogs();
    const activity = useMemo(() => summarizeWeek(logs), [logs]);

    const energy = isGuest ? [...SAMPLE.energy, guestEnergy] : week.energy;
    const sleep = isGuest ? SAMPLE.sleep : week.sleep;
    const minutes = isGuest ? SAMPLE.minutes : activity.minutes;
    const strengthDays = isGuest ? SAMPLE.strengthDays : activity.strengthDays;
    const tiers = energy.map(energyTier);
    const runs = toRuns(tiers);
    const labels = dayLabels(lang, c.today);
    const hours = new Intl.NumberFormat(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const headline = weekEnergyHeadline(energy, sleep, lang, hideNumbers);

    const goToCheckin = () => {
        const target = document.getElementById(CHECKIN_ENERGY_ID);
        target?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
        target?.querySelector('button')?.focus({ preventScroll: true });
    };

    const cols = 'grid grid-cols-[3.75rem_minmax(0,1fr)]';
    return (
        <section aria-labelledby="home-energy" className="h-full bg-card rounded-[28px] p-4 sm:p-5 flex flex-col gap-4">
            <div className="flex flex-col gap-0.5">
                <p className="text-sm text-muted-foreground">{c.title}</p>
                <h2 id="home-energy" className="text-foreground text-lg tracking-tight leading-snug">{headline}</h2>
            </div>

            <div className="flex flex-col gap-2">
                <div className={cols} aria-hidden="true">
                    <div className="relative text-sm text-muted-foreground">
                        {(['high', 'mid', 'low'] as const).map((tier) => (
                            <span key={tier} className="absolute -translate-y-1/2" style={{ top: `${(LEVEL_Y[tier] / H) * 100}%` }}>{c.levels[tier]}</span>
                        ))}
                    </div>
                    <div className="relative h-24">
                        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 size-full">
                            {runs.filter((r) => r.length > 1).map((r) => (
                                <g key={r[0].x}>
                                    <path d={`${smoothPath(r)} L ${r[r.length - 1].x} ${H} L ${r[0].x} ${H} Z`} style={{ fill: 'var(--lila)' }} opacity={0.14} />
                                    <path d={smoothPath(r)} fill="none" style={{ stroke: 'var(--lila)' }} strokeWidth={4} vectorEffect="non-scaling-stroke" />
                                </g>
                            ))}
                        </svg>
                        {tiers.map((tier, i) => tier && (
                            <span
                                key={i}
                                className={`absolute size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-card ${tier === 'low' ? 'bg-durazno' : 'bg-lila'}`}
                                style={{ left: `${(xAt(i) / W) * 100}%`, top: `${(LEVEL_Y[tier] / H) * 100}%` }}
                            />
                        ))}
                    </div>
                </div>
                {tiers[6] == null && (
                    /* Sits over today's empty column, one gap (8px) below the chart. */
                    <div className={`${cols} h-0`}>
                        <span />
                        <div className="relative">
                            <button
                                type="button"
                                onClick={goToCheckin}
                                aria-label={c.log}
                                title={c.log}
                                className="absolute grid place-items-center size-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-rosa-soft text-vino hover:bg-rosa/25 transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                                style={{ left: `${(xAt(6) / W) * 100}%`, top: -(H - LEVEL_Y.mid) - 8 }}
                            >
                                <Icon name="add" size={22} />
                            </button>
                        </div>
                    </div>
                )}
                <div className={`${cols} text-sm text-center`} aria-hidden="true">
                    <span />
                    <div className="grid grid-cols-7">
                        {labels.map((label, i) => <span key={i} className={i === 6 ? 'font-semibold text-foreground' : 'text-muted-foreground'}>{label}</span>)}
                    </div>
                </div>
                {!hideNumbers && (
                    <div className={`${cols} relative items-center min-h-9 text-[13px] sm:text-sm`} aria-hidden="true">
                        <span className="absolute inset-y-0 -left-2 -right-1 sm:-left-3 rounded-full bg-lila-soft" />
                        <span className="relative text-muted-foreground pl-1">{c.sleep}</span>
                        <div className="relative grid grid-cols-7 text-center tabular-nums">
                            {sleep.map((h, i) => {
                                const flagged = tiers[i] === 'low' && h != null && h < SHORT_SLEEP_HOURS;
                                return (
                                    <span key={i} className={`whitespace-nowrap ${flagged ? 'font-semibold text-durazno-ink' : i === 6 ? 'font-semibold text-foreground' : 'text-foreground'}`}>
                                        {h == null ? <span className="text-muted-foreground">–</span> : <>{hours.format(h)}<span className="max-sm:hidden"> h</span></>}
                                    </span>
                                );
                            })}
                        </div>
                    </div>
                )}
                <ul className="sr-only">
                    {labels.map((label, i) => (
                        <li key={i}>
                            {label}: {qualitativeEnergyLabel(energy[i], lang)}
                            {!hideNumbers && `, ${c.sleep.toLowerCase()} ${sleep[i] == null ? c.none : `${hours.format(sleep[i]!)} h`}`}
                        </li>
                    ))}
                </ul>
            </div>

            {!isGuest && week.error && (
                <div role="alert" className="flex items-center justify-between gap-2 rounded-2xl bg-durazno-soft px-4 py-1.5 text-sm text-durazno-ink">
                    <span>{c.error}</span>
                    <button type="button" onClick={() => void week.retry()} className="min-h-10 font-semibold underline cursor-pointer">{c.retry}</button>
                </div>
            )}

            <div className="mt-auto grid grid-cols-1 min-[420px]:grid-cols-2 gap-4">
                <Goal icon="movement" label={c.movement} value={minutes} goal={WEEKLY_MINUTES_GOAL} main={hideNumbers ? qualitativeHabitStatus(minutes, WEEKLY_MINUTES_GOAL, lang) : `${minutes} ${c.of} ${WEEKLY_MINUTES_GOAL} ${c.min}`} />
                <Goal icon="fitness_center" label={c.strength} value={strengthDays} goal={STRENGTH_DAYS_GOAL} main={hideNumbers ? qualitativeHabitStatus(strengthDays, STRENGTH_DAYS_GOAL, lang) : `${strengthDays} ${c.of} ${STRENGTH_DAYS_GOAL} ${c.days}`} />
            </div>
        </section>
    );
};
