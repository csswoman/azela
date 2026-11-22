'use client';
import React from 'react';
import { useRouter } from 'next/navigation';
import { useLanguage } from '@/i18n/LanguageContext';
import { Bloom } from '@/components/ui/Bloom';
import { GrowingBloom } from '@/components/ui/GrowingBloom';
import { CardFlowers } from '@/components/ui/CardFlowers';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { bloomGrowth, bloomTone } from '@/lib/cycle/bloom';
import { usesHormonalContraception } from '@/features/setup/onboarding';
import { useGuest } from '@/hooks/useGuest';
import type { CycleOverview } from '@/hooks/useCycleOverview';
import { dashboardText, phaseKey } from '../dashboardText';

const SAMPLE_PREDICTIONS = {
    es: [['Próxima regla', '12', 'días'], ['Ovulación', '5', 'días'], ['Ventana fértil', '6', 'días']],
    en: [['Next period', '12', 'days'], ['Ovulation', '5', 'days'], ['Fertile window', '6', 'days']],
};
const RING_R = 46;
const RING_LEN = 2 * Math.PI * RING_R;
/** Static 28-day ring (day 16, luteal) shown to guests as a preview of the cycle state. */
const SampleRing: React.FC<{ es: boolean }> = ({ es }) => (
    <div data-phase="luteal" role="img" aria-label={es ? 'Ejemplo: día 16, fase lútea' : 'Example: day 16, luteal phase'} className="relative shrink-0 size-24 sm:size-32">
        <svg viewBox="0 0 112 112" className="size-full -rotate-90" aria-hidden="true">
            <circle cx="56" cy="56" r={RING_R} fill="none" strokeWidth="10" className="stroke-secondary" />
            <circle cx="56" cy="56" r={RING_R} fill="none" strokeWidth="10" strokeLinecap="round" stroke="var(--phase)" strokeDasharray={RING_LEN} strokeDashoffset={RING_LEN * (1 - 16 / 28)} />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center leading-tight">
            <span className="text-xl sm:text-2xl font-bold text-foreground">{es ? 'Día 16' : 'Day 16'}</span>
            <span className="text-xs sm:text-sm font-semibold text-phase">{es ? 'Fase lútea' : 'Luteal'}</span>
        </div>
    </div>
);

const PHASES = ['Menstrual', 'Follicular', 'Ovulation', 'Luteal'] as const;
/** Cycle bar split into the four phases. Ovulation is only ~2 days, so every segment gets a minimum visual weight. */
const PhaseBar: React.FC<{
    cycleDay: number; cycleLength: number; periodLength: number; ovulationDay: number;
    names: string[]; current: string; label: string;
}> = ({ cycleDay, cycleLength, periodLength, ovulationDay, names, current, label }) => {
    const m = Math.max(1, Math.min(periodLength, cycleLength - 3));
    const o = 2;
    const f = Math.max(1, ovulationDay - 1 - m);
    const lens = [m, f, o, Math.max(1, cycleLength - m - f - o)];
    const weights = lens.map((l) => Math.max(l, cycleLength * 0.17));
    const total = weights.reduce((a, b) => a + b, 0);
    let start = 0;
    let marker = 0;
    const segs = lens.map((len, i) => {
        const filled = Math.max(0, Math.min(1, (cycleDay - start) / len));
        if (filled > 0) marker = (weights.slice(0, i).reduce((a, b) => a + b, 0) + weights[i] * filled) / total;
        start += len;
        return { filled, w: weights[i] };
    });
    return (
        <div className="relative flex flex-col gap-2.5 py-1" role="progressbar" aria-valuenow={Math.min(cycleDay, cycleLength)} aria-valuemin={1} aria-valuemax={cycleLength} aria-label={label}>
            <div className="relative flex gap-1 h-2.5">
                {segs.map((sg, i) => (
                    <div key={i} className="h-full overflow-hidden rounded-full bg-secondary/70" style={{ flexGrow: sg.w, flexBasis: 0 }}>
                        <div className="h-full bg-phase transition-all duration-700" style={{ width: `${sg.filled * 100}%` }} />
                    </div>
                ))}
                <span
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 size-4 rounded-full bg-card border-2 shadow-sm transition-all duration-700"
                    style={{ left: `${marker * 100}%`, borderColor: 'var(--phase)' }}
                    aria-hidden="true"
                />
            </div>
            <div className="flex gap-1 text-xs leading-tight" aria-hidden="true">
                {segs.map((sg, i) => (
                    <span key={i} className={`truncate text-center ${PHASES[i] === current ? 'font-semibold text-foreground' : 'text-muted-foreground'}`} style={{ flexGrow: sg.w, flexBasis: 0 }}>{names[i]}</span>
                ))}
            </div>
        </div>
    );
};

export const CycleHero: React.FC<{ overview: CycleOverview }> = ({ overview }) => {
    const router = useRouter();
    const { language } = useLanguage();
    const text = dashboardText[language === 'es' ? 'es' : 'en'];
    const { info, estimate, next, daysToPeriod, daysLate, flags, daysToOvulation, answers, hasHistory, loading } = overview;
    const { isGuest, promptSignup } = useGuest();

    if (loading) return <div className="rounded-3xl border border-border bg-card h-48 animate-pulse" />;

    if (!hasHistory || !info || !estimate) {
        const es = language === 'es';
        return (
            <div data-phase="follicular" className="phase-wash relative isolate overflow-hidden rounded-2xl sm:rounded-3xl border border-border/80 shadow-sm p-5 sm:p-8 flex flex-col">
                <CardFlowers variant="hero" />
                {!isGuest && <GrowingBloom className="absolute -bottom-1 right-0 sm:right-4 h-32 sm:h-44 w-auto" />}
                <div className="relative flex flex-col gap-4 sm:gap-5 my-auto">
                    <div className={isGuest ? 'flex flex-col items-center text-center gap-3 sm:grid sm:grid-cols-[auto_1fr] sm:text-left sm:gap-x-6 sm:gap-y-1' : 'flex items-center gap-4 sm:gap-6'}>
                        {isGuest && <div className="sm:row-span-2"><SampleRing es={es} /></div>}
                        <div className="flex flex-col items-center sm:items-start gap-1 min-w-0">
                            {isGuest && (
                                <span className="self-center sm:self-start rounded-full bg-sun/20 px-2.5 py-0.5 text-xs font-semibold text-sun-ink">
                                    {es ? 'Vista de ejemplo' : 'Sample preview'}
                                </span>
                            )}
                            <h2 className="text-foreground text-xl sm:text-3xl font-semibold tracking-tight text-balance">
                                {isGuest ? (es ? 'Tu ciclo, explicado día a día' : 'Your cycle, explained day by day') : text.noDataTitle}
                            </h2>
                            {!isGuest && (
                                <p className="text-foreground/80 text-sm sm:text-base mt-1 max-w-xl sm:pr-28">{text.noDataBody}</p>
                            )}
                        </div>
                        {isGuest && (
                            <p className="text-foreground/80 text-sm sm:text-base max-w-xl">
                                {es ? 'Crea una cuenta gratis para guardar tus reglas y ver tus predicciones.' : 'Create a free account to save your periods and see your predictions.'}
                            </p>
                        )}
                    </div>
                    <ul className={`grid grid-cols-3 gap-2 ${isGuest ? '' : 'max-lg:hidden sm:pr-28'}`}>
                        {SAMPLE_PREDICTIONS[es ? 'es' : 'en'].map(([label, num, unit]) => (
                            <li key={label} className={`rounded-xl bg-card/70 border border-border/60 px-2 sm:px-3 py-2 sm:py-2.5 ${isGuest ? 'opacity-90' : ''}`}>
                                <p className="text-xs text-foreground/75 leading-tight">{label}</p>
                                <p className="text-foreground font-bold text-lg sm:text-3xl leading-tight tabular-nums whitespace-nowrap">
                                    {num} <span className="text-xs sm:text-sm font-medium text-foreground/75">{unit}</span>
                                </p>
                            </li>
                        ))}
                    </ul>
                    <button
                        onClick={() => (isGuest ? promptSignup() : router.push('/period-history'))}
                        className="w-full sm:w-auto sm:self-start px-6 h-11 rounded-full bg-bloom text-primary-foreground font-bold shadow-md shadow-blossom/20 transition-transform hover:scale-[1.02] active:scale-95"
                    >
                        {isGuest ? (es ? 'Crear cuenta gratis' : 'Create free account') : text.noDataCta}
                    </button>
                </div>
            </div>
        );
    }

    const phase = text.phases[phaseKey(info.phase)];
    const hormonal = usesHormonalContraception(answers);
    const inFertile = !!info.fertileStartDay && !!info.fertileEndDay
        && info.cycleDay >= info.fertileStartDay && info.cycleDay <= info.fertileEndDay;

    // Past the most likely date but still inside the expected range is not late yet.
    const late = daysLate > 0;
    const overdue = !!info.overdue;
    const periodText = daysToPeriod === null ? '-'
        : late ? text.late(daysLate)
        : daysToPeriod > 0 ? text.inDays(daysToPeriod) : daysToPeriod === 0 ? text.today : text.anyDay;
    const ovulationText = daysToOvulation === null ? '-'
        : overdue ? text.ovulationUnsure
        : daysToOvulation > 0 ? text.ovulationIn(daysToOvulation) : daysToOvulation === 0 ? text.ovulationToday : text.ovulationPassed;
    const fmt = (d: Date) => new Intl.DateTimeFormat(language === 'es' ? 'es' : 'en', { day: 'numeric', month: 'short' }).format(d);

    const tone = bloomTone(info.phase);
    const growth = bloomGrowth(info.cycleDay, estimate.ovulationDay, overdue);

    return (
        <div data-phase={tone} className="phase-wash relative isolate overflow-hidden rounded-3xl border border-border/80 shadow-sm p-5 sm:p-6 flex flex-col gap-5">
            <CardFlowers variant="heroData" />
            <Bloom growth={growth} tone={tone} className="absolute -top-2 right-0 h-24 sm:h-28 w-auto opacity-90" />
            <div className="relative flex flex-col gap-1.5 pr-20 sm:pr-32">
                <h2 className="text-foreground text-2xl sm:text-3xl font-semibold tracking-tight text-balance">{late ? text.lateTitle : phase.focus}</h2>
                <p className="text-sm sm:text-base font-semibold text-phase">
                    {overdue ? text.overdueDay(info.cycleDay) : `${phase.name} · ${text.dayOf(info.cycleDay, info.cycleLength)}`}
                </p>
                {late
                    ? <p className="text-sm text-muted-foreground max-w-2xl text-pretty">{text.lateBody}</p>
                    : <p className="text-sm text-foreground/80 max-w-2xl text-pretty">{phase.why}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 relative text-sm text-muted-foreground">
                {(estimate.irregular || hormonal) && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-sun/15 px-2.5 py-0.5 font-medium text-sun-ink">
                        <Icon name="info" size={14} />
                        {estimate.irregular ? text.irregularShort : text.hormonalShort}
                    </span>
                )}
                <span>{text.confidence}: <b className="font-semibold text-foreground">{text.confidenceLevels[estimate.confidence]}</b></span>
                <InfoTooltip label={text.estimateInfo}>
                    {estimate.irregular && <p>{text.irregularNote}</p>}
                    {hormonal && <p>{text.hormonalNote}</p>}
                    <p className="text-muted-foreground">{text.approx}</p>
                </InfoTooltip>
            </div>
            <PhaseBar
                cycleDay={info.cycleDay}
                cycleLength={info.cycleLength}
                periodLength={estimate.periodLength}
                ovulationDay={estimate.ovulationDay}
                names={[text.phases.Menstrual.name, text.phases.Follicular.name, text.phases.Ovulation.name, text.phases.Luteal.name]}
                current={phaseKey(info.phase)}
                label={overdue ? text.overdueDay(info.cycleDay) : `${phase.name} · ${text.dayOf(info.cycleDay, info.cycleLength)}`}
            />
            <div className="relative grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-secondary/40 rounded-2xl px-3.5 py-3">
                    <p className="text-sm font-medium text-muted-foreground">{text.nextPeriod}</p>
                    <p className="text-foreground font-bold text-xl xl:text-lg 2xl:text-xl mt-1">{periodText}</p>
                    {next && (
                        <p className="text-sm text-muted-foreground">
                            {next.periodEarliest.getTime() === next.periodLatest.getTime()
                                ? `~ ${fmt(next.periodStart)}`
                                : text.expectedBetween(fmt(next.periodEarliest), fmt(next.periodLatest))}
                        </p>
                    )}
                </div>
                <div className="bg-secondary/40 rounded-2xl px-3.5 py-3">
                    <p className="text-sm font-medium text-muted-foreground">{text.ovulation}</p>
                    <p className="text-foreground font-bold text-xl xl:text-lg 2xl:text-xl mt-1">{ovulationText}</p>
                </div>
                <div className="bg-secondary/40 rounded-2xl px-3.5 py-3">
                    <p className="text-sm font-medium text-muted-foreground">{text.fertileWindow}</p>
                    {next && (
                        <p className="text-foreground font-bold text-xl xl:text-lg 2xl:text-xl mt-1">{overdue ? '-' : `${fmt(next.fertileStart)} – ${fmt(next.fertileEnd)}`}</p>
                    )}
                </div>
            </div>
            <div className="relative flex flex-col gap-2 text-sm">
                {inFertile && !hormonal && answers.goal === 'fertility' && <p className="text-foreground font-semibold">{text.fertileNow} {text.fertileTip}</p>}
                {flags.includes('noPeriod90') && (
                    <p className="text-sun-ink font-semibold">
                        {text.noPeriod90}{' '}
                        <button onClick={() => router.push('/period-history')} className="underline font-bold">{text.logPeriodCta}</button>
                    </p>
                )}
            </div>
        </div>
    );
};
