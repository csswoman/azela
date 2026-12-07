import Link from 'next/link';
import type { Pregnancy } from '@/lib/cycle/pregnancy';
import React, { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '@/i18n/LanguageContext';
import { supabase } from '@/lib/supabase';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import type { PeriodInput } from '@/lib/cycle/cycleEngine';
import { lastPeriodBleedingSummary, type BleedingSign, type FlowLevel } from '@/lib/cycle/bleeding';
import { useLabResults } from '@/hooks/useLabResults';
import { effectiveRange, formatRange, markerInfo, markerStatus } from '@/lib/pmos/metrics';
import {
    analyzeCycles, cycleHealthFlags, MAX_REGULAR_DIFFERENCE, MIN_CYCLES_PER_YEAR, NO_PERIOD_DAYS, NORMAL_CYCLE_MAX,
    NORMAL_CYCLE_MIN, NORMAL_PERIOD_MAX, NORMAL_PERIOD_MIN, PROLONGED_BLEEDING_DAYS,
    type CycleFlag, type Rating,
} from '@/lib/cycle/cycleAnalysis';

const copy = {
    es: {
        title: 'Análisis',
        lastCycle: 'Último ciclo', lastPeriod: 'Última regla',
        days: 'días',
        cycleLength: 'Duración del ciclo', periodLength: 'Duración de la regla',
        normal: 'Dentro del rango típico', abnormal: 'Fuera del rango típico', avg: 'PROM.',
        summary: (mean: number, n: number) => `Tus ciclos promediaron ${mean} días en los últimos ${n}.`,
        summaryAbnormal: ' Es un patrón poco común; si continúa, coméntalo con tu profesional de salud.',
        variation: 'Variación entre los 2 últimos ciclos',
        periodSummary: (mean: number, n: number) => `Tus reglas promediaron ${mean} días en las últimas ${n}.`,
        noPeriodEnd: 'Marca el último día de cada regla para ver cuánto dura.',
        aboutCycle: 'Sobre la duración del ciclo',
        aboutCycleBody: [
            'Tu ciclo se cuenta desde el primer día de una regla hasta el primer día de la siguiente.',
            `Un ciclo de ${NORMAL_CYCLE_MIN} a ${NORMAL_CYCLE_MAX} días es típico. Una diferencia de hasta ${MAX_REGULAR_DIFFERENCE} días entre tu ciclo más corto y el más largo sigue siendo regular.`,
            'Cuantos más ciclos registres, más precisa será tu media.',
        ],
        aboutPeriod: 'Sobre la duración de la regla',
        aboutPeriodBody: [`Una regla dura normalmente entre ${NORMAL_PERIOD_MIN} y ${NORMAL_PERIOD_MAX} días.`],
        notEnough: 'Registra al menos dos reglas para ver tus ciclos.',
        flagsTitle: 'Para comentar en tu consulta',
        flagsBody: 'Son patrones de tu registro según guías sobre ciclo menstrual (SOMP 2023 y FIGO). No son un diagnóstico.',
        addQuestions: 'Añadir a mis preguntas', adding: 'Añadiendo…', added: 'Añadido a tus preguntas',
        viewVisit: (n: number) => `Ver en Mi consulta (${n})`,
        addError: 'No se pudieron guardar las preguntas.',
        registerFerritin: 'Registrar ferritina',
        ironBleedingTitle: 'Hierro y sangrado',
        lastPeriodBleed: 'Sangrado del último periodo',
        latestFerritin: 'Última ferritina',
        ongoingPeriod: 'En curso',
        heavyDaysCount: (n: number) => `${n} ${n === 1 ? 'día muy abundante' : 'días muy abundantes'}`,
        noFlowLogged: 'Sin intensidad registrada',
        noFerritinYet: 'Aún no has registrado ferritina.',
        typicalRange: (r: string) => `Rango típico: ${r}`,
        ferritinStatus: {
            ok: 'Dentro del rango típico',
            low: 'Por debajo del rango típico',
            high: 'Por encima del rango típico',
            none: 'Sin rango de referencia',
        },
        flow: { light: 'Ligero', medium: 'Medio', heavy: 'Abundante', very_heavy: 'Muy abundante' } as Record<FlowLevel, string>,
        clotsLabel: 'con coágulos',
        peakFlowLabel: 'Máx.',
        flags: {
            noPeriod90: `Llevas más de ${NO_PERIOD_DAYS} días sin registrar una regla. Si no es un olvido de registro, conviene revisarlo: las pausas largas sin sangrado pueden necesitar tratamiento para proteger el endometrio.`,
            longCycles: `Varios de tus ciclos recientes duraron más de ${NORMAL_CYCLE_MAX} días.`,
            shortCycles: `Varios de tus ciclos recientes duraron menos de ${NORMAL_CYCLE_MIN} días.`,
            fewPeriodsYear: `Tuviste menos de ${MIN_CYCLES_PER_YEAR} reglas en el último año.`,
            longBleeding: `Tus últimas reglas duraron más de ${PROLONGED_BLEEDING_DAYS} días. Si además son abundantes, vale la pena revisar tu hierro.`,
            heavyBleeding: 'En una de tus últimas reglas anotaste 2 o más días de sangrado muy abundante (o abundante con coágulos). Conviene comentarlo y revisar tu hierro.',
            heavyAfterGap: 'Tuviste una regla abundante después de 90 días o más sin sangrado. Conviene comentarlo en consulta.',
            severePain: 'En varias de tus últimas reglas anotaste dolor de 7/10 o más. Un dolor que te frena no es algo que tengas que aguantar: coméntalo, puede tener tratamiento y a veces indica endometriosis.',
        } as Record<CycleFlag, string>,
    },
    en: {
        title: 'Analysis',
        lastCycle: 'Last cycle', lastPeriod: 'Last period',
        days: 'days',
        cycleLength: 'Cycle length', periodLength: 'Period length',
        normal: 'Within the typical range', abnormal: 'Outside the typical range', avg: 'AVG',
        summary: (mean: number, n: number) => `Your cycles averaged ${mean} days over the last ${n}.`,
        summaryAbnormal: ' This is an uncommon pattern; if it continues, mention it to your healthcare professional.',
        variation: 'Change between the last 2 cycles',
        periodSummary: (mean: number, n: number) => `Your periods averaged ${mean} days over the last ${n}.`,
        noPeriodEnd: 'Mark the last day of each period to see how long it lasts.',
        aboutCycle: 'About cycle length',
        aboutCycleBody: [
            'Your cycle is counted from the first day of one period to the first day of the next.',
            `A cycle of ${NORMAL_CYCLE_MIN} to ${NORMAL_CYCLE_MAX} days is typical. A difference of up to ${MAX_REGULAR_DIFFERENCE} days between your shortest and longest cycle is still regular.`,
            'The more cycles you log, the more accurate your average will be.',
        ],
        aboutPeriod: 'About period length',
        aboutPeriodBody: [`A period usually lasts between ${NORMAL_PERIOD_MIN} and ${NORMAL_PERIOD_MAX} days.`],
        notEnough: 'Log at least two periods to see your cycles.',
        flagsTitle: 'Worth raising at your appointment',
        flagsBody: 'These are patterns in your log based on menstrual cycle guidelines (PMOS 2023 and FIGO). They are not a diagnosis.',
        addQuestions: 'Add to my questions', adding: 'Adding…', added: 'Added to your questions',
        viewVisit: (n: number) => `View in My visit (${n})`,
        addError: 'Could not save the questions.',
        registerFerritin: 'Log ferritin',
        ironBleedingTitle: 'Iron & bleeding',
        lastPeriodBleed: 'Last period bleeding',
        latestFerritin: 'Latest ferritin',
        ongoingPeriod: 'Ongoing',
        heavyDaysCount: (n: number) => `${n} very heavy ${n === 1 ? 'day' : 'days'}`,
        noFlowLogged: 'No flow intensity logged',
        noFerritinYet: 'No ferritin logged yet.',
        typicalRange: (r: string) => `Typical range: ${r}`,
        ferritinStatus: {
            ok: 'Within typical range',
            low: 'Below typical range',
            high: 'Above typical range',
            none: 'No reference range',
        },
        flow: { light: 'Light', medium: 'Medium', heavy: 'Heavy', very_heavy: 'Very heavy' } as Record<FlowLevel, string>,
        clotsLabel: 'with clots',
        peakFlowLabel: 'Peak',
        flags: {
            noPeriod90: `It has been more than ${NO_PERIOD_DAYS} days since you logged a period. If that is not a missed entry, get it checked: long gaps without bleeding may need treatment to protect the uterine lining.`,
            longCycles: `Several of your recent cycles lasted more than ${NORMAL_CYCLE_MAX} days.`,
            shortCycles: `Several of your recent cycles lasted less than ${NORMAL_CYCLE_MIN} days.`,
            fewPeriodsYear: `You had fewer than ${MIN_CYCLES_PER_YEAR} periods in the last year.`,
            longBleeding: `Your last periods lasted more than ${PROLONGED_BLEEDING_DAYS} days. If they are also heavy, it is worth checking your iron.`,
            heavyBleeding: 'In one of your recent periods you logged 2 or more days of very heavy bleeding (or heavy with clots). Worth mentioning, and worth checking your iron.',
            heavyAfterGap: 'You had a heavy period after 90 days or more without bleeding. Worth mentioning at your appointment.',
            severePain: 'In several of your recent periods you logged pain of 7/10 or more. Pain that stops you is not something you have to put up with: mention it, it can be treated and sometimes points to endometriosis.',
        } as Record<CycleFlag, string>,
    },
};

const FLAG_ICONS: Record<CycleFlag, string> = {
    noPeriod90: 'hourglass_empty',
    longCycles: 'history',
    shortCycles: 'history',
    fewPeriodsYear: 'event_upcoming',
    longBleeding: 'water_drop',
    heavyBleeding: 'water_drop',
    heavyAfterGap: 'water_drop',
    severePain: 'bolt',
};

const RatingBadge: React.FC<{ rating: Rating; label: string }> = ({ rating, label }) => (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold ${rating === 'normal' ? 'bg-verde-soft text-verde-ink' : 'bg-durazno-soft text-durazno-ink'}`}>
        <Icon name={rating === 'normal' ? 'check_circle' : 'info'} size={18} />
        {label}
    </span>
);

const Bars: React.FC<{ values: number[]; mean: number; avgLabel: string; color: string; unit: string }> = ({ values, mean, avgLabel, color, unit }) => {
    const top = Math.max(...values, 1);
    return (
        <div className="pt-5">
            <div className="relative h-40">
                <div
                    aria-hidden
                    className="absolute inset-x-0 z-10 border-t border-dashed border-foreground/25 pointer-events-none"
                    style={{ bottom: `${(mean / top) * 100}%` }}
                >
                    <span className="absolute right-0 -top-5 text-xs font-semibold text-text-tertiary">{avgLabel}</span>
                </div>
                <ul className="flex h-full items-end gap-2 sm:gap-3">
                    {values.map((v, i) => (
                        <li key={i} className="flex h-full flex-1 items-end" aria-label={`${v} ${unit}`}>
                            <span
                                className={`block w-full origin-bottom rounded-2xl animate-bar-grow ${color}`}
                                style={{ height: `${Math.max((v / top) * 100, 8)}%`, animationDelay: `${i * 40}ms` }}
                            />
                        </li>
                    ))}
                </ul>
            </div>
            <div aria-hidden className="mt-3 flex gap-2 sm:gap-3">
                {values.map((v, i) => (
                    <span key={i} className="flex-1 text-center text-sm font-semibold tabular-nums text-foreground">{v}</span>
                ))}
            </div>
        </div>
    );
};

interface Props {
    periods: PeriodInput[];
    /** Per-day flow log, used for the heavy-bleeding flags. */
    signs?: BleedingSign[];
    /** Pregnancy intervals, left out of the cycle statistics. */
    pregnancies?: Pregnancy[];
    /** Long gaps have a known cause (breastfeeding, contraception, menopause): skip the gap alerts. */
    expectsLongGaps?: boolean;
    /** Card shown next to the health flags (e.g. the premenstrual pattern). */
    aside?: React.ReactNode;
    /** Called after flags are successfully saved to doctor_questions. */
    onQuestionsAdded?: () => void;
}

const GAP_FLAGS: CycleFlag[] = ['noPeriod90', 'fewPeriodsYear', 'longCycles'];
const FERRITIN_HREF = '/pmos?tab=labs&marker=ferritin';
const fmtIsoDate = (iso: string, lang: 'es' | 'en') => {
    const [y, m, d] = iso.slice(0, 10).split('-');
    return lang === 'es' ? `${d}/${m}/${y}` : `${m}/${d}/${y}`;
};

export const CycleAnalysisCard: React.FC<Props> = ({ periods, signs = [], pregnancies = [], expectsLongGaps = false, aside, onQuestionsAdded }) => {
    const { language } = useLanguage();
    const lang = language === 'es' ? 'es' : 'en';
    const c = copy[lang];
    const { results: labResults } = useLabResults();
    const latestFerritin = useMemo(() => labResults.filter((r) => r.marker === 'ferritin').at(-1) ?? null, [labResults]);
    const ferritinMeta = markerInfo('ferritin');
    // Re-render every minute so day-based flags update when the day changes.
    const [now, setNow] = useState(() => new Date());
    useEffect(() => {
        const id = setInterval(() => setNow(new Date()), 60_000);
        return () => clearInterval(id);
    }, []);
    const a = useMemo(() => analyzeCycles(periods, now, pregnancies), [periods, now, pregnancies]);
    const flags = useMemo(
        () => cycleHealthFlags(periods, now, signs, pregnancies).filter((f) => !expectsLongGaps || !GAP_FLAGS.includes(f)),
        [periods, now, signs, pregnancies, expectsLongGaps],
    );
    const hasBleedingFlag = flags.includes('longBleeding') || flags.includes('heavyBleeding');
    const bleedSummary = useMemo(() => lastPeriodBleedingSummary(periods, signs), [periods, signs]);
    const [questions, setQuestions] = useState<'idle' | 'saving' | 'done' | 'error'>('idle');
    const [pendingQuestionsCount, setPendingQuestionsCount] = useState<number | null>(null);

    useEffect(() => {
        let active = true;
        const loadCount = async () => {
            try {
                const { data: { session } } = await supabase.auth.getSession();
                const uid = session?.user?.id;
                if (!uid || !active) return;
                const { count } = await supabase
                    .from('doctor_questions')
                    .select('id', { count: 'exact', head: true })
                    .eq('user_id', uid)
                    .eq('done', false);
                if (active && typeof count === 'number') setPendingQuestionsCount(count);
            } catch {
                // Ignore count fetch failures
            }
        };
        void loadCount();
        const onChanged = () => { void loadCount(); };
        window.addEventListener('doctor-questions:changed', onChanged);
        return () => {
            active = false;
            window.removeEventListener('doctor-questions:changed', onChanged);
        };
    }, []);

    // Copies the flags into the doctor questions list, skipping any already there.
    const addToQuestions = async () => {
        setQuestions('saving');
        try {
            const { data: { session } } = await supabase.auth.getSession();
            const uid = session?.user?.id;
            if (!uid) throw new Error('no user');
            const { data: existing, error: readErr } = await supabase.from('doctor_questions').select('question').eq('user_id', uid);
            if (readErr) throw readErr;
            const have = new Set((existing ?? []).map((q: { question: string }) => q.question));
            const rows = flags
                .map((f) => c.flags[f])
                .filter((q) => !have.has(q))
                .map((question) => ({ user_id: uid, question: question.slice(0, 500) }));
            if (rows.length) {
                const { error } = await supabase.from('doctor_questions').insert(rows);
                if (error) throw error;
            }
            const { count } = await supabase
                .from('doctor_questions')
                .select('id', { count: 'exact', head: true })
                .eq('user_id', uid)
                .eq('done', false);
            if (typeof count === 'number') setPendingQuestionsCount(count);
            setQuestions('done');
            window.dispatchEvent(new Event('doctor-questions:changed'));
            onQuestionsAdded?.();
        } catch {
            setQuestions('error');
        }
    };

    const fmtVariation = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)} ${c.days}`;

    return (
        <section className="flex flex-col gap-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-1">
                <h2 className="text-foreground text-2xl font-semibold tracking-tight">{c.title}</h2>
                {a.lastCycle && (
                    <p className="text-sm text-muted-foreground">
                        {c.lastCycle}: <strong className="font-semibold text-foreground">{a.lastCycle} {c.days}</strong>
                        {a.lastPeriodLength && <> · {c.lastPeriod}: <strong className="font-semibold text-foreground">{a.lastPeriodLength} {c.days}</strong></>}
                    </p>
                )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Cycle length */}
                <div className="bg-card rounded-card p-5 sm:p-7 flex flex-col gap-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                            <h3 className="font-semibold tracking-tight text-foreground text-lg">{c.cycleLength}</h3>
                            <InfoTooltip label={c.aboutCycle}>
                                {c.aboutCycleBody.map((p, i) => <p key={i}>{p}</p>)}
                            </InfoTooltip>
                        </div>
                        {a.cycles.length > 0 && <RatingBadge rating={a.cycleRating} label={a.cycleRating === 'normal' ? c.normal : c.abnormal} />}
                    </div>

                    {a.cycles.length === 0 ? (
                        <p className="text-sm text-muted-foreground py-4">{c.notEnough}</p>
                    ) : (
                        <>
                            <p className="text-foreground text-[46px] leading-none font-semibold tracking-[-0.03em] tabular-nums">
                                {a.min === a.max ? a.min : `${a.min}–${a.max}`}
                                <span className="ml-0.5 text-base font-medium tracking-normal text-muted-foreground">{c.days}</span>
                            </p>
                            <Bars values={a.cycles} mean={a.mean} avgLabel={c.avg} color="bg-rosa/50" unit={c.days} />
                            <p className="text-[15px] text-muted-foreground leading-relaxed">
                                {c.summary(a.mean, a.cycles.length)}{a.cycleRating === 'abnormal' && c.summaryAbnormal}
                            </p>
                            {a.variation !== null && (
                                <div className="flex items-center justify-between gap-3 border-t border-border-separator pt-3 text-[15px]">
                                    <span className="text-muted-foreground">{c.variation}</span>
                                    <span className="font-semibold tabular-nums text-foreground">{fmtVariation(a.variation)}</span>
                                </div>
                            )}
                        </>
                    )}
                </div>

                {/* Period length */}
                <div className="bg-card rounded-card p-5 sm:p-7 flex flex-col gap-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                            <h3 className="font-semibold tracking-tight text-foreground text-lg">{c.periodLength}</h3>
                            <InfoTooltip label={c.aboutPeriod}>
                                {c.aboutPeriodBody.map((p, i) => <p key={i}>{p}</p>)}
                            </InfoTooltip>
                        </div>
                        {a.periodLengths.length > 0 && <RatingBadge rating={a.periodRating} label={a.periodRating === 'normal' ? c.normal : c.abnormal} />}
                    </div>

                    {a.periodLengths.length === 0 ? (
                        <p className="text-sm text-muted-foreground py-4">{c.noPeriodEnd}</p>
                    ) : (
                        <>
                            <p className="text-foreground text-[46px] leading-none font-semibold tracking-[-0.03em] tabular-nums">
                                {a.lastPeriodLength}
                                <span className="ml-0.5 text-base font-medium tracking-normal text-muted-foreground">{c.days}</span>
                            </p>
                            <Bars values={a.periodLengths} mean={a.periodMean} avgLabel={c.avg} color="bg-vino/50" unit={c.days} />
                            <p className="text-[15px] text-muted-foreground leading-relaxed">
                                {c.periodSummary(a.periodMean, a.periodLengths.length)}
                            </p>
                        </>
                    )}
                </div>
            </div>

            {(flags.length > 0 || aside) && (
                <div className={`grid grid-cols-1 gap-4 ${flags.length > 0 && aside ? 'lg:grid-cols-[1.4fr_1fr]' : 'lg:grid-cols-2'}`}>
                    {flags.length > 0 && (
                        <div className="bg-durazno-soft rounded-card p-5 sm:p-7 flex flex-col gap-3">
                            <h3 className="font-semibold tracking-tight text-foreground text-lg flex items-center gap-2.5">
                                <Icon name="stethoscope" size={22} className="text-durazno-ink" />
                                {c.flagsTitle}
                            </h3>
                            <ul className="flex flex-col gap-2.5">
                                {flags.map((f) => (
                                    <li key={f} className="flex items-start gap-3 rounded-2xl bg-card px-4 py-3.5 text-[15px] leading-relaxed text-foreground">
                                        <Icon name={FLAG_ICONS[f]} size={20} className="mt-0.5 shrink-0 text-durazno" />
                                        <div className="flex flex-col items-start gap-1.5 min-w-0">
                                            <span>{c.flags[f]}</span>
                                            {(f === 'longBleeding' || f === 'heavyBleeding') && (
                                                <Link
                                                    href={FERRITIN_HREF}
                                                    className="inline-flex items-center gap-1 text-sm font-semibold text-vino underline underline-offset-4 hover:opacity-80"
                                                >
                                                    {c.registerFerritin}
                                                    <Icon name="arrow_forward" size={15} />
                                                </Link>
                                            )}
                                        </div>
                                    </li>
                                ))}
                            </ul>
                            <p className="text-sm text-muted-foreground leading-relaxed">{c.flagsBody}</p>
                            <div className="flex flex-wrap items-center gap-3">
                                <button
                                    type="button"
                                    onClick={addToQuestions}
                                    disabled={questions === 'saving' || questions === 'done'}
                                    className="inline-flex min-h-11 items-center gap-2 rounded-full bg-card px-5 text-[15px] font-semibold text-durazno-ink transition-opacity hover:opacity-90 disabled:cursor-default"
                                >
                                    <Icon name={questions === 'done' ? 'check' : 'note_add'} size={18} />
                                    {questions === 'saving' ? c.adding : questions === 'done' ? c.added : c.addQuestions}
                                </button>
                                {(questions === 'done' || (pendingQuestionsCount ?? 0) > 0) && (
                                    <Link
                                        href="/visit"
                                        className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold text-durazno-ink underline underline-offset-4 hover:opacity-80"
                                    >
                                        {c.viewVisit(pendingQuestionsCount ?? flags.length)}
                                        <Icon name="arrow_forward" size={16} />
                                    </Link>
                                )}
                                {questions === 'error' && <p role="alert" className="text-sm font-medium text-destructive">{c.addError}</p>}
                            </div>
                        </div>
                    )}
                    {aside}
                </div>
            )}

            {(hasBleedingFlag || latestFerritin !== null) && (
                <div className="bg-card rounded-card p-5 sm:p-7 flex flex-col gap-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                            <Icon name="water_drop" size={22} className="text-rosa" />
                            <h3 className="font-semibold tracking-tight text-foreground text-lg">{c.ironBleedingTitle}</h3>
                        </div>
                        {hasBleedingFlag && (
                            <Link
                                href={FERRITIN_HREF}
                                className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-rosa-soft px-4 text-sm font-semibold text-vino transition-opacity hover:opacity-85"
                            >
                                <Icon name="science" size={16} />
                                {c.registerFerritin}
                            </Link>
                        )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="rounded-2xl bg-secondary p-4 flex flex-col gap-1.5">
                            <span className="text-xs font-semibold uppercase tracking-wide text-text-tertiary">{c.lastPeriodBleed}</span>
                            {bleedSummary ? (
                                <>
                                    <p className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">
                                        {bleedSummary.days !== null ? `${bleedSummary.days} ${c.days}` : c.ongoingPeriod}
                                    </p>
                                    <p className="text-sm text-muted-foreground">
                                        {fmtIsoDate(bleedSummary.startDate, lang)}
                                        {bleedSummary.peakFlow
                                            ? ` · ${c.peakFlowLabel}: ${c.flow[bleedSummary.peakFlow]}${bleedSummary.hasClots ? ` (${c.clotsLabel})` : ''}`
                                            : ` · ${c.noFlowLogged}`}
                                    </p>
                                    {bleedSummary.heavyDays > 0 && (
                                        <p className="text-xs font-semibold text-vino">{c.heavyDaysCount(bleedSummary.heavyDays)}</p>
                                    )}
                                </>
                            ) : (
                                <p className="text-sm text-muted-foreground">{c.notEnough}</p>
                            )}
                        </div>
                        <div className="rounded-2xl bg-secondary p-4 flex flex-col gap-1.5">
                            <span className="text-xs font-semibold uppercase tracking-wide text-text-tertiary">{c.latestFerritin}</span>
                            {latestFerritin ? (() => {
                                const labRange = { low: latestFerritin.ref_low, high: latestFerritin.ref_high };
                                const range = effectiveRange(ferritinMeta, labRange);
                                const rangeText = formatRange(range.low, range.high, ferritinMeta.unit, lang);
                                const status = markerStatus(ferritinMeta, latestFerritin.value, labRange);
                                return (
                                    <>
                                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                                            <p className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">
                                                {Number(latestFerritin.value.toFixed(2))}{' '}
                                                <span className="text-sm font-medium text-muted-foreground">{ferritinMeta.unit}</span>
                                            </p>
                                            {status !== 'none' && (
                                                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${status === 'ok' ? 'bg-verde-soft text-verde-ink' : 'bg-durazno-soft text-durazno-ink'}`}>
                                                    {c.ferritinStatus[status]}
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-sm text-muted-foreground">
                                            {fmtIsoDate(latestFerritin.date, lang)}
                                            {rangeText ? ` · ${c.typicalRange(rangeText)}` : ''}
                                        </p>
                                    </>
                                );
                            })() : (
                                <>
                                    <p className="text-sm text-muted-foreground">{c.noFerritinYet}</p>
                                    <Link
                                        href={FERRITIN_HREF}
                                        className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-vino underline underline-offset-4 hover:opacity-80"
                                    >
                                        {c.registerFerritin}
                                        <Icon name="arrow_forward" size={15} />
                                    </Link>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
};

export default CycleAnalysisCard;
