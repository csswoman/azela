'use client';

import Link from 'next/link';
import React, { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '@/i18n/LanguageContext';
import { supabase } from '@/lib/supabase';
import { Icon } from '@/components/ui/Icon';
import { card, linkBtn, softBtn } from '@/components/ui/classes';
import { addDays, toISODate, type PeriodInput } from '@/lib/cycle/cycleEngine';
import { lastPeriodBleedingSummary, type BleedingSign, type FlowLevel } from '@/lib/cycle/bleeding';
import { effectiveRange, formatRange, markerInfo, markerStatus } from '@/lib/pmos/metrics';
import {
    MIN_CYCLES_PER_YEAR, NO_PERIOD_DAYS, NORMAL_CYCLE_MAX, NORMAL_CYCLE_MIN, PROLONGED_BLEEDING_DAYS, type CycleFlag,
} from '@/lib/cycle/cycleAnalysis';
import type { LabResult } from '@/hooks/useLabResults';
import { daysText, fmtDay, fmtNum, IconDisc, sub, title } from './shared';

const copy = {
    es: {
        days: 'días',
        notEnough: 'Registra al menos dos reglas para ver tus ciclos.',
        flagsTitle: 'Para comentar en tu consulta',
        flagsBody: 'Son patrones de tu registro según guías sobre ciclo menstrual (SOMP 2023 y FIGO). No son un diagnóstico.',
        addQuestions: 'Añadir a mis preguntas', adding: 'Añadiendo…', added: 'Añadido a tus preguntas',
        viewVisit: (n: number) => `Ver en Consulta (${n})`,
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
        peakFlowLabel: 'Máximo',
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
        days: 'days',
        notEnough: 'Log at least two periods to see your cycles.',
        flagsTitle: 'Worth raising at your appointment',
        flagsBody: 'These are patterns in your log based on menstrual cycle guidelines (PMOS 2023 and FIGO). They are not a diagnosis.',
        addQuestions: 'Add to my questions', adding: 'Adding…', added: 'Added to your questions',
        viewVisit: (n: number) => `View in Visit (${n})`,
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

const FERRITIN_HREF = '/pmos?tab=labs&marker=ferritin';

/** Patterns worth raising at an appointment. They describe the log, they are not a diagnosis. */
export const ConsultCard: React.FC<{
    flags: CycleFlag[];
    /** Recent cycle lengths behind the flags, oldest first. */
    lengths: number[];
    periods: PeriodInput[];
    /** Called after the flags are saved to doctor_questions. */
    onQuestionsAdded: () => void;
    className?: string;
}> = ({ flags, lengths, periods, onQuestionsAdded, className = '' }) => {
    const { language } = useLanguage();
    const lang = language === 'es' ? 'es' : 'en';
    const es = lang === 'es';
    const c = copy[lang];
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
            onQuestionsAdded();
        } catch {
            setQuestions('error');
        }
    };

    const yearAgo = toISODate(addDays(new Date(), -365));
    const inYear = new Set(periods.map((p) => p.start_date.slice(0, 10)).filter((d) => d > yearAgo)).size;
    /** Flags that can be drawn: one dot per cycle, one drop per expected period. */
    const drawing = (f: CycleFlag): { marks: React.ReactNode; strong: string; rest: string } | null => {
        if (f === 'longCycles' || f === 'shortCycles') {
            const off = (n: number) => (f === 'longCycles' ? n > NORMAL_CYCLE_MAX : n < NORMAL_CYCLE_MIN);
            return {
                marks: lengths.map((n, i) => <i key={i} className={`size-4 rounded-full ${off(n) ? 'bg-durazno' : 'bg-card'}`} />),
                strong: es ? `${lengths.filter(off).length} de ${lengths.length} ciclos` : `${lengths.filter(off).length} of ${lengths.length} cycles`,
                rest: f === 'longCycles' ? (es ? `duraron más de ${NORMAL_CYCLE_MAX} días` : `lasted more than ${NORMAL_CYCLE_MAX} days`) : es ? `duraron menos de ${NORMAL_CYCLE_MIN} días` : `lasted less than ${NORMAL_CYCLE_MIN} days`,
            };
        }
        if (f === 'fewPeriodsYear') return {
            marks: Array.from({ length: MIN_CYCLES_PER_YEAR }, (_, i) => <Icon key={i} name="water_drop" weight={i < inYear ? 'fill' : 'regular'} size={18} className={`min-w-0 !shrink text-durazno-ink ${i < inYear ? '' : 'opacity-45'}`} />),
            strong: es ? `${inYear} ${inYear === 1 ? 'regla' : 'reglas'} en un año` : `${inYear} ${inYear === 1 ? 'period' : 'periods'} in a year`,
            rest: es ? `lo esperado son ${MIN_CYCLES_PER_YEAR} o más` : `${MIN_CYCLES_PER_YEAR} or more are expected`,
        };
        return null;
    };
    const drawn = flags.flatMap((f) => { const d = drawing(f); return d ? [{ f, ...d }] : []; });
    const written = flags.filter((f) => !drawing(f));

    return (
        <section className={`${card} flex min-w-0 flex-col gap-3 ${className}`} aria-labelledby="cycle-consult-title">
            <div className="flex items-center gap-3">
                <IconDisc tone="durazno" icon="stethoscope" />
                <h2 id="cycle-consult-title" className={title}>{c.flagsTitle}</h2>
            </div>
            {drawn.length > 0 && (
                <ul className={`grid gap-2 ${drawn.length > 1 ? 'grid-cols-2' : ''}`}>
                    {drawn.map((d) => (
                        <li key={d.f} className="flex min-w-0 flex-col rounded-[20px] bg-durazno-soft p-3 text-[13px] leading-tight text-muted-foreground">
                            <span aria-hidden="true" className="mb-2 flex h-6 items-center gap-1">{d.marks}</span>
                            <b className="text-[17px] font-semibold tracking-tight text-foreground tabular-nums">{d.strong}</b>
                            {d.rest}
                        </li>
                    ))}
                </ul>
            )}
            {written.length > 0 && (
                <ul className="flex flex-col gap-2">
                    {written.map((f) => (
                        <li key={f} className="flex items-start gap-3 rounded-[20px] bg-durazno-soft p-4 text-sm leading-relaxed text-foreground">
                            <Icon name={FLAG_ICONS[f]} size={20} className="mt-0.5 shrink-0 text-durazno-ink" />
                            <div className="min-w-0">
                                {c.flags[f]}
                                {(f === 'longBleeding' || f === 'heavyBleeding') && <Link href={FERRITIN_HREF} className={`${linkBtn} -mb-2`}>{c.registerFerritin}<Icon name="chevron_right" size={15} /></Link>}
                            </div>
                        </li>
                    ))}
                </ul>
            )}
            <p className={sub}>{c.flagsBody}</p>
            <div className="mt-auto flex flex-wrap items-center gap-x-4">
                <button type="button" onClick={addToQuestions} disabled={questions === 'saving' || questions === 'done'} className={softBtn}>
                    <Icon name={questions === 'done' ? 'check' : 'note_add'} size={18} />
                    {questions === 'saving' ? c.adding : questions === 'done' ? c.added : c.addQuestions}
                </button>
                {(questions === 'done' || (pendingQuestionsCount ?? 0) > 0) && (
                    <Link href="/visit" className={linkBtn}>{c.viewVisit(pendingQuestionsCount ?? flags.length)}<Icon name="chevron_right" size={16} /></Link>
                )}
                {questions === 'error' && <p role="alert" className="text-sm font-medium text-destructive">{c.addError}</p>}
            </div>
        </section>
    );
};

const Reading: React.FC<{ soft: string; icon: string; ink: string; name: string; children: React.ReactNode }> = ({ soft, icon, ink, name, children }) => (
    <div className={`flex min-w-0 gap-3 rounded-[20px] p-4 ${soft}`}>
        <span aria-hidden="true" className={`grid size-11 shrink-0 place-items-center rounded-full bg-card ${ink}`}><Icon name={icon} size={22} /></span>
        <div className="min-w-0 text-sm text-muted-foreground"><h3>{name}</h3>{children}</div>
    </div>
);

/** Last bleeding next to the latest ferritin. */
export const IronCard: React.FC<{ periods: PeriodInput[]; signs: BleedingSign[]; ferritin: LabResult | null; className?: string }> = ({ periods, signs, ferritin, className = '' }) => {
    const { language } = useLanguage();
    const lang = language === 'es' ? 'es' : 'en';
    const c = copy[lang];
    const bleed = useMemo(() => lastPeriodBleedingSummary(periods, signs), [periods, signs]);
    const meta = markerInfo('ferritin');
    const limits = ferritin && { low: ferritin.ref_low, high: ferritin.ref_high };
    const range = limits && effectiveRange(meta, limits);
    const rangeText = range && formatRange(range.low, range.high, meta.unit, lang);
    const status = ferritin && limits ? markerStatus(meta, ferritin.value, limits) : 'none';
    const big = 'text-xl font-semibold leading-tight tracking-tight text-foreground tabular-nums';
    return (
        <section className={`${card} flex min-w-0 flex-col gap-3 ${className}`} aria-labelledby="cycle-iron-title">
            <div className="flex flex-wrap items-center justify-between gap-x-3">
                <h2 id="cycle-iron-title" className={title}>{c.ironBleedingTitle}</h2>
                <Link href={FERRITIN_HREF} className={linkBtn}>{c.registerFerritin}<Icon name="chevron_right" size={16} /></Link>
            </div>
            <div className="grid flex-1 gap-2 sm:grid-cols-2">
                <Reading soft="bg-rosa-soft" ink="text-vino" icon="water_drop" name={c.lastPeriodBleed}>
                    {bleed ? (
                        <>
                            <p className={big}>{bleed.days !== null ? daysText(bleed.days, lang) : c.ongoingPeriod}</p>
                            <p>{fmtDay(bleed.startDate, lang)}. {bleed.peakFlow ? `${c.peakFlowLabel} ${c.flow[bleed.peakFlow].toLowerCase()}${bleed.hasClots ? ` ${c.clotsLabel}` : ''}` : c.noFlowLogged}</p>
                            {bleed.heavyDays > 0 && <p className="font-semibold text-vino">{c.heavyDaysCount(bleed.heavyDays)}</p>}
                        </>
                    ) : <p>{c.notEnough}</p>}
                </Reading>
                <Reading soft={status === 'low' || status === 'high' ? 'bg-durazno-soft' : 'bg-secondary'} ink={status === 'ok' ? 'text-verde-ink' : 'text-durazno-ink'} icon="science" name={c.latestFerritin}>
                    {ferritin ? (
                        <>
                            <p className={big}>{fmtNum(ferritin.value, lang)} <span className="text-sm font-medium tracking-normal text-muted-foreground">{meta.unit}</span></p>
                            {status !== 'none' && <p className={`font-semibold ${status === 'ok' ? 'text-verde-ink' : 'text-durazno-ink'}`}>{c.ferritinStatus[status]}</p>}
                            <p>{fmtDay(ferritin.date, lang)}{rangeText && `. ${c.typicalRange(rangeText)}`}</p>
                        </>
                    ) : <p>{c.noFerritinYet}</p>}
                </Reading>
            </div>
        </section>
    );
};
