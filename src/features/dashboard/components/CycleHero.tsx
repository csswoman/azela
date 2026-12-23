'use client';
import React from 'react';
import { useRouter } from 'next/navigation';
import { useLanguage } from '@/i18n/LanguageContext';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { bloomTone } from '@/lib/cycle/bloom';
import { explainConfidence, formatCycleSequence } from '@/lib/cycle/cycleEngine';
import { showsPmosTools, usesHormonalContraception } from '@/features/setup/onboarding';
import { useGuest } from '@/hooks/useGuest';
import type { CycleOverview } from '@/hooks/useCycleOverview';
import { dashboardText, phaseKey } from '../dashboardText';

const COPY = {
    es: {
        yourCycle: 'Tu ciclo hoy',
        day: 'Día',
        ofTotal: (n: number) => `de ~${n}`,
        phase: 'Fase',
        possible: 'Fase posible',
        nextPeriod: 'Próxima regla',
        energy: 'Energía',
        expected: 'Energía esperada',
        levels: ['baja', 'media', 'alta', 'muy alta'],
        today: 'Hoy:',
        todayBadge: 'Hoy',
        daysRange: (a: number, b: number) => `días ${a}–${b}`,
        general: 'Tendencias generales: tu cuerpo puede variar.',
        preview: 'Vista previa',
        backToToday: 'Volver a hoy',
        moreInfo: 'Detalles de la recomendación de hoy',
        range: (a: number, b: number) => `tus ciclos van de ${a} a ${b} días`,
        d: 'd',
    },
    en: {
        yourCycle: 'Your cycle today',
        day: 'Day',
        ofTotal: (n: number) => `of ~${n}`,
        phase: 'Phase',
        possible: 'Possible phase',
        nextPeriod: 'Next period',
        energy: 'Energy',
        expected: 'Expected energy',
        levels: ['low', 'medium', 'high', 'very high'],
        today: 'Today:',
        todayBadge: 'Today',
        daysRange: (a: number, b: number) => `days ${a}–${b}`,
        general: 'General trends: your body may vary.',
        preview: 'Preview',
        backToToday: 'Back to today',
        moreInfo: 'Details for today’s recommendation',
        range: (a: number, b: number) => `your cycles run ${a} to ${b} days`,
        d: 'd',
    },
};
/** Energy (1-4) the cycle usually brings in each phase; a general pattern, not a measurement. */
const PHASE_ENERGY = { Menstrual: 1, Follicular: 3, Ovulation: 4, Luteal: 2 } as const;
const PHASES = ['Menstrual', 'Follicular', 'Ovulation', 'Luteal'] as const;
export type PhaseName = typeof PHASES[number];

const PHASE_META: Record<PhaseName, { tone: string; color: string; textColor: string; icon: string }> = {
    Menstrual: { tone: 'menstrual', color: 'var(--rosa)', textColor: 'var(--vino)', icon: 'water_drop' },
    Follicular: { tone: 'follicular', color: 'var(--verde)', textColor: 'var(--verde-ink)', icon: 'plant' },
    Ovulation: { tone: 'ovulation', color: 'var(--lila)', textColor: 'var(--lila-ink)', icon: 'light_mode' },
    Luteal: { tone: 'luteal', color: 'var(--durazno)', textColor: 'var(--durazno-ink)', icon: 'dark_mode' },
};

const ARC_CX = 130;
const ARC_CY = 118;
const ARC_R = 92;
const ARC_START = 150;
const ARC_SPAN = 240;

const polar = (cx: number, cy: number, r: number, deg: number) => {
    const rad = (deg * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
};

const arcPath = (cx: number, cy: number, r: number, startDeg: number, endDeg: number) => {
    const s = polar(cx, cy, r, startDeg);
    const e = polar(cx, cy, r, endDeg);
    const largeArc = endDeg - startDeg > 180 ? 1 : 0;
    return `M ${s.x.toFixed(2)} ${s.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${e.x.toFixed(2)} ${e.y.toFixed(2)}`;
};

interface PhaseSegment {
    phase: PhaseName;
    from: number;
    to: number;
    w: number;
    tone: string;
    startDeg: number;
    endDeg: number;
}

const buildSegments = (cycleLength: number, periodLength: number, ovulationDay: number): PhaseSegment[] => {
    const m = Math.max(1, Math.min(Math.round(periodLength), cycleLength - 3));
    const o = 2;
    const f = Math.max(1, ovulationDay - 1 - m);
    const lens = [m, f, o, Math.max(1, cycleLength - m - f - o)];
    const total = lens.reduce((acc, n) => acc + n, 0);
    let startDay = 0;
    let cursorDeg = ARC_START;
    return lens.map((len, i) => {
        const from = startDay + 1;
        startDay += len;
        const spanDeg = (len / total) * ARC_SPAN;
        const startDeg = cursorDeg;
        const endDeg = cursorDeg + spanDeg;
        cursorDeg = endDeg;
        return {
            phase: PHASES[i],
            from,
            to: startDay,
            w: len,
            tone: PHASE_META[PHASES[i]].tone,
            startDeg,
            endDeg,
        };
    });
};

interface GradientStop {
    deg: number;
    color: string;
}

/** Max half-width (degrees) of the soft blend where one phase meets the next. */
const PHASE_BLEND_DEG = 5;

/**
 * Color stops along the arc: each phase holds its own solid color across its
 * span and only blends with the next phase in a short zone around the boundary.
 */
const buildGradientStops = (segments: PhaseSegment[]): GradientStop[] => {
    const blendAt = (i: number) => {
        const a = segments[i];
        const b = segments[i + 1];
        if (!a || !b) return 0;
        return Math.min(PHASE_BLEND_DEG, (a.endDeg - a.startDeg) / 3, (b.endDeg - b.startDeg) / 3);
    };
    return segments.flatMap((sg, i) => {
        const color = PHASE_META[sg.phase].color;
        return [
            { deg: sg.startDeg + blendAt(i - 1), color },
            { deg: sg.endDeg - blendAt(i), color },
        ];
    });
};

/** Blend between stops in OKLab: a straight mix, so green → pink never detours through yellow. */
const colorAt = (stops: GradientStop[], deg: number): string => {
    for (let i = 0; i < stops.length - 1; i++) {
        const a = stops[i];
        const b = stops[i + 1];
        if (deg > b.deg && i < stops.length - 2) continue;
        if (a.color === b.color || b.deg - a.deg < 0.01) return a.color;
        const t = Math.max(0, Math.min(1, (deg - a.deg) / (b.deg - a.deg)));
        if (t <= 0) return a.color;
        if (t >= 1) return b.color;
        return `color-mix(in oklab, ${b.color} ${(t * 100).toFixed(1)}%, ${a.color})`;
    }
    return stops[stops.length - 1].color;
};

const SLICE_DEG = 2;
/** Small overlap between slices hides anti-aliasing seams. */
const SLICE_OVERLAP = 0.5;

const sliceArc = (stops: GradientStop[], from: number, to: number) => {
    const slices: { d: string; color: string; key: number }[] = [];
    for (let s = from; s < to - 0.01; s += SLICE_DEG) {
        const e = Math.min(to, s + SLICE_DEG + SLICE_OVERLAP);
        slices.push({
            key: s,
            d: arcPath(ARC_CX, ARC_CY, ARC_R, s, e),
            color: colorAt(stops, (s + Math.min(to, s + SLICE_DEG)) / 2),
        });
    }
    return slices;
};

const FILL_WIDTH = 15;
const PREVIEW_WIDTH = 5;

/** Semicircular cycle gauge: continuous phase gradient, current day marker, and central day counter. */
const CycleArc: React.FC<{
    day: number;
    length: number;
    segments: PhaseSegment[];
    dayLabel: string;
    ofLabel: string;
    /** Smaller gauge for the landing demo (see `stacked`). */
    compact?: boolean;
}> = ({ day, length, segments, dayLabel, ofLabel, compact }) => {
    const progress = Math.max(0, Math.min(1, (day - 0.5) / Math.max(1, length)));
    const currentDeg = ARC_START + progress * ARC_SPAN;
    const endDeg = ARC_START + ARC_SPAN;
    const dot = polar(ARC_CX, ARC_CY, ARC_R, currentDeg);
    const start = polar(ARC_CX, ARC_CY, ARC_R, ARC_START);
    const end = polar(ARC_CX, ARC_CY, ARC_R, endDeg);

    const stops = React.useMemo(() => buildGradientStops(segments), [segments]);
    const preview = React.useMemo(() => sliceArc(stops, ARC_START, endDeg), [stops, endDeg]);
    const filled = React.useMemo(() => sliceArc(stops, ARC_START, currentDeg), [stops, currentDeg]);
    const currentColor = colorAt(stops, currentDeg);

    return (
        <div className={`relative mx-auto w-full select-none ${compact ? 'max-w-[190px]' : 'max-w-[210px] lg:max-w-none'}`}>
            {/* viewBox hugs the arc (radius + track half-width) so the gauge fills its column. */}
            <svg viewBox="23 11 214 170" className="w-full h-auto overflow-visible" aria-hidden="true">
                <path
                    d={arcPath(ARC_CX, ARC_CY, ARC_R, ARC_START, endDeg)}
                    fill="none"
                    stroke="var(--muted)"
                    strokeWidth={16}
                    strokeLinecap="round"
                />
                {/* Whole cycle as a subtle preview of what's ahead. */}
                <g opacity={0.4}>
                    {preview.map((sl) => (
                        <path key={`p-${sl.key}`} d={sl.d} fill="none" style={{ stroke: sl.color }} strokeWidth={10} />
                    ))}
                    <circle cx={start.x} cy={start.y} r={5} style={{ fill: colorAt(stops, ARC_START) }} />
                    <circle cx={end.x} cy={end.y} r={5} style={{ fill: colorAt(stops, endDeg) }} />
                </g>
                {/* Days already lived: full-width gradient up to today. */}
                {filled.length > 0 && (
                    <circle cx={start.x} cy={start.y} r={FILL_WIDTH / 2} style={{ fill: colorAt(stops, ARC_START) }} />
                )}
                {filled.map((sl) => (
                    <path key={`f-${sl.key}`} d={sl.d} fill="none" style={{ stroke: sl.color }} strokeWidth={FILL_WIDTH} />
                ))}
                <circle cx={dot.x} cy={dot.y} r={10.5} style={{ fill: currentColor }} />
                <circle cx={dot.x} cy={dot.y} r={6.5} fill="var(--card)" />
            </svg>
            <div className="absolute inset-x-0 top-[62%] -translate-y-1/2 flex flex-col items-center justify-center text-center pointer-events-none">
                <span className={`text-muted-foreground font-medium ${compact ? 'text-xs' : 'text-xs sm:text-sm'}`}>{dayLabel}</span>
                <span className={`font-bold leading-none tracking-[-0.03em] text-foreground tabular-nums mt-0.5 ${compact ? 'text-[36px]' : 'text-[42px] lg:text-[46px]'}`}>
                    {day}
                </span>
                <span className={`text-muted-foreground tabular-nums mt-1 ${compact ? 'text-xs' : 'text-xs sm:text-sm'}`}>{ofLabel}</span>
            </div>
        </div>
    );
};

/** Four interactive phase cards (2x2 on narrow screens, one row on wider ones). */
const PhaseList: React.FC<{
    segments: PhaseSegment[];
    names: string[];
    current: PhaseName;
    selected: PhaseName;
    todayBadge: string;
    daysRange: (a: number, b: number) => string;
    onSelect: (phase: PhaseName) => void;
    stacked?: boolean;
}> = ({ segments, names, current, selected, todayBadge, daysRange, onSelect, stacked }) => (
    <div className={stacked ? 'grid grid-cols-2 gap-2' : 'grid grid-cols-2 md:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4 gap-2'}>
        {segments.map((sg, i) => {
            const active = sg.phase === selected;
            const isCurrent = sg.phase === current;
            const meta = PHASE_META[sg.phase];
            const activeBorder = sg.tone === 'luteal' ? 'border-durazno' : sg.tone === 'ovulation' ? 'border-lila' : 'border-phase';
            return (
                <button
                    type="button"
                    key={sg.phase}
                    data-phase={sg.tone}
                    aria-pressed={active}
                    onClick={() => onSelect(sg.phase)}
                    className={`flex flex-col justify-between gap-2 rounded-lg px-3 py-2.5 text-left min-w-0 transition-all duration-200 ease-out cursor-pointer border-[1.5px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground ${
                        active ? `${activeBorder} bg-phase-soft` : 'border-border/60 bg-muted/60 hover:bg-muted'
                    }`}
                >
                    <span
                        className="h-1 w-full rounded-full"
                        style={{ backgroundColor: meta.color }}
                        aria-hidden="true"
                    />
                    <div className="min-w-0 flex flex-col gap-0.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                            <span className="truncate text-[13px] sm:text-sm font-semibold leading-tight text-foreground">{names[i]}</span>
                            {isCurrent && (
                                <span
                                    className={`shrink-0 px-1.5 py-0.5 rounded-full text-xs font-semibold leading-none ${sg.phase === 'Luteal' ? 'text-[#2A1A22]' : 'text-white dark:text-[#2A1A22]'}`}
                                    style={{ backgroundColor: meta.color }}
                                >
                                    {todayBadge}
                                </span>
                            )}
                        </div>
                        <span className="text-xs text-muted-foreground leading-tight tabular-nums whitespace-nowrap">
                            {daysRange(sg.from, sg.to)}
                        </span>
                    </div>
                </button>
            );
        })}
    </div>
);

interface SummaryProps {
    lang: 'es' | 'en';
    cycleDay: number; cycleLength: number; periodLength: number; ovulationDay: number;
    phase: PhaseName; tone: string; possible: boolean; periodText: string;
    /** Confidence label plus an optional range of cycle lengths. */
    confidence: React.ReactNode; children?: React.ReactNode;
    previewPhase?: PhaseName | null;
    onPreviewPhase?: (phase: PhaseName | null) => void;
    /** Arc above a 2x2 phase grid at every width, for narrow containers such as the landing demo. */
    stacked?: boolean;
}
/** The home hero: cycle arc beside the phase header, next period badge, phase selector and today's focus bar. */
export const CycleSummary: React.FC<SummaryProps> = ({ lang, cycleDay, cycleLength, periodLength, ovulationDay, phase, tone, possible, periodText, confidence, children, previewPhase, onPreviewPhase, stacked }) => {
    const c = COPY[lang];
    const text = dashboardText[lang];
    const [localSelected, setLocalSelected] = React.useState<PhaseName | null>(null);
    const selectedPhase = onPreviewPhase ? (previewPhase ?? null) : localSelected;
    const setSelectedPhase = onPreviewPhase ?? setLocalSelected;
    const activePhase = selectedPhase ?? phase;
    const previewing = activePhase !== phase;
    const todayCopy = text.phases[phase];
    const copy = text.phases[activePhase];
    const energy = PHASE_ENERGY[activePhase];
    const activeMeta = PHASE_META[activePhase];
    const segments = React.useMemo(
        () => buildSegments(cycleLength, periodLength, ovulationDay),
        [cycleLength, periodLength, ovulationDay],
    );

    return (
        <section data-phase={tone} className={`bg-card rounded-[28px] flex flex-col gap-3 p-4 ${stacked ? '' : 'sm:px-6 sm:py-5 lg:grid lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:gap-x-8 lg:items-center'}`}>
            <div className={`flex flex-wrap items-start justify-between gap-x-3 ${stacked ? '' : 'lg:col-start-2'}`}>
                <div className="min-w-0 flex-1 flex flex-col">
                    <span className="text-xs font-medium text-muted-foreground">{c.yourCycle}</span>
                    <h2 className={`text-foreground font-semibold tracking-tight leading-tight text-balance ${stacked ? 'text-[19px]' : 'text-[20px] sm:text-[24px]'}`}>
                        {possible ? c.possible : c.phase}:{' '}
                        <span style={{ color: PHASE_META[phase].textColor }}>{todayCopy.name.toLowerCase()}</span>
                    </h2>
                </div>
                <div className="shrink-0 rounded-lg bg-rosa-soft px-3 py-2 sm:px-3.5 sm:py-2.5 text-center">
                    <p className="text-xs font-medium text-muted-foreground whitespace-nowrap">{c.nextPeriod}</p>
                    <p className="text-vino font-semibold text-base sm:text-xl leading-tight whitespace-nowrap mt-0.5 tabular-nums">
                        {periodText}
                    </p>
                </div>
                <p className="w-full sm:-mt-5 inline-flex items-center gap-1.5 text-xs text-muted-foreground text-pretty">{confidence}</p>
            </div>

            <div className={stacked ? undefined : 'lg:col-start-1 lg:row-start-1 lg:row-span-4'}>
                <CycleArc
                    day={cycleDay}
                    length={cycleLength}
                    segments={segments}
                    dayLabel={c.day}
                    ofLabel={c.ofTotal(cycleLength)}
                    compact={stacked}
                />
            </div>
            <div className={stacked ? undefined : 'lg:col-start-2'}>
                <PhaseList
                    segments={segments}
                    names={PHASES.map((k) => text.phases[k].name)}
                    current={phase}
                    selected={activePhase}
                    todayBadge={c.todayBadge}
                    daysRange={c.daysRange}
                    onSelect={(p) => setSelectedPhase(p === phase ? null : p)}
                    stacked={stacked}
                />
            </div>

            <div data-phase={activeMeta.tone} className={`rounded-lg bg-muted px-3 py-2 sm:px-4 flex flex-col gap-2 transition-colors duration-200 ease-out ${stacked ? '' : 'lg:col-start-2'}`}>
                {previewing && (
                    <div key={`preview-${activePhase}`} className="flex items-center justify-between gap-2 text-xs tab-panel-in">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-phase">
                            <span className="px-2 py-0.5 rounded-full bg-phase-soft">{c.preview}</span>
                            {copy.name}
                        </span>
                        <button type="button" onClick={() => setSelectedPhase(null)} className="min-h-10 px-2 font-semibold text-vino-light hover:underline cursor-pointer">
                            {c.backToToday}
                        </button>
                    </div>
                )}
                <div className="flex items-start sm:items-center justify-between gap-2 sm:gap-3">
                    <div key={activePhase} className="flex items-start sm:items-center gap-2 sm:gap-3 min-w-0 tab-panel-in">
                        <span
                            className={`size-7 sm:size-8 rounded-full flex items-center justify-center shrink-0 transition-colors duration-200 ease-out ${activePhase === 'Luteal' ? 'text-[#2A1A22]' : 'text-white dark:text-[#2A1A22]'}`}
                            style={{ backgroundColor: activeMeta.color }}
                            aria-hidden="true"
                        >
                            <Icon name={activeMeta.icon} size={15} />
                        </span>
                        <div className="min-w-0">
                            <p className="text-[13px] sm:text-sm text-foreground leading-snug text-pretty">
                                {!previewing && <span className="text-muted-foreground mr-1">{c.today}</span>}
                                <span className="font-semibold">{copy.focus}</span>
                            </p>
                            <p className="text-xs text-muted-foreground leading-snug text-pretty mt-0.5">{copy.why}</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                        <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${c.expected}: ${c.levels[energy - 1]}`} title={`${c.expected}: ${c.levels[energy - 1]}`}>
                            {[1, 2, 3, 4].map((i) => (
                                <Icon
                                    key={i}
                                    name="bolt"
                                    size={14}
                                    weight="fill"
                                    style={i <= energy ? { color: activeMeta.color } : undefined}
                                    className={`transition-colors duration-200 ease-out ${i <= energy ? '' : 'text-border-empty'}`}
                                    aria-hidden
                                />
                            ))}
                        </span>
                        <InfoTooltip
                            icon="info"
                            label={c.moreInfo}
                            preferAbove
                            className="size-10 border border-border-separator bg-card text-foreground"
                        >
                            <div className="flex flex-col gap-1.5">
                                <p className="text-xs font-semibold text-phase">{copy.hormones}</p>
                                <p className="flex items-center gap-1.5 text-foreground font-medium">
                                    <Icon name="fitness_center" size={14} className="text-phase shrink-0" />
                                    {copy.movement.title}
                                </p>
                                <p className="flex items-center gap-1.5 text-foreground font-medium">
                                    <Icon name="restaurant" size={14} className="text-phase shrink-0" />
                                    {copy.food.title}
                                </p>
                                <p className="text-xs text-muted-foreground pt-1">{c.general}</p>
                            </div>
                        </InfoTooltip>
                    </div>
                </div>
            </div>
            {children && <div className={stacked ? undefined : 'lg:col-start-2'}>{children}</div>}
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
    const { info, estimate, daysToPeriod, daysLate, flags, answers, hasHistory, predictionsDisabled, loading } = overview;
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
        // Guests see the same card filled with a sample cycle (day 16, luteal), labelled in the page header.
        if (isGuest) {
            return (
                <CycleSummary
                    lang={lang} cycleDay={16} cycleLength={28} periodLength={5} ovulationDay={14}
                    phase="Luteal" tone="luteal" possible periodText={`~13 ${c.d}`}
                    confidence={`${text.confidence} ${text.confidenceLevels.low.toLowerCase()} · ${c.range(26, 30)}`}
                    previewPhase={previewPhase} onPreviewPhase={onPreviewPhase}
                />
            );
        }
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
    // Past the most likely date but still inside the expected range is not late yet.
    const late = daysLate > 0;
    const overdue = !!info.overdue;
    const periodText = daysToPeriod === null ? '-'
        : late ? text.late(daysLate)
        : daysToPeriod > 0 ? `~${daysToPeriod} ${c.d}` : daysToPeriod === 0 ? text.today : text.anyDay;
    const lengths = estimate.lengths;
    const range = lengths.length > 1 ? ` · ${c.range(Math.min(...lengths), Math.max(...lengths))}` : '';
    const conf = explainConfidence(estimate, { hasPeriods: hasHistory, hormonal, predictionsDisabled });
    return (
        <CycleSummary
            lang={lang} cycleDay={info.cycleDay} cycleLength={info.cycleLength}
            periodLength={estimate.periodLength} ovulationDay={estimate.ovulationDay}
            phase={phaseKey(info.phase) as PhaseName} tone={bloomTone(info.phase)}
            possible={overdue || estimate.confidence === 'low' || estimate.irregular || hormonal}
            previewPhase={previewPhase} onPreviewPhase={onPreviewPhase}
            periodText={periodText}
            confidence={<>
                {text.confidence} {text.confidenceLevels[estimate.confidence].toLowerCase()}{range}{' '}
                <InfoTooltip label={text.estimateInfo}>
                    {estimate.irregular && <p>{text.irregularNote}</p>}
                    {hormonal && <p>{text.hormonalNote}</p>}
                    <p className="text-muted-foreground">{text.approx}</p>
                </InfoTooltip>
            </>}
        >
            {(conf.lowInfo || late || flags.includes('noPeriod90') || (inFertile && !hormonal && answers.goal === 'fertility')) && (
                <div className="flex flex-col gap-2 text-sm">
                    {conf.lowInfo && !late && (
                        <p className="text-xs text-muted-foreground leading-relaxed text-pretty">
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
