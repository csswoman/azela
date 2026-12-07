'use client';
import React from 'react';
import { useRouter } from 'next/navigation';
import { useLanguage } from '@/i18n/LanguageContext';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { bloomTone } from '@/lib/cycle/bloom';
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
    Ovulation: { tone: 'ovulation', color: 'var(--rosa)', textColor: 'var(--vino)', icon: 'light_mode' },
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
        <div className={`relative mx-auto w-full select-none ${compact ? 'max-w-[190px]' : 'max-w-[260px] sm:max-w-[320px]'}`}>
            {/* viewBox hugs the arc (radius + track half-width) so the gauge fills its column. */}
            <svg viewBox="23 11 214 170" className="w-full h-auto overflow-visible" aria-hidden="true">
                <path
                    d={arcPath(ARC_CX, ARC_CY, ARC_R, ARC_START, endDeg)}
                    fill="none"
                    stroke="var(--muted)"
                    strokeWidth={26}
                    strokeLinecap="round"
                />
                {/* Whole cycle as a thin gradient line: a preview of what's ahead. */}
                <g opacity={0.75}>
                    {preview.map((sl) => (
                        <path key={`p-${sl.key}`} d={sl.d} fill="none" style={{ stroke: sl.color }} strokeWidth={PREVIEW_WIDTH} />
                    ))}
                    <circle cx={start.x} cy={start.y} r={PREVIEW_WIDTH / 2} style={{ fill: colorAt(stops, ARC_START) }} />
                    <circle cx={end.x} cy={end.y} r={PREVIEW_WIDTH / 2} style={{ fill: colorAt(stops, endDeg) }} />
                </g>
                {/* Days already lived: full-width gradient up to today. */}
                {filled.length > 0 && (
                    <circle cx={start.x} cy={start.y} r={FILL_WIDTH / 2} style={{ fill: colorAt(stops, ARC_START) }} />
                )}
                {filled.map((sl) => (
                    <path key={`f-${sl.key}`} d={sl.d} fill="none" style={{ stroke: sl.color }} strokeWidth={FILL_WIDTH} />
                ))}
                <circle cx={dot.x} cy={dot.y} r={10.5} style={{ fill: currentColor }} />
                <circle cx={dot.x} cy={dot.y} r={7} fill="var(--card)" />
            </svg>
            <div className="absolute inset-x-0 top-[62%] -translate-y-1/2 flex flex-col items-center justify-center text-center pointer-events-none">
                <span className={`text-muted-foreground font-medium ${compact ? 'text-[11px]' : 'text-xs sm:text-sm'}`}>{dayLabel}</span>
                <span className={`font-bold leading-none tracking-[-0.03em] text-foreground tabular-nums mt-0.5 ${compact ? 'text-[36px]' : 'text-[44px] sm:text-[58px]'}`}>
                    {day}
                </span>
                <span className={`text-muted-foreground tabular-nums mt-1 ${compact ? 'text-[11px]' : 'text-xs sm:text-sm'}`}>{ofLabel}</span>
            </div>
        </div>
    );
};

/** Four interactive phase rows (desktop list, mobile 2x2 grid). */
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
    <div className={stacked ? 'grid grid-cols-1 sm:grid-cols-2 gap-2' : 'grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-2.5 @[520px]:flex @[520px]:flex-col @[520px]:gap-2'}>
        {segments.map((sg, i) => {
            const active = sg.phase === selected;
            const isCurrent = sg.phase === current;
            const meta = PHASE_META[sg.phase];
            const activeBorder = sg.tone === 'luteal' ? 'border-durazno' : 'border-phase';
            return (
                <button
                    type="button"
                    key={sg.phase}
                    data-phase={sg.tone}
                    aria-pressed={active}
                    onClick={() => onSelect(sg.phase)}
                    className={`flex items-center gap-2 sm:gap-2.5 rounded-2xl px-2.5 sm:px-3 text-left ${stacked ? 'min-h-[44px] py-1.5' : 'min-h-[50px] sm:min-h-[52px] py-2'} transition-colors cursor-pointer border-[1.5px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground ${
                        active ? `${activeBorder} bg-phase-soft` : 'border-transparent hover:bg-muted/60'
                    }`}
                >
                    <span
                        className={`${stacked ? 'size-7' : 'size-7 sm:size-9'} rounded-full flex items-center justify-center shrink-0 ${sg.phase === 'Luteal' ? 'text-[#2A1A22]' : 'text-white dark:text-[#2A1A22]'}`}
                        style={{ backgroundColor: meta.color }}
                        aria-hidden="true"
                    >
                        <Icon name={meta.icon} size={16} />
                    </span>
                    <span className={`min-w-0 flex-1 flex flex-col ${stacked ? '' : 'md:flex-row md:items-center md:justify-between md:gap-2'}`}>
                        <span className="truncate text-[13px] sm:text-sm font-semibold leading-tight text-foreground">{names[i]}</span>
                        <span className="text-[11px] sm:text-xs text-muted-foreground leading-tight tabular-nums whitespace-nowrap">
                            {daysRange(sg.from, sg.to)}
                        </span>
                    </span>
                    {isCurrent && (
                        <span
                            className={`shrink-0 px-2 sm:px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-semibold ${sg.phase === 'Luteal' ? 'text-[#2A1A22]' : 'text-white dark:text-[#2A1A22]'}`}
                            style={{ backgroundColor: meta.color }}
                        >
                            {todayBadge}
                        </span>
                    )}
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
/** The home hero: phase header, next period badge, cycle arc, phase selector, and today's focus bar. */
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
        <section data-phase={tone} className={`@container bg-card rounded-[28px] flex flex-col ${stacked ? 'p-4 gap-3' : 'p-4 sm:p-6 gap-4 sm:gap-5'}`}>
            <div className="flex items-start justify-between gap-3 sm:gap-4">
                <div className="min-w-0 flex-1 flex flex-col gap-1">
                    <span className="text-xs sm:text-sm font-medium text-muted-foreground">{c.yourCycle}</span>
                    <h2 className={`text-foreground font-semibold tracking-tight leading-tight text-balance ${stacked ? 'text-[19px]' : 'text-[20px] sm:text-[26px]'}`}>
                        {possible ? c.possible : c.phase}:{' '}
                        <span style={{ color: PHASE_META[phase].textColor }}>{todayCopy.name.toLowerCase()}</span>
                    </h2>
                    <p className="text-xs sm:text-sm text-muted-foreground text-pretty">{confidence}</p>
                </div>
                <div className="shrink-0 rounded-2xl bg-rosa-soft px-3 py-2 sm:px-3.5 sm:py-2.5 text-center">
                    <p className="text-[11px] sm:text-xs font-medium text-muted-foreground whitespace-nowrap">{c.nextPeriod}</p>
                    <p className="text-vino font-semibold text-base sm:text-xl leading-tight whitespace-nowrap mt-0.5 tabular-nums">
                        {periodText}
                    </p>
                </div>
            </div>

            <div className={`flex-1 grid grid-cols-1 gap-4 items-center ${stacked ? '' : '@[520px]:grid-cols-[minmax(210px,1.05fr)_1fr] sm:gap-5 @[520px]:gap-6'}`}>
                <CycleArc
                    day={cycleDay}
                    length={cycleLength}
                    segments={segments}
                    dayLabel={c.day}
                    ofLabel={c.ofTotal(cycleLength)}
                    compact={stacked}
                />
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

            <div data-phase={activeMeta.tone} className="rounded-2xl bg-muted px-3 py-2.5 sm:px-4 sm:py-3 flex flex-col gap-2">
                {previewing && (
                    <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-phase">
                            <span className="px-2 py-0.5 rounded-full bg-phase-soft">{c.preview}</span>
                            {copy.name}
                        </span>
                        <button type="button" onClick={() => setSelectedPhase(null)} className="min-h-8 px-2 font-semibold text-vino-light hover:underline cursor-pointer">
                            {c.backToToday}
                        </button>
                    </div>
                )}
                <div className="flex items-start sm:items-center justify-between gap-2 sm:gap-3">
                    <div className="flex items-start sm:items-center gap-2 sm:gap-3 min-w-0">
                        <span
                            className={`size-7 sm:size-8 rounded-full flex items-center justify-center shrink-0 ${activePhase === 'Luteal' ? 'text-[#2A1A22]' : 'text-white dark:text-[#2A1A22]'}`}
                            style={{ backgroundColor: activeMeta.color }}
                            aria-hidden="true"
                        >
                            <Icon name={activeMeta.icon} size={15} />
                        </span>
                        <p className="text-[13px] sm:text-sm text-foreground leading-snug text-pretty">
                            <span className="text-muted-foreground mr-1">{c.today}</span>
                            <span className="font-semibold">{copy.focus}</span>
                        </p>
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
                                    className={i <= energy ? '' : 'text-border-empty'}
                                    aria-hidden
                                />
                            ))}
                        </span>
                        <InfoTooltip
                            icon="info"
                            label={c.moreInfo}
                            className="size-7 sm:size-8 border border-border-separator bg-card text-foreground"
                        >
                            <div className="flex flex-col gap-1.5">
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
    const { info, estimate, daysToPeriod, daysLate, flags, answers, hasHistory, loading } = overview;
    const { isGuest } = useGuest();
    if (loading) return <div className="rounded-[28px] bg-card h-48 animate-pulse" />;
    if (!hasHistory || !info || !estimate) {
        // Guests see the same card filled with a sample cycle (day 16, luteal), labelled in the page header.
        if (isGuest) {
            return (
                <CycleSummary
                    lang={lang} cycleDay={16} cycleLength={28} periodLength={5} ovulationDay={14}
                    phase="Luteal" tone="luteal" possible periodText={`~13 ${c.d}`}
                    confidence={`${text.confidence} ${text.confidenceLevels.low.toLowerCase()} · ${c.range(29, 41)}`}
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
            {(late || flags.includes('noPeriod90') || (inFertile && !hormonal && answers.goal === 'fertility')) && (
                <div className="flex flex-col gap-2 text-sm">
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
