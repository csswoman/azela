'use client';
import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLanguage } from '@/i18n/LanguageContext';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { explainConfidence, formatCycleSequence } from '@/lib/cycle/cycleEngine';
import { showsPmosTools, usesHormonalContraception } from '@/features/setup/onboarding';
import { useGuest } from '@/hooks/useGuest';
import type { CycleOverview } from '@/hooks/useCycleOverview';
import { dashboardText, phaseKey } from '../dashboardText';

const COPY = {
    es: {
        yourCycle: 'Tu ciclo hoy',
        day: 'Día',
        ofTotal: (n: number) => `de unos ${n}`,
        until: (date: string) => `hasta ${date}`,
        phase: 'Fase',
        possible: 'Fase posible',
        nextPeriod: 'Próxima regla',
        inDays: (n: number) => `en unos ${n} ${n === 1 ? 'día' : 'días'}`,
        confidence: { low: 'Confianza baja.', medium: 'Confianza media.', high: 'Confianza alta.' },
        today: 'Hoy',
        daysRange: (a: number, b: number) => (a === b ? `Día ${a}` : `Días ${a} a ${b}`),
        todayRange: (a: number, b: number) => `Hoy, del ${a} a ${b}`,
        preview: 'Vista previa',
        backToToday: 'Volver a hoy',
        range: (a: number, b: number) => (a === b ? `Tus ciclos son de ${a} días.` : `Tus ciclos van de ${a} a ${b} días.`),
        periodArrived: 'Me llegó el periodo',
        cycleDay: (n: number) => `Día ${n} del ciclo`,
    },
    en: {
        yourCycle: 'Your cycle today',
        day: 'Day',
        ofTotal: (n: number) => `of about ${n}`,
        until: (date: string) => `until ${date}`,
        phase: 'Phase',
        possible: 'Possible phase',
        nextPeriod: 'Next period',
        inDays: (n: number) => `in about ${n} ${n === 1 ? 'day' : 'days'}`,
        confidence: { low: 'Low confidence.', medium: 'Medium confidence.', high: 'High confidence.' },
        today: 'Today',
        daysRange: (a: number, b: number) => (a === b ? `Day ${a}` : `Days ${a} to ${b}`),
        todayRange: (a: number, b: number) => `Today, ${a} to ${b}`,
        preview: 'Preview',
        backToToday: 'Back to today',
        range: (a: number, b: number) => (a === b ? `Your cycles last ${a} days.` : `Your cycles run ${a} to ${b} days.`),
        periodArrived: 'My period started',
        cycleDay: (n: number) => `Cycle day ${n}`,
    },
};
const PHASES = ['Menstrual', 'Follicular', 'Ovulation', 'Luteal'] as const;
export type PhaseName = typeof PHASES[number];

const PHASE_META: Record<PhaseName, { color: string; textColor: string; icon: string }> = {
    Menstrual: { color: 'var(--rosa)', textColor: 'var(--vino)', icon: 'water_drop' },
    Follicular: { color: 'var(--verde)', textColor: 'var(--verde-ink)', icon: 'plant' },
    Ovulation: { color: 'var(--lila)', textColor: 'var(--lila-ink)', icon: 'light_mode' },
    Luteal: { color: 'var(--durazno)', textColor: 'var(--durazno-ink)', icon: 'dark_mode' },
};

const ARC = { size: 300, c: 150, r: 132, width: 22, start: 135, span: 270 };
/** Degrees left clear around today's marker. */
const MARKER_GAP = 7;
const DASH_STEP = 5;

const polar = (r: number, deg: number) => {
    const rad = (deg * Math.PI) / 180;
    return { x: ARC.c + r * Math.cos(rad), y: ARC.c + r * Math.sin(rad) };
};

const arcPath = (startDeg: number, endDeg: number) => {
    const s = polar(ARC.r, startDeg);
    const e = polar(ARC.r, endDeg);
    return `M ${s.x.toFixed(2)} ${s.y.toFixed(2)} A ${ARC.r} ${ARC.r} 0 ${endDeg - startDeg > 180 ? 1 : 0} 1 ${e.x.toFixed(2)} ${e.y.toFixed(2)}`;
};

interface PhaseSegment {
    phase: PhaseName;
    from: number;
    to: number;
}

const buildSegments = (cycleLength: number, periodLength: number, ovulationDay: number): PhaseSegment[] => {
    const m = Math.max(1, Math.min(Math.round(periodLength), cycleLength - 3));
    const o = 2;
    const f = Math.max(1, ovulationDay - 1 - m);
    const lens = [m, f, o, Math.max(1, cycleLength - m - f - o)];
    let day = 0;
    return lens.map((len, i) => {
        const from = day + 1;
        day += len;
        return { phase: PHASES[i], from, to: day };
    });
};

/**
 * Cycle gauge scaled to the latest day the period is expected. Days already lived are solid,
 * the rest of the phases are dimmed, and the dashes are the window where the period may start.
 */
const CycleArc: React.FC<{
    day: number;
    /** Last day of the expected range for the next period. */
    windowEnd: number;
    segments: PhaseSegment[];
    dayLabel: string;
    note: string;
}> = ({ day, windowEnd, segments, dayLabel, note }) => {
    const phasesEnd = Math.max(segments[segments.length - 1].to, day);
    const total = Math.max(windowEnd, phasesEnd);
    const degAt = (d: number) => ARC.start + (Math.max(0, Math.min(total, d)) / total) * ARC.span;
    const todayDeg = degAt(day);
    const start = polar(ARC.r, ARC.start);
    const marker = polar(ARC.r, todayDeg);
    const dashes: number[] = [];
    for (let d = Math.max(degAt(phasesEnd), todayDeg) + MARKER_GAP; d <= ARC.start + ARC.span; d += DASH_STEP) dashes.push(d);
    return (
        <div className="relative mx-auto w-full max-w-[200px] sm:max-w-[215px] select-none">
            <svg viewBox={`0 0 ${ARC.size} 262`} className="block w-full h-auto overflow-visible" aria-hidden="true">
                <circle cx={start.x} cy={start.y} r={ARC.width / 2} style={{ fill: PHASE_META.Menstrual.color }} />
                {segments.map((sg, i) => {
                    const from = degAt(sg.from - 1);
                    // Past the usual length the last phase keeps going until today.
                    const to = degAt(i === segments.length - 1 ? phasesEnd : sg.to);
                    const lived = Math.min(to, todayDeg);
                    const color = PHASE_META[sg.phase].color;
                    return (
                        <g key={sg.phase} fill="none" strokeWidth={ARC.width}>
                            {to > todayDeg && <path d={arcPath(Math.max(from, todayDeg), to)} style={{ stroke: color }} opacity={0.32} />}
                            {lived > from && <path d={arcPath(from, lived)} style={{ stroke: color }} />}
                        </g>
                    );
                })}
                {dashes.map((d) => {
                    const a = polar(ARC.r - 8, d);
                    const b = polar(ARC.r + 8, d);
                    return <line key={d} x1={a.x} y1={a.y} x2={b.x} y2={b.y} style={{ stroke: 'var(--rosa)' }} strokeWidth={5} opacity={0.5} />;
                })}
                <circle cx={marker.x} cy={marker.y} r={20} style={{ fill: 'var(--card)' }} />
                <circle cx={marker.x} cy={marker.y} r={10.5} fill="none" style={{ stroke: 'var(--foreground)' }} strokeWidth={9} />
            </svg>
            <div className="absolute inset-x-0 top-[57%] -translate-y-1/2 flex flex-col items-center text-center pointer-events-none">
                <span className="text-[15px] text-muted-foreground">{dayLabel}</span>
                <span className="text-[52px] font-semibold leading-none tracking-[-0.04em] text-foreground">{day}</span>
            </div>
            <p className="absolute inset-x-0 bottom-0 text-center text-[15px] text-muted-foreground">{note}</p>
        </div>
    );
};

interface CycleViewModel {
    cycleDay: number; cycleLength: number; periodLength: number; ovulationDay: number;
    /** Last day of the expected range for the next period. */
    windowEnd: number;
    /** End of that range, already formatted; null when it has passed. */
    windowEndDate: string | null;
    phase: PhaseName; possible: boolean; periodText: string; confidence: string;
}

const shortDate = (date: Date, lang: 'es' | 'en') =>
    new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short' }).format(date).replace('.', '');

/** Everything the cycle card and its one-line version show; null when there is nothing to estimate from. */
function describeCycle(overview: CycleOverview, lang: 'es' | 'en', isGuest: boolean): CycleViewModel | null {
    const c = COPY[lang];
    const text = dashboardText[lang];
    const { info, estimate, daysToPeriod, daysLate, next, answers, hasHistory } = overview;
    if (!hasHistory || !info || !estimate) {
        if (!isGuest) return null;
        // Sample of a long, irregular cycle; the page header labels it as example data.
        const end = new Date();
        end.setDate(end.getDate() + 9);
        return {
            cycleDay: 51, cycleLength: 44, periodLength: 5, ovulationDay: 31, windowEnd: 60, windowEndDate: shortDate(end, lang),
            phase: 'Luteal', possible: true, periodText: text.anyDay, confidence: `${c.confidence.medium} ${c.range(34, 76)}`,
        };
    }
    const late = daysLate > 0;
    const lengths = estimate.lengths;
    return {
        cycleDay: info.cycleDay, cycleLength: info.cycleLength, periodLength: estimate.periodLength, ovulationDay: estimate.ovulationDay,
        windowEnd: estimate.longestExpected,
        windowEndDate: !late && next ? shortDate(next.periodLatest, lang) : null,
        phase: phaseKey(info.phase) as PhaseName,
        possible: !!info.overdue || estimate.confidence === 'low' || estimate.irregular || usesHormonalContraception(answers),
        // Past the most likely date but still inside the expected range is not late yet.
        periodText: daysToPeriod === null ? '-'
            : late ? text.late(daysLate)
            : daysToPeriod > 0 ? c.inDays(daysToPeriod) : daysToPeriod === 0 ? text.today : text.anyDay,
        confidence: [c.confidence[estimate.confidence], lengths.length > 1 ? c.range(Math.min(...lengths), Math.max(...lengths)) : ''].filter(Boolean).join(' '),
    };
}

const PeriodButton: React.FC<{ lang: 'es' | 'en'; className?: string }> = ({ lang, className = '' }) => {
    const { isGuest, promptSignup } = useGuest();
    const cls = `inline-flex items-center justify-center gap-2 min-h-11 px-5 rounded-full text-[15px] font-semibold text-foreground whitespace-nowrap transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${className}`;
    const content = <><Icon name="water_drop" size={18} />{COPY[lang].periodArrived}</>;
    return isGuest
        ? <button type="button" onClick={promptSignup} className={cls}>{content}</button>
        : <Link href="/period-history" className={cls}>{content}</Link>;
};

/** The cycle in one line, for the difficult day view. Renders nothing without an estimate. */
export const CycleStrip: React.FC<{ overview: CycleOverview }> = ({ overview }) => {
    const { language } = useLanguage();
    const lang = language === 'es' ? 'es' : 'en';
    const { isGuest } = useGuest();
    const c = COPY[lang];
    if (overview.loading || overview.paused || (overview.predictionsDisabled && !isGuest)) return null;
    const vm = describeCycle(overview, lang, isGuest);
    if (!vm) return null;
    return (
        <section aria-label={c.yourCycle} className="rounded-[28px] bg-card p-4 sm:px-5 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-x-10 gap-y-4">
            <div>
                <p className="text-[15px] text-muted-foreground">{c.cycleDay(vm.cycleDay)}</p>
                <p className="text-lg font-semibold text-foreground">
                    {vm.possible ? c.possible : c.phase}: <span style={{ color: PHASE_META[vm.phase].textColor }}>{dashboardText[lang].phases[vm.phase].name.toLowerCase()}</span>
                </p>
            </div>
            <div>
                <p className="text-[15px] text-muted-foreground">{c.nextPeriod}</p>
                <p className="text-lg font-semibold text-vino">{vm.periodText}</p>
            </div>
            <PeriodButton lang={lang} className="sm:ml-auto bg-muted hover:bg-segmented" />
        </section>
    );
};

/** Cycle card: phase, gauge, the four phases (tap one to preview it) and today's focus. */
const CycleSummary: React.FC<{
    lang: 'es' | 'en';
    vm: CycleViewModel;
    /** Extra explanation behind the "?" next to the confidence line. */
    help?: React.ReactNode;
    children?: React.ReactNode;
    previewPhase?: PhaseName | null;
    onPreviewPhase?: (phase: PhaseName | null) => void;
}> = ({ lang, vm, help, children, previewPhase, onPreviewPhase }) => {
    const c = COPY[lang];
    const text = dashboardText[lang];
    const [localSelected, setLocalSelected] = React.useState<PhaseName | null>(null);
    const selected = (onPreviewPhase ? previewPhase : localSelected) ?? vm.phase;
    const select = onPreviewPhase ?? setLocalSelected;
    const previewing = selected !== vm.phase;
    const copy = text.phases[selected];
    const segments = React.useMemo(
        () => buildSegments(vm.cycleLength, vm.periodLength, vm.ovulationDay),
        [vm.cycleLength, vm.periodLength, vm.ovulationDay],
    );

    return (
        <section aria-labelledby="home-cycle" className="h-full bg-card rounded-[28px] p-4 sm:p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex flex-col gap-1">
                    <h2 id="home-cycle" className="text-foreground text-xl sm:text-2xl tracking-tight leading-tight">
                        {vm.possible ? c.possible : c.phase}: <span style={{ color: PHASE_META[vm.phase].textColor }}>{text.phases[vm.phase].name.toLowerCase()}</span>
                    </h2>
                    <p className="text-[15px] text-muted-foreground">
                        {vm.confidence}{help && <> <InfoTooltip label={text.estimateInfo}>{help}</InfoTooltip></>}
                    </p>
                </div>
                <div className="rounded-2xl bg-rosa-soft px-4 py-2 sm:text-center">
                    <p className="text-[15px] text-muted-foreground leading-tight">{c.nextPeriod}</p>
                    <p className="text-vino font-semibold text-lg leading-tight tabular-nums">{vm.periodText}</p>
                </div>
            </div>

            <div className="flex-1 grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] items-center gap-4">
                <CycleArc
                    day={vm.cycleDay}
                    windowEnd={vm.windowEnd}
                    segments={segments}
                    dayLabel={c.day}
                    note={vm.windowEndDate && vm.cycleDay > vm.cycleLength ? c.until(vm.windowEndDate) : c.ofTotal(vm.cycleLength)}
                />
                <div className="grid grid-cols-2 gap-2.5">
                    {segments.map((sg) => {
                        const active = sg.phase === selected;
                        const meta = PHASE_META[sg.phase];
                        return (
                            <button
                                type="button"
                                key={sg.phase}
                                aria-pressed={active}
                                onClick={() => select(sg.phase === vm.phase ? null : sg.phase)}
                                className="flex flex-col gap-2 rounded-2xl p-3 text-left min-w-0 border bg-muted transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
                                style={{
                                    borderColor: active ? meta.color : 'transparent',
                                    backgroundColor: active ? `color-mix(in srgb, ${meta.color} 14%, var(--card))` : undefined,
                                }}
                            >
                                <span className="h-1.5 w-full rounded-full" style={{ backgroundColor: meta.color }} aria-hidden="true" />
                                <span className="min-w-0">
                                    <span className="block text-base font-semibold leading-tight text-foreground">{text.phases[sg.phase].name}</span>
                                    <span className="block text-sm text-muted-foreground tabular-nums">
                                        {sg.phase === vm.phase ? c.todayRange(sg.from, sg.to) : c.daysRange(sg.from, sg.to)}
                                    </span>
                                </span>
                            </button>
                        );
                    })}
                </div>
            </div>

            <div className="rounded-2xl bg-muted p-3 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1" aria-live="polite">
                    <span className="grid place-items-center size-10 shrink-0 rounded-full bg-card text-foreground" aria-hidden="true">
                        <Icon name={PHASE_META[selected].icon} size={19} />
                    </span>
                    <div className="min-w-0">
                        <p className="text-base font-semibold text-foreground leading-snug">
                            {previewing ? `${c.preview}, ${copy.name.toLowerCase()}` : c.today}: {copy.focus.charAt(0).toLowerCase() + copy.focus.slice(1)}
                        </p>
                        <p className="text-sm text-muted-foreground leading-snug">{copy.why}</p>
                    </div>
                </div>
                {previewing ? (
                    <button type="button" onClick={() => select(null)} className="min-h-11 px-5 rounded-full bg-card text-[15px] font-semibold text-foreground whitespace-nowrap hover:bg-segmented transition-colors cursor-pointer">
                        {c.backToToday}
                    </button>
                ) : <PeriodButton lang={lang} className="bg-card hover:bg-segmented" />}
            </div>
            {children}
        </section>
    );
};
export const CycleHero: React.FC<{
    overview: CycleOverview;
    previewPhase?: PhaseName | null;
    onPreviewPhase?: (phase: PhaseName | null) => void;
}> = ({ overview, previewPhase, onPreviewPhase }) => {
    const router = useRouter();
    const { language } = useLanguage();
    const lang = language === 'es' ? 'es' : 'en';
    const text = dashboardText[lang];
    const c = COPY[lang];
    const { info, estimate, daysLate, flags, answers, hasHistory, predictionsDisabled, loading } = overview;
    const { isGuest } = useGuest();
    if (loading) return <div className="rounded-[28px] bg-card h-48 animate-pulse" />;
    if (predictionsDisabled && !isGuest) {
        const seq = estimate && estimate.lengths.length >= 2 ? formatCycleSequence(estimate.lengths.slice(-6), lang === 'es' ? 'días' : 'days') : null;
        return (
            <section className="bg-card rounded-[28px] p-5 sm:p-7 flex flex-col gap-4">
                <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-col gap-1">
                        <span className="text-xs sm:text-sm font-medium text-muted-foreground">{c.yourCycle}</span>
                        <h2 className="text-foreground text-[20px] sm:text-[26px] font-semibold tracking-tight leading-tight">
                            {lang === 'es' ? 'Seguimiento sin predicciones' : 'Tracking without predictions'}
                        </h2>
                        <p className="text-sm text-muted-foreground leading-relaxed max-w-lg mt-0.5">
                            {lang === 'es'
                                ? 'Desactivaste las fechas estimadas de regla, ovulación y fase. Tus registros de síntomas, energía, medicación e historial siguen activos.'
                                : 'Estimated period, ovulation and phase dates are off. Your symptom, energy, medication and history logs stay active.'}
                        </p>
                    </div>
                    {hasHistory && info && (
                        <div className="shrink-0 rounded-2xl bg-secondary px-4 py-2.5 text-center">
                            <p className="text-xs font-medium text-muted-foreground whitespace-nowrap">{c.day}</p>
                            <p className="text-foreground font-semibold text-2xl leading-tight tabular-nums">{info.cycleDay}</p>
                        </div>
                    )}
                </div>
                {seq && (
                    <div className="rounded-2xl bg-secondary px-4 py-3 flex flex-col gap-0.5">
                        <span className="text-xs font-semibold text-text-tertiary">
                            {lang === 'es' ? `Tus últimos ${estimate!.lengths.slice(-6).length} ciclos` : `Your last ${estimate!.lengths.slice(-6).length} cycles`}
                        </span>
                        <span className="text-[15px] font-semibold tabular-nums text-foreground">{seq}</span>
                    </div>
                )}
                <div className="flex flex-wrap items-center gap-2.5">
                    <button
                        type="button"
                        onClick={() => router.push('/log#log-card-symptoms')}
                        className="min-h-11 px-5 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 cursor-pointer transition-colors"
                    >
                        {lang === 'es' ? 'Registrar síntomas hoy' : 'Log symptoms today'}
                    </button>
                    <button
                        type="button"
                        onClick={() => router.push('/period-history')}
                        className="min-h-11 px-5 rounded-full bg-muted text-foreground text-sm font-semibold hover:bg-segmented cursor-pointer transition-colors"
                    >
                        {lang === 'es' ? 'Ver historial' : 'See history'}
                    </button>
                </div>
            </section>
        );
    }
    if (!hasHistory || !info || !estimate) {
        const sample = describeCycle(overview, lang, isGuest);
        if (sample) return <CycleSummary lang={lang} vm={sample} previewPhase={previewPhase} onPreviewPhase={onPreviewPhase} />;
        return (
            <div className="bg-card rounded-[28px] border border-border p-5 sm:p-8 flex flex-col">
                <div className="flex flex-col gap-4 sm:gap-5 my-auto">
                    <div className="flex flex-col gap-1">
                        <h2 className="text-foreground text-xl sm:text-3xl font-semibold tracking-tight text-balance">
                            {showsPmosTools(answers) || answers.regularity === 'none' || answers.regularity === 'irregular'
                                ? (lang === 'es' ? 'Tu seguimiento no depende de tu regla' : 'Your tracking does not depend on your period')
                                : text.noDataTitle}
                        </h2>
                        <p className="text-muted-foreground text-sm sm:text-base mt-1 max-w-xl">
                            {showsPmosTools(answers) || answers.regularity === 'none' || answers.regularity === 'irregular'
                                ? (lang === 'es'
                                    ? 'Puedes registrar síntomas, energía, medicación y rutinas cada día sin ciclos regulares. Si tienes periodos, añádelos cuando quieras.'
                                    : 'You can log symptoms, energy, medication and routines every day without regular cycles. If you get periods, add them whenever you want.')
                                : text.noDataBody}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                        <button
                            type="button"
                            onClick={() => router.push('/log#log-card-symptoms')}
                            className="w-full sm:w-auto px-6 min-h-11 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 cursor-pointer transition-colors"
                        >
                            {lang === 'es' ? 'Registrar síntomas hoy' : 'Log symptoms today'}
                        </button>
                        <button
                            type="button"
                            onClick={() => router.push('/period-history')}
                            className="w-full sm:w-auto px-5 min-h-11 rounded-full bg-muted text-foreground text-sm font-semibold hover:bg-segmented cursor-pointer transition-colors"
                        >
                            {text.noDataCta}
                        </button>
                    </div>
                </div>
            </div>
        );
    }
    const hormonal = usesHormonalContraception(answers);
    const inFertile = !!info.fertileStartDay && !!info.fertileEndDay
        && info.cycleDay >= info.fertileStartDay && info.cycleDay <= info.fertileEndDay;
    const late = daysLate > 0;
    const conf = explainConfidence(estimate, { hasPeriods: hasHistory, hormonal, predictionsDisabled });
    const vm = describeCycle(overview, lang, isGuest);
    if (!vm) return null;
    return (
        <CycleSummary
            lang={lang} vm={vm} previewPhase={previewPhase} onPreviewPhase={onPreviewPhase}
            help={<>
                {estimate.irregular && <p>{text.irregularNote}</p>}
                {hormonal && <p>{text.hormonalNote}</p>}
                <p className="text-muted-foreground">{text.approx}</p>
            </>}
        >
            {(conf.lowInfo || late || flags.includes('noPeriod90') || (inFertile && !hormonal && answers.goal === 'fertility')) && (
                <div className="flex flex-col gap-2 text-sm">
                    {conf.lowInfo && !late && (
                        <p className="rounded-xl bg-durazno-soft/60 px-3.5 py-2.5 text-xs text-foreground/90 leading-relaxed text-pretty">
                            {conf.reasons.includes('high_variability')
                                ? (lang === 'es'
                                    ? 'Tus ciclos han tenido duraciones variables. Por eso organizamos tus sugerencias según tus síntomas y energía de hoy.'
                                    : 'Your cycles have varied in length, so today’s suggestions follow your symptoms and energy.')
                                : conf.reasons.includes('few_cycles')
                                    ? (lang === 'es'
                                        ? `Todavía hay poca información (${conf.cycleCount} ${conf.cycleCount === 1 ? 'ciclo' : 'ciclos'}). Puedes seguir registrando tus síntomas mientras reunimos más datos.`
                                        : `There is limited data so far (${conf.cycleCount} ${conf.cycleCount === 1 ? 'cycle' : 'cycles'}). Keep logging your symptoms while we gather more data.`)
                                    : (lang === 'es'
                                        ? 'Esta predicción es solo orientativa. Priorizamos tus síntomas y energía de hoy.'
                                        : 'This prediction is only a rough reference. We prioritize today’s symptoms and energy.')}
                        </p>
                    )}
                    {late && <p className="text-muted-foreground text-pretty">{text.lateBody}</p>}
                    {inFertile && !hormonal && answers.goal === 'fertility' && <p className="text-foreground font-semibold">{text.fertileNow} {text.fertileTip}</p>}
                    {flags.includes('noPeriod90') && (
                        <p className="text-sun-ink font-semibold">
                            {text.noPeriod90}{' '}
                            <button onClick={() => router.push('/period-history')} className="underline font-bold">{text.logPeriodCta}</button>
                        </p>
                    )}
                </div>
            )}
        </CycleSummary>
    );
};
