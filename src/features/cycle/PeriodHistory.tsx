import { CYCLE_CHANGED_EVENT, RECORDS_REFRESH_EVENT } from '@/lib/sync/recordEvents';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '@/lib/supabase';
import { useLanguage } from '@/i18n/LanguageContext';
import { usesHormonalContraception, expectsLongGaps, cycleProfile } from '@/features/setup/onboarding';
import { useOnboardingAnswers } from '@/hooks/useOnboardingAnswers';
import { CycleAnalysisCard } from './CycleAnalysisCard';
import { CycleOverlayCard } from './CycleOverlayCard';
import LastCycleSummaryCard from './LastCycleSummaryCard';
import { ReliefLibraryCard } from './PainReliefCard';
import { MenstrualPrepCard } from './MenstrualPrepCard';
import { LifeEventsCard } from './LifeEventsCard';
import { EmotionalWellbeingCard } from './EmotionalWellbeingCard';
import { MenstrualProductsCard } from './MenstrualProductsCard';
import { PerimenopauseCard } from './PerimenopauseCard';
import PremenstrualPatternCard from './PremenstrualPatternCard';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { PeriodDayCalendar, type CalendarMode } from '@/components/PeriodDayCalendar';
import {
    addDays, daysBetween, estimateCycle, explainConfidence, formatCycleSequence, groupDaysIntoPeriods, parseLocalDate, projectCycles, toISODate,
} from '@/lib/cycle/cycleEngine';
import { NORMAL_CYCLE_MAX, NORMAL_CYCLE_MIN } from '@/lib/cycle/cycleAnalysis';
import { detectTemperatureShift, readingsInCycle } from '@/lib/cycle/fertilitySigns';
import { useCycleSigns } from '@/hooks/useCycleSigns';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { usePregnancies } from '@/hooks/usePregnancies';
import { predictionsPaused } from '@/lib/cycle/pregnancy';
import { FlowQuickEditor } from './components/FlowQuickEditor';
import { isUncertainBleeding, periodBleedingDays, withUncertainBleeding } from '@/lib/cycle/bleeding';

/** Rows shown in "Tus ciclos" before "see all". */
const ROWS_COLLAPSED = 7;
const SIGNS_FROM = toISODate(addDays(new Date(), -400));

interface Period {
    id: string;
    start_date: string;
    end_date: string | null;
}

const outOfRange = (days: number) => days < NORMAL_CYCLE_MIN || days > NORMAL_CYCLE_MAX;

/** Inclusive bleeding days of a period (a single-day period is saved without an end date). */
const periodLength = (p: Period) => (p.end_date ? daysBetween(parseLocalDate(p.start_date), parseLocalDate(p.end_date)) + 1 : 1);

type CycleTab = 'calendar' | 'history' | 'relief';
const CYCLE_TABS: { id: CycleTab; icon: string; es: string; en: string; shortEs: string; shortEn: string }[] = [
    { id: 'calendar', icon: 'calendar_today', es: 'Calendario', en: 'Calendar', shortEs: 'Calendario', shortEn: 'Calendar' },
    { id: 'history', icon: 'history', es: 'Mis ciclos', en: 'My cycles', shortEs: 'Mis ciclos', shortEn: 'My cycles' },
    { id: 'relief', icon: 'favorite', es: 'Alivio y preparación', en: 'Relief & preparation', shortEs: 'Alivio', shortEn: 'Relief' },
];

const PeriodHistory: React.FC = () => {
    const { language, t } = useLanguage();
    const locale = language === 'es' ? 'es' : 'en';
    const es = locale === 'es';
    const [rawPeriods, setPeriods] = useState<Period[]>([]);
    const [pendingDelete, setPendingDelete] = useState<Period | null>(null);
    const pendingRef = useRef<{ period: Period; timer: ReturnType<typeof setTimeout> } | null>(null);
    const [confirmId, setConfirmId] = useState<string | null>(null);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const listRef = useRef<HTMLElement | null>(null);
    // A period waiting for its undo window to close is hidden everywhere.
    const periods = useMemo(() => rawPeriods.filter((p) => p.id !== pendingDelete?.id), [rawPeriods, pendingDelete]);
    const [configLength, setConfigLength] = useState<number | null>(null);
    const [selectedDays, setSelectedDays] = useState<string[]>([]);
    const [saving, setSaving] = useState(false);
    const [loadingPeriods, setLoadingPeriods] = useState(true);
    const [editingPeriod, setEditingPeriod] = useState<{ id: string; start: string; end: string } | null>(null);
    const [savingEdit, setSavingEdit] = useState(false);
    const [signFeedback, setSignFeedback] = useState<string | null>(null);
    const { hidePredictions, update: updateDisplayPrefs } = useDisplayPrefs();
    const answers = useOnboardingAnswers();
    const [doctorQuestionsToast, setDoctorQuestionsToast] = useState(false);
    useEffect(() => {
        if (!doctorQuestionsToast) return;
        const id = setTimeout(() => setDoctorQuestionsToast(false), 5000);
        return () => clearTimeout(id);
    }, [doctorQuestionsToast]);

    const [tab, setTab] = useState<CycleTab>('calendar');
    // ?tab=history opens a tab directly; #pain-relief is the older link to the relief cards.
    useEffect(() => {
        const requested = new URLSearchParams(window.location.search).get('tab');
        if (window.location.hash === '#pain-relief') setTab('relief');
        else if (CYCLE_TABS.some((x) => x.id === requested)) setTab(requested as CycleTab);
    }, []);
    const selectTab = (next: CycleTab) => {
        setTab(next);
        const url = new URL(window.location.href);
        url.searchParams.set('tab', next);
        url.hash = '';
        window.history.replaceState(window.history.state, '', url);
    };
    const onTabKey = (e: React.KeyboardEvent) => {
        const i = CYCLE_TABS.findIndex((x) => x.id === tab);
        const last = CYCLE_TABS.length - 1;
        const to = { ArrowRight: i === last ? 0 : i + 1, ArrowLeft: i === 0 ? last : i - 1, Home: 0, End: last }[e.key];
        if (to == null) return;
        e.preventDefault();
        selectTab(CYCLE_TABS[to].id);
        document.getElementById(`cycle-tab-${CYCLE_TABS[to].id}`)?.focus();
    };
    const [calendarMode, setCalendarMode] = useState<CalendarMode>('period');
    const { signs, signFor, saveSign, error: signsError } = useCycleSigns(SIGNS_FROM);
    const [flowDay, setFlowDay] = useState<string | null>(null);
    const [yearFilter, setYearFilter] = useState<number | 'all'>('all');
    const [showAll, setShowAll] = useState(false);
    const [openId, setOpenId] = useState<string | null>(null);
    const flowByDay = useMemo(() => {
        const out: Record<string, NonNullable<(typeof signs)[number]['flow']>> = {};
        for (const s of signs) if (s.flow) out[s.date] = s.flow;
        return out;
    }, [signs]);
    const spottingDays = useMemo(() => signs.filter((s) => s.spotting).map((s) => s.date), [signs]);
    const uncertainDays = useMemo(() => signs.filter((s) => isUncertainBleeding(s)).map((s) => s.date), [signs]);
    const sexDays = useMemo(() => signs.filter((s) => s.sexCount > 0).map((s) => s.date), [signs]);

    const toggleMarker = async (iso: string) => {
        const s = signFor(iso);
        let ok = false;
        if (calendarMode === 'spotting') {
            ok = await saveSign({ ...s, spotting: !s.spotting });
            if (ok) setSignFeedback(es ? (!s.spotting ? 'Manchado guardado.' : 'Manchado quitado.') : (!s.spotting ? 'Spotting saved.' : 'Spotting removed.'));
        } else if (calendarMode === 'uncertain') {
            const nextUncertain = !isUncertainBleeding(s);
            ok = await saveSign({ ...s, notes: withUncertainBleeding(s.notes, nextUncertain) });
            if (ok) setSignFeedback(es ? (nextUncertain ? 'Sangrado incierto guardado (no cuenta como regla).' : 'Sangrado incierto quitado.') : (nextUncertain ? 'Uncertain bleeding saved (does not count as a period).' : 'Uncertain bleeding removed.'));
        } else if (calendarMode === 'sex') {
            ok = await saveSign({ ...s, sexCount: s.sexCount > 0 ? 0 : 1, sexProtection: s.sexCount > 0 ? null : s.sexProtection });
            if (ok) setSignFeedback(es ? (s.sexCount > 0 ? 'Registro quitado.' : 'Actividad guardada.') : (s.sexCount > 0 ? 'Entry removed.' : 'Activity saved.'));
        }
        if (ok) window.setTimeout(() => setSignFeedback(null), 2500);
    };

    useEffect(() => {
        void fetchPeriods();
        const refresh = () => { void fetchPeriods(); };
        window.addEventListener(RECORDS_REFRESH_EVENT, refresh);
        return () => window.removeEventListener(RECORDS_REFRESH_EVENT, refresh);
    }, []);

    const fetchPeriods = async () => {
        try {
            const { data: { session } } = await supabase.auth.getSession();
            const user = session?.user;
            if (!user) return;
            const [periodsRes, configRes] = await Promise.all([
                supabase.from('periods').select('*').eq('user_id', user.id).order('start_date', { ascending: false }),
                supabase.from('cycle_config').select('cycle_length').eq('user_id', user.id).maybeSingle(),
            ]);
            if (periodsRes.error) {
                console.error('Error fetching periods:', periodsRes.error);
            } else if (periodsRes.data) {
                setPeriods(periodsRes.data);
            }
            if (!configRes.error) setConfigLength(configRes.data?.cycle_length ?? null);
        } finally {
            setLoadingPeriods(false);
        }
    };

    const { pregnancies } = usePregnancies();
    const estimate = useMemo(() => estimateCycle(periods.slice(0, 12), configLength, pregnancies), [periods, configLength, pregnancies]);
    const confidenceInfo = useMemo(
        () => explainConfidence(estimate, {
            hasPeriods: periods.length > 0,
            hormonal: usesHormonalContraception(answers),
            predictionsDisabled: hidePredictions,
        }),
        [estimate, periods.length, answers, hidePredictions],
    );
    const regularity = estimate.lengths.length < 2 ? 'notEnoughData' : estimate.irregular ? 'irregular' : 'regular';

    const latestStart = useMemo(
        () => (periods.length ? periods.map((p) => p.start_date.slice(0, 10)).sort().pop() as string : null),
        [periods],
    );
    const periodStarts = useMemo(() => periods.map((p) => p.start_date), [periods]);
    const projections = useMemo(
        () => (!hidePredictions && latestStart && !predictionsPaused(latestStart, pregnancies, toISODate(new Date())) ? projectCycles(latestStart, estimate, 3) : []),
        [hidePredictions, latestStart, estimate, pregnancies],
    );

    // Exact days from each period start to the next one (all of them, newest first).
    const cycleSpans = useMemo(() => {
        const starts = Array.from(new Set(periods.map((p) => p.start_date.slice(0, 10)))).sort();
        const spans = new Map<string, { days: number; next: string }>();
        for (let i = 0; i < starts.length - 1; i++) {
            spans.set(starts[i], {
                days: daysBetween(parseLocalDate(starts[i]), parseLocalDate(starts[i + 1])),
                next: starts[i + 1],
            });
        }
        return spans;
    }, [periods]);

    const savedDays = useMemo(() => {
        const days: string[] = [];
        for (const p of periods) {
            const start = parseLocalDate(p.start_date);
            const end = p.end_date ? parseLocalDate(p.end_date) : start;
            for (let d = start; d <= end; d = addDays(d, 1)) days.push(toISODate(d));
        }
        return days;
    }, [periods]);

    // Ovulation confirmed by a basal temperature shift, per logged cycle (including the current one).
    const confirmedOvulations = useMemo(() => {
        const starts = Array.from(new Set(periods.map((p) => p.start_date.slice(0, 10)))).sort();
        const out = new Map<string, string>(); // cycle start -> ovulation day
        starts.forEach((start, i) => {
            const shift = detectTemperatureShift(readingsInCycle(signs, start, starts[i + 1]));
            if (shift) out.set(start, shift.ovulationDate);
        });
        return out;
    }, [periods, signs]);

    // Open period reminder: shown when the latest period has no end date and is ≥4 days old.
    const openPeriodReminder = useMemo(() => {
        if (!latestStart) return false;
        const latest = periods.find((p) => p.start_date.slice(0, 10) === latestStart);
        if (!latest || latest.end_date) return false;
        const now = new Date();
        const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        return daysBetween(parseLocalDate(latest.start_date.slice(0, 10)), todayDate) >= 4;
    }, [periods, latestStart]);

    // SOMP note: user has PMOS profile and no BBT-confirmed ovulation in the latest cycle.
    const hasPmosProfile = cycleProfile(answers) === 'pmos';
    const latestCycleOvulationConfirmed = latestStart ? confirmedOvulations.has(latestStart) : false;
    const showSompFertileNote = hasPmosProfile && !latestCycleOvulationConfirmed;
    const pastWindows = useMemo(() => {
        const out: { ovulation: Date; fertileStart: Date; fertileEnd: Date }[] = [];
        cycleSpans.forEach((span, start) => {
            if (span.days < 15) return;
            const confirmed = confirmedOvulations.get(start);
            const ovulation = confirmed ? parseLocalDate(confirmed) : addDays(parseLocalDate(span.next), -14);
            out.push({ ovulation, fertileStart: addDays(ovulation, -5), fertileEnd: addDays(ovulation, 1) });
        });
        return out;
    }, [cycleSpans, confirmedOvulations]);

    const fertileDays = useMemo(() => {
        const days: string[] = [];
        for (const p of [...pastWindows, ...projections]) {
            for (let d = p.fertileStart; d <= p.fertileEnd; d = addDays(d, 1)) days.push(toISODate(d));
        }
        return days;
    }, [pastWindows, projections]);
    const ovulationDays = useMemo(
        () => [...pastWindows, ...projections].map((p) => toISODate(p.ovulation)),
        [pastWindows, projections],
    );

    const fmt = (d: Date) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(d).replace('.', '');
    const fmtFull = (iso: string) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(parseLocalDate(iso));

    const handleSaveDays = async () => {
        if (!selectedDays.length) return;
        setSaving(true);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error('User not found');
            const existingStarts = new Set(periods.map((p) => p.start_date.slice(0, 10)));
            const rows = groupDaysIntoPeriods(selectedDays)
                .filter((r) => !existingStarts.has(r.start))
                .map((r) => ({
                    user_id: user.id,
                    start_date: r.start,
                    end_date: r.end === r.start ? null : r.end,
                }));
            if (rows.length) {
                const { error } = await supabase.rpc('save_period_history', { p_user_id: user.id, p_periods: rows });
                if (error) throw error;
                window.dispatchEvent(new Event(CYCLE_CHANGED_EVENT));
            }
            setSelectedDays([]);
            await fetchPeriods();
        } catch {
            setErrorMsg(es ? 'No se pudo guardar el periodo. Inténtalo de nuevo.' : 'Could not save the period. Please try again.');
        } finally {
            setSaving(false);
        }
    };

    const handleSaveEditedPeriod = async () => {
        if (!editingPeriod) return;
        const { id, start, end } = editingPeriod;
        if (!start || (end && end < start)) {
            setErrorMsg(es ? 'La fecha de fin no puede ser anterior al inicio.' : 'End date cannot be before start date.');
            return;
        }
        const duplicate = periods.some((p) => p.id !== id && p.start_date.slice(0, 10) === start);
        if (duplicate) {
            setErrorMsg(es ? 'Ya existe otro periodo que empieza en esa fecha.' : 'Another period already starts on that date.');
            return;
        }
        setSavingEdit(true);
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) return;
            const { error } = await supabase
                .from('periods')
                .update({ start_date: start, end_date: end && end !== start ? end : null })
                .eq('id', id)
                .eq('user_id', session.user.id);
            if (error) throw error;
            setEditingPeriod(null);
            window.dispatchEvent(new Event(CYCLE_CHANGED_EVENT));
            await fetchPeriods();
        } catch {
            setErrorMsg(es ? 'No se pudieron actualizar las fechas. Inténtalo de nuevo.' : 'Could not update dates. Please try again.');
        } finally {
            setSavingEdit(false);
        }
    };

    const convertPeriodToUncertain = async (period: Period) => {
        setSavingEdit(true);
        try {
            const start = parseLocalDate(period.start_date);
            const end = period.end_date ? parseLocalDate(period.end_date) : start;
            for (let d = start; d <= end; d = addDays(d, 1)) {
                const iso = toISODate(d);
                const s = signFor(iso);
                await saveSign({ ...s, notes: withUncertainBleeding(s.notes, true) });
            }
            setOpenId(null);
            setEditingPeriod(null);
            await commitDelete(period);
            setSignFeedback(es ? 'Marcado como sangrado incierto. Ya no cuenta como regla.' : 'Marked as uncertain bleeding. It no longer counts as a period.');
            window.setTimeout(() => setSignFeedback(null), 3500);
        } catch {
            setErrorMsg(es ? 'No se pudo reclasificar este sangrado. Inténtalo de nuevo.' : 'Could not reclassify this bleeding. Please try again.');
        } finally {
            setSavingEdit(false);
        }
    };

    const commitDelete = async (period: Period, refresh = true) => {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return;
        const { error } = await supabase.rpc('save_period_history', { p_user_id: session.user.id, p_delete: period.id });
        if (error) setErrorMsg(es ? 'No se pudo eliminar el periodo. Inténtalo de nuevo.' : 'Could not delete the period. Please try again.');
        else window.dispatchEvent(new Event(CYCLE_CHANGED_EVENT));
        if (refresh) await fetchPeriods();
    };
    const flushPending = () => {
        const p = pendingRef.current;
        if (!p) return;
        clearTimeout(p.timer);
        pendingRef.current = null;
        setPendingDelete(null);
        void commitDelete(p.period);
    };
    const deletePeriod = (id: string) => {
        setConfirmId(null);
        setOpenId(null);
        flushPending();
        const period = rawPeriods.find((p) => p.id === id);
        if (!period) return;
        const timer = setTimeout(() => {
            pendingRef.current = null;
            setPendingDelete(null);
            void commitDelete(period);
        }, 6000);
        pendingRef.current = { period, timer };
        setPendingDelete(period);
    };
    const undoDelete = () => {
        const p = pendingRef.current;
        if (p) clearTimeout(p.timer);
        pendingRef.current = null;
        setPendingDelete(null);
    };
    // Leaving the page commits a pending delete instead of dropping it.
    useEffect(() => () => {
        const p = pendingRef.current;
        if (p) { clearTimeout(p.timer); void commitDelete(p.period, false); }
    }, []);

    const next = projections[0];
    const periodsFound = groupDaysIntoPeriods(selectedDays).length;

    const today = useMemo(() => {
        const n = new Date();
        return new Date(n.getFullYear(), n.getMonth(), n.getDate());
    }, []);

    const years = useMemo(
        () => Array.from(new Set(periods.map((p) => parseLocalDate(p.start_date).getFullYear()))).sort((a, b) => b - a),
        [periods],
    );
    const firstYear = years.length ? years[years.length - 1] : null;

    // "Tus ciclos": the chosen year (or all), newest first.
    const activeFilter = yearFilter !== 'all' && years.includes(yearFilter) ? yearFilter : 'all';
    const filtered = useMemo(
        () => periods
            .filter((p) => activeFilter === 'all' || parseLocalDate(p.start_date).getFullYear() === activeFilter)
            .sort((a, b) => b.start_date.localeCompare(a.start_date)),
        [periods, activeFilter],
    );
    const visibleRows = showAll ? filtered : filtered.slice(0, ROWS_COLLAPSED);
    const currentDay = latestStart ? daysBetween(parseLocalDate(latestStart), today) + 1 : null;

    const stats = useMemo(() => {
        const spans = filtered.map((p) => cycleSpans.get(p.start_date.slice(0, 10))?.days).filter((d): d is number => d != null);
        const lens = filtered.map(periodLength);
        const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((s, v) => s + v, 0) / xs.length) : null);
        return {
            mean: avg(spans),
            min: spans.length ? Math.min(...spans) : null,
            max: spans.length ? Math.max(...spans) : null,
            period: avg(lens),
        };
    }, [filtered, cycleSpans]);

    // Bars share one scale so lengths compare at a glance; it always leaves room for the 35-day mark.
    const scale = useMemo(() => {
        const lens = visibleRows.map((p) => {
            const start = p.start_date.slice(0, 10);
            return cycleSpans.get(start)?.days ?? (start === latestStart ? currentDay ?? 0 : 0);
        });
        return Math.max(NORMAL_CYCLE_MAX + 5, ...lens);
    }, [visibleRows, cycleSpans, latestStart, currentDay]);

    const pickYear = (y: number | 'all') => { setYearFilter(y); setShowAll(false); setOpenId(null); };
    const toggleShowAll = () => {
        if (showAll) {
            const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
            listRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
        }
        setShowAll(!showAll);
    };

    // Countdowns for the estimate tiles.
    const nextPill = useMemo(() => {
        if (!next) return null;
        const early = daysBetween(today, next.periodEarliest);
        const late = daysBetween(today, next.periodLatest);
        const exact = early === late;
        if (late < 0) return es ? `${-late} ${-late === 1 ? 'día' : 'días'} de retraso` : `${-late} ${-late === 1 ? 'day' : 'days'} late`;
        if (early <= 0) return exact ? (es ? 'hoy' : 'today') : (es ? 'podría empezar ya' : 'could start any day');
        if (exact) return es ? `en ${early} días` : `in ${early} days`;
        return es ? `en ${early} a ${late} días` : `in ${early} to ${late} days`;
    }, [next, today, es]);
    const fertilePill = useMemo(() => {
        if (!next) return null;
        const toStart = daysBetween(today, next.fertileStart);
        const toEnd = daysBetween(today, next.fertileEnd);
        if (toStart <= 0 && toEnd >= 0) return es ? 'hoy estás dentro' : 'you are in it today';
        if (toStart > 0) return es ? `en ${toStart} ${toStart === 1 ? 'día' : 'días'}` : `in ${toStart} ${toStart === 1 ? 'day' : 'days'}`;
        return es ? 'mayor probabilidad' : 'highest chance';
    }, [next, today, es]);

    const confidenceText = estimate.confidence === 'high' ? (es ? 'alta' : 'high') : estimate.confidence === 'medium' ? (es ? 'media' : 'medium') : (es ? 'baja' : 'low');
    const flowText = es
        ? { light: 'ligero', medium: 'medio', heavy: 'abundante', very_heavy: 'muy abundante' }
        : { light: 'light', medium: 'medium', heavy: 'heavy', very_heavy: 'very heavy' };

    const statTiles = [
        {
            label: activeFilter === 'all' ? (es ? 'Promedio total' : 'All-time avg') : (es ? `Promedio ${activeFilter}` : `${activeFilter} avg`),
            value: stats.mean,
            tone: 'neutral' as const,
        },
        { label: es ? 'Más corto' : 'Shortest', value: stats.min, tone: stats.min != null && outOfRange(stats.min) ? 'warn' as const : 'neutral' as const },
        { label: es ? 'Más largo' : 'Longest', value: stats.max, tone: stats.max != null && outOfRange(stats.max) ? 'warn' as const : 'neutral' as const },
        { label: es ? 'Regla media' : 'Avg. period', value: stats.period, tone: 'period' as const },
    ];
    const toneCls = { neutral: 'bg-secondary text-foreground', warn: 'bg-durazno-soft text-durazno-ink', period: 'bg-rosa-soft text-vino' };

    const stripes = { backgroundImage: 'repeating-linear-gradient(90deg, var(--rosa-soft) 0 7px, transparent 7px 10px)' };

    return (
        <div className="flex-1 overflow-y-auto h-full scrollbar-hide">
            <div className="max-w-page mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 flex flex-col gap-5 sm:gap-6 pb-36">
                <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                    <div className="flex flex-col gap-1">
                        <h1 className="text-foreground text-[28px] sm:text-[34px] leading-tight font-semibold tracking-[-0.025em]">
                            {es ? 'Ciclo' : 'Cycle'}
                        </h1>
                        <p className="text-muted-foreground text-[15px]">
                            {periods.length > 0 && firstYear
                                ? (es
                                    ? `${periods.length} ${periods.length === 1 ? 'periodo registrado' : 'periodos registrados'} desde ${firstYear}`
                                    : `${periods.length} ${periods.length === 1 ? 'period' : 'periods'} logged since ${firstYear}`)
                                : (es ? 'Marca tus días de regla para ver tus ciclos y estimaciones.' : 'Mark your period days to see your cycles and estimates.')}
                        </p>
                    </div>

                    <div className="inline-flex items-center gap-2 self-start sm:self-auto min-h-11 px-4 rounded-full bg-card text-[15px] shrink-0">
                        <Icon
                            name={regularity === 'regular' ? 'check_circle' : regularity === 'irregular' ? 'swap_horiz' : 'hourglass_empty'}
                            size={18}
                            className={regularity === 'regular' ? 'text-verde' : regularity === 'irregular' ? 'text-durazno' : 'text-text-tertiary'}
                        />
                        <span className="font-semibold text-foreground">
                            {regularity === 'regular'
                                ? (es ? 'Ciclos regulares' : 'Regular cycles')
                                : regularity === 'irregular'
                                    ? (es ? 'Ciclos variables' : 'Variable cycles')
                                    : (es ? 'Requiere 2+ periodos' : t.notEnoughData)}
                        </span>
                        {estimate.lengths.length > 0 && (
                            <span className="text-muted-foreground">
                                · {es ? 'promedio últimos 12:' : 'last 12 avg:'} {estimate.cycleLength} {t.daysUnit}
                            </span>
                        )}
                    </div>
                </header>

                <div role="tablist" aria-label={es ? 'Secciones de ciclo' : 'Cycle sections'} onKeyDown={onTabKey} className="grid grid-cols-3 sm:self-start bg-segmented p-1 rounded-full">
                    {CYCLE_TABS.map((item) => (
                        <button
                            key={item.id}
                            id={`cycle-tab-${item.id}`}
                            type="button"
                            role="tab"
                            aria-selected={tab === item.id}
                            aria-controls="cycle-panel"
                            tabIndex={tab === item.id ? 0 : -1}
                            onClick={() => selectTab(item.id)}
                            className={`min-h-11 px-2 sm:px-5 rounded-full text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${tab === item.id ? 'bg-card text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                        >
                            <Icon name={item.icon} size={18} className="hidden sm:block" />
                            <span className="sm:hidden">{es ? item.shortEs : item.shortEn}</span>
                            <span className="hidden sm:inline">{es ? item.es : item.en}</span>
                            {item.id === 'calendar' && selectedDays.length > 0 && <span className="size-2 rounded-full bg-rosa" />}
                        </button>
                    ))}
                </div>

                {errorMsg && (
                    <div role="alert" className="flex items-start justify-between gap-3 rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-foreground">
                        <span>{errorMsg}</span>
                        <button type="button" onClick={() => setErrorMsg(null)} className="shrink-0 min-h-10 px-2 font-semibold text-foreground">{es ? 'Cerrar' : 'Dismiss'}</button>
                    </div>
                )}

                <div id="cycle-panel" role="tabpanel" aria-labelledby={`cycle-tab-${tab}`} className="flex flex-col gap-5 sm:gap-6">
                {tab === 'calendar' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
                    {/* Logger */}
                    <aside className="lg:col-span-5">
                        <div className="bg-card rounded-card p-5 sm:p-7 flex flex-col gap-4">
                            <div className="flex items-center gap-1">
                                <h2 className="text-foreground font-semibold text-xl tracking-tight">{es ? 'Registrar' : 'Log'}</h2>
                                <InfoTooltip label={es ? 'Cómo marcar días' : 'How to mark days'}>
                                    <p>{es
                                        ? 'Toca el primer día de sangrado y luego el último: se rellena el rango (hasta 10 días). Toca un día marcado para quitarlo.'
                                        : 'Tap the first bleeding day, then the last: the range fills in (up to 10 days). Tap a marked day to remove it.'}</p>
                                    <p>{es
                                        ? 'Toca un día de regla ya guardado para anotar la intensidad del sangrado y el dolor.'
                                        : 'Tap a saved period day to log bleeding intensity and pain.'}</p>
                                    <p className="text-xs text-muted-foreground">{es
                                        ? 'Los días futuros solo muestran predicciones y no se pueden marcar.'
                                        : 'Future days only show predictions and cannot be marked.'}</p>
                                </InfoTooltip>
                            </div>

                            <div role="radiogroup" aria-label={es ? 'Qué marcar' : 'What to mark'} className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 2xl:grid-cols-4 gap-1 p-1 rounded-2xl sm:rounded-full lg:rounded-2xl 2xl:rounded-full bg-segmented">
                                {([
                                    { id: 'period', icon: 'water_drop', es: 'Regla', en: 'Period' },
                                    { id: 'spotting', icon: 'grain', es: 'Manchado', en: 'Spotting' },
                                    { id: 'uncertain', icon: 'help', es: 'Incierto', en: 'Uncertain' },
                                    { id: 'sex', icon: 'favorite', es: 'Intimidad', en: 'Sex' },
                                ] as const).map((m) => (
                                    <button
                                        key={m.id}
                                        type="button"
                                        role="radio"
                                        aria-checked={calendarMode === m.id}
                                        onClick={() => setCalendarMode(m.id)}
                                        className={`flex items-center justify-center gap-1.5 min-h-11 rounded-full text-sm transition-colors ${calendarMode === m.id ? 'bg-card text-foreground font-semibold' : 'text-muted-foreground hover:text-foreground'}`}
                                    >
                                        <Icon name={m.icon} size={17} />
                                        {es ? m.es : m.en}
                                    </button>
                                ))}
                            </div>

                            <p className="text-muted-foreground text-[15px] leading-relaxed">
                                {calendarMode === 'period'
                                    ? (es ? 'Toca el primer día de la regla y luego el último para marcar el rango.' : t.calendarHint)
                                    : calendarMode === 'spotting'
                                        ? (es ? 'Toca un día para marcar o quitar manchado (sangrado leve fuera de la regla). Se guarda al momento y no cuenta como regla.' : 'Tap a day to add or remove spotting (light bleeding outside your period). It saves right away and does not count as a period.')
                                        : calendarMode === 'uncertain'
                                            ? (es ? '¿No sabes si fue regla o sangrado intermenstrual? Márcalo aquí: se guarda sin alterar la duración ni las predicciones hasta que lo confirmes.' : 'Not sure whether it was a period or mid-cycle bleeding? Mark it here: it saves without affecting cycle lengths or predictions until you confirm.')
                                            : (es ? 'Toca un día para marcar o quitar una relación sexual. Se guarda al momento y solo tú puedes verlo. Para añadir detalles (protección, número de veces) usa el registro diario.' : 'Tap a day to add or remove sexual activity. It saves right away and only you can see it. Add details (protection, times) in the daily log.')}
                            </p>
                            {signsError && calendarMode !== 'period' && (
                                <p className="text-sm font-semibold text-destructive" role="alert">
                                    {es ? 'No se pudo guardar el registro. Inténtalo de nuevo.' : 'Could not save this entry. Please try again.'}
                                </p>
                            )}
                            {signFeedback && calendarMode !== 'period' && (
                                <p className="text-xs font-semibold text-verde-ink" role="status" aria-live="polite">
                                    {signFeedback}
                                </p>
                            )}

                            <PeriodDayCalendar
                                className="max-w-none"
                                selected={selectedDays}
                                onChange={setSelectedDays}
                                saved={savedDays}
                                fertileDays={fertileDays}
                                ovulationDays={ovulationDays}
                                mode={calendarMode}
                                onMarkerToggle={toggleMarker}
                                onSavedDayClick={setFlowDay}
                                flowByDay={flowByDay}
                                spottingDays={spottingDays}
                                uncertainDays={uncertainDays}
                                sexDays={sexDays}
                                confirmedOvulationDays={Array.from(confirmedOvulations.values())}
                            />

                            {calendarMode === 'period' && savedDays.length > 0 && !flowDay && (
                                <p className="text-xs text-text-tertiary">
                                    {es
                                        ? 'Toca cualquier día rosa guardado para añadir intensidad de sangrado o dolor.'
                                        : 'Tap any saved pink day to log bleeding intensity or pain.'}
                                </p>
                            )}

                            {calendarMode === 'period' && flowDay && (
                                <FlowQuickEditor lang={locale} sign={signFor(flowDay)} onSave={saveSign} onClose={() => setFlowDay(null)} />
                            )}
                            {calendarMode === 'period' && (
                                <div className="flex items-center justify-between gap-3 rounded-2xl bg-secondary py-2 pl-5 pr-2">
                                    <div className="flex min-w-0 flex-wrap items-center gap-x-3 text-[15px]">
                                        <span className="text-foreground">
                                            {selectedDays.length === 0
                                                ? (es ? 'Aún no elegiste días.' : t.noDaysSelected)
                                                : `${selectedDays.length} ${t.daysUnit} · ${periodsFound} ${periodsFound === 1 ? t.periodSingular : t.periodPlural}`}
                                        </span>
                                        {selectedDays.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => setSelectedDays([])}
                                                className="min-h-10 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors"
                                            >
                                                {t.clearSelection}
                                            </button>
                                        )}
                                    </div>
                                    <button
                                        type="button"
                                        onClick={handleSaveDays}
                                        disabled={saving || selectedDays.length === 0}
                                        className="shrink-0 min-h-12 px-6 rounded-full bg-primary text-primary-foreground text-[15px] font-semibold hover:bg-primary-hover transition-colors disabled:bg-border-separator disabled:text-text-tertiary disabled:cursor-not-allowed inline-flex items-center gap-2"
                                    >
                                        {saving && <Icon name="progress_activity" size={18} className="animate-spin" />}
                                        {saving ? (es ? 'Guardando…' : 'Saving…') : (es ? 'Guardar' : 'Save')}
                                    </button>
                                </div>
                            )}
                        </div>
                        {periods.length > 0 && openPeriodReminder && (
                            <p className="flex items-start gap-2 rounded-2xl bg-rosa-soft px-4 py-3 text-sm text-vino">
                                <span className="mt-0.5 shrink-0">💧</span>
                                <span>
                                    {es
                                        ? '¿Ya terminó tu regla? Marca el último día para calcular la duración.'
                                        : 'Has your period ended? Mark the last day to calculate its length.'}
                                </span>
                            </p>
                        )}
                    </aside>
                <div className="lg:col-span-7 empty:hidden">
                {/* Estimates or predictions-off notice */}
                {hidePredictions ? (
                    <section className="bg-card rounded-card p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-start gap-3 min-w-0 max-w-2xl">
                            <span className="size-10 rounded-full bg-secondary flex items-center justify-center shrink-0 text-foreground">
                                <Icon name="visibility_off" size={20} />
                            </span>
                            <div className="flex flex-col gap-0.5 min-w-0">
                                <h2 className="text-foreground font-semibold text-base">
                                    {es ? 'Predicciones desactivadas' : 'Predictions turned off'}
                                </h2>
                                <p className="text-sm text-muted-foreground leading-relaxed">
                                    {es
                                        ? 'Ocultamos las fechas estimadas de próxima regla, ovulación y ventana fértil. Tu historial de periodos, síntomas y energía sigue intacto.'
                                        : 'Estimated next period, ovulation and fertile window dates are hidden. Your period history, symptoms and energy logs stay intact.'}
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => void updateDisplayPrefs({ hidePredictions: false })}
                            className="min-h-10 shrink-0 rounded-full bg-secondary hover:bg-border-separator px-4 text-sm font-semibold text-foreground transition-colors cursor-pointer"
                        >
                            {es ? 'Activar predicciones' : 'Turn on predictions'}
                        </button>
                    </section>
                ) : next && (
                    <section className="bg-card rounded-card p-5 sm:p-7 flex flex-col gap-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-1">
                                <h2 className="text-foreground font-semibold text-xl tracking-tight">{es ? 'Tus estimaciones' : 'Your estimates'}</h2>
                                <InfoTooltip label={es ? 'Cómo se calculan' : 'How these are calculated'}>
                                    <p>{es
                                        ? `Se calculan con la duración media de tus ciclos registrados (${estimate.cycleLength} días) y cuánto varían entre sí.`
                                        : `Based on the average length of your logged cycles (${estimate.cycleLength} days) and how much they vary.`}</p>
                                    <p>{es
                                        ? 'La confianza sube cuantos más ciclos registras y más parecidos son entre sí. Con ciclos variables, el rango de fechas se amplía.'
                                        : 'Confidence grows the more cycles you log and the more similar they are. With variable cycles the date range widens.'}</p>
                                    {estimate.irregular && <p>{t.forecastIrregularNote}</p>}
                                    <p className="text-xs text-muted-foreground">{t.forecastDisclaimer}</p>
                                </InfoTooltip>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <span className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold ${estimate.confidence === 'high' && !estimate.irregular ? 'bg-verde-soft text-verde-ink' : 'bg-durazno-soft text-durazno-ink'}`}>
                                    <Icon name="show_chart" size={16} />
                                    {es ? 'Confianza' : 'Confidence'} {confidenceText}
                                    {estimate.irregular && <> · {es ? 'ciclos variables' : 'variable cycles'}</>}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => void updateDisplayPrefs({ hidePredictions: true })}
                                    className="min-h-10 rounded-full bg-secondary hover:bg-border-separator px-3.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                                >
                                    {es ? 'Desactivar predicciones' : 'Turn off predictions'}
                                </button>
                            </div>
                        </div>

                        {(confidenceInfo.lowInfo || estimate.lengths.length >= 2) && (
                            <div className={`rounded-2xl px-4 py-3.5 flex flex-col gap-1.5 ${confidenceInfo.lowInfo ? 'bg-durazno-soft/70' : 'bg-secondary'}`}>
                                {estimate.lengths.length >= 2 && (
                                    <>
                                        <p className="text-xs font-semibold text-text-tertiary">
                                            {es
                                                ? `Tus últimos ${estimate.lengths.length} ciclos`
                                                : `Your last ${estimate.lengths.length} cycles`}
                                        </p>
                                        <p className="text-[15px] font-semibold tabular-nums text-foreground">
                                            {formatCycleSequence(estimate.lengths, t.daysUnit)}
                                        </p>
                                    </>
                                )}
                                {confidenceInfo.lowInfo && (
                                    <p className="text-sm text-foreground/90 leading-relaxed">
                                        {confidenceInfo.reasons.includes('high_variability')
                                            ? (es
                                                ? `Tus ciclos han tenido duraciones variables${confidenceInfo.min != null && confidenceInfo.max != null ? ` (entre ${confidenceInfo.min} y ${confidenceInfo.max} días)` : ''}. Puedes seguir registrando tus síntomas aunque todavía no podamos estimar con suficiente confianza tu próxima menstruación.`
                                                : `Your cycles have varied in length${confidenceInfo.min != null && confidenceInfo.max != null ? ` (between ${confidenceInfo.min} and ${confidenceInfo.max} days)` : ''}. You can keep logging your symptoms even when we cannot estimate your next period with enough confidence yet.`)
                                            : confidenceInfo.reasons.includes('few_cycles')
                                                ? (es
                                                    ? `Hay poca información todavía (${confidenceInfo.cycleCount} ${confidenceInfo.cycleCount === 1 ? 'ciclo completo' : 'ciclos completos'}). Necesitamos al menos 3 ciclos registrados para ofrecer un rango más estable; mientras tanto, puedes seguir registrando tus síntomas.`
                                                    : `There is limited data so far (${confidenceInfo.cycleCount} completed ${confidenceInfo.cycleCount === 1 ? 'cycle' : 'cycles'}). We need at least 3 logged cycles for a steadier range; meanwhile you can keep tracking your symptoms.`)
                                                : confidenceInfo.reasons.includes('hormonal')
                                                    ? (es
                                                        ? 'Con anticoncepción hormonal las predicciones de ovulación y fase son solo orientativas.'
                                                        : 'With hormonal contraception, ovulation and phase predictions are only a rough reference.')
                                                    : (es
                                                        ? 'Esta predicción tiene poca información disponible. Úsala solo como referencia general.'
                                                        : 'This prediction has limited data available. Use it only as a general reference.')}
                                    </p>
                                )}
                            </div>
                        )}

                        <dl className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3 sm:gap-4">
                            <div className="rounded-3xl bg-rosa-soft p-5 sm:p-6 flex flex-col gap-2">
                                <dt className="flex items-center gap-2 text-[15px] font-semibold text-vino">
                                    <Icon name="water_drop" size={20} />
                                    {es ? 'Próxima regla' : 'Next period'}
                                    <InfoTooltip label={es ? 'Sobre la próxima regla' : 'About the next period'} className="-my-1 size-6">
                                        <p>{es
                                            ? 'Rango de días en que es más probable que empiece tu próxima regla. Cuanto más variables son tus ciclos, más amplio es.'
                                            : 'The days your next period is most likely to start. The more your cycles vary, the wider it gets.'}</p>
                                    </InfoTooltip>
                                </dt>
                                <dd className="text-foreground text-[34px] lg:text-[44px] leading-tight font-semibold tracking-[-0.03em]">
                                    {next.periodEarliest.getTime() === next.periodLatest.getTime()
                                        ? fmt(next.periodStart)
                                        : `${fmt(next.periodEarliest)} – ${fmt(next.periodLatest)}`}
                                </dd>
                                {nextPill && <dd className="self-start rounded-full bg-card px-3.5 py-1.5 text-sm font-semibold text-vino">{nextPill}</dd>}
                            </div>
                            <div className="rounded-3xl bg-durazno-soft p-5 sm:p-6 flex flex-col gap-2">
                                <dt className="flex items-center gap-2 text-[15px] font-semibold text-durazno-ink">
                                    <Icon name="egg" size={20} />
                                    {t.ovulationLabel}
                                    <InfoTooltip label={es ? 'Sobre la ovulación' : 'About ovulation'} className="-my-1 size-6">
                                        <p>{es
                                            ? 'Día pico estimado: suele ocurrir unos 14 días antes de la siguiente regla. Un cambio sostenido de temperatura basal es compatible con una posible ovulación, pero por sí solo no la confirma.'
                                            : 'Estimated peak day: usually about 14 days before the next period. A sustained basal temperature shift is compatible with possible ovulation, but does not confirm it on its own.'}</p>
                                        {estimate.irregular && <p>{es
                                            ? 'Con ciclos largos o variables, algunos ciclos pueden no tener ovulación.'
                                            : 'With long or variable cycles, some cycles may have no ovulation.'}</p>}
                                    </InfoTooltip>
                                </dt>
                                <dd className="text-foreground text-[34px] lg:text-[44px] leading-tight font-semibold tracking-[-0.03em]">~{fmt(next.ovulation)}</dd>
                                <dd className="self-start rounded-full bg-card px-3.5 py-1.5 text-sm font-semibold text-durazno-ink">
                                    {estimate.irregular ? (es ? 'puede no ocurrir' : 'may not happen') : (es ? 'día pico estimado' : 'estimated peak day')}
                                </dd>
                            </div>
                            <div className="rounded-3xl bg-verde-soft p-5 sm:p-6 flex flex-col gap-2">
                                <dt className="flex items-center gap-2 text-[15px] font-semibold text-verde-ink">
                                    <Icon name="eco" size={20} />
                                    {t.fertileWindowLabel}
                                    <InfoTooltip label={es ? 'Sobre la ventana fértil' : 'About the fertile window'} className="-my-1 size-6">
                                        <p>{es
                                            ? 'Los ~5 días antes de la ovulación y el propio día. Es cuando hay más probabilidad de embarazo.'
                                            : 'The ~5 days before ovulation plus the day itself, when pregnancy is most likely.'}</p>
                                        {answers.goal === 'fertility' && <p className="text-xs">{t.forecastFertilityTip}</p>}
                                        {showSompFertileNote && (
                                            <p className="text-xs text-muted-foreground">{es
                                                ? 'Con SOMP, la ovulación puede ser irregular o no producirse en todos los ciclos. Esta ventana es una estimación; un cambio de temperatura basal es compatible con una posible ovulación, pero por sí solo no la confirma.'
                                                : 'With PMOS, ovulation can be irregular or skip some cycles. This window is an estimate; a basal temperature shift is compatible with possible ovulation, but does not confirm it on its own.'}</p>
                                        )}
                                    </InfoTooltip>
                                </dt>
                                <dd className="text-foreground text-[34px] lg:text-[44px] leading-tight font-semibold tracking-[-0.03em]">{fmt(next.fertileStart)} – {fmt(next.fertileEnd)}</dd>
                                {fertilePill && <dd className="self-start rounded-full bg-card px-3.5 py-1.5 text-sm font-semibold text-verde-ink">{fertilePill}</dd>}
                            </div>
                        </dl>

                        {usesHormonalContraception(answers) && (
                            <p className="text-sm text-durazno-ink flex items-start gap-1.5">
                                <Icon name="info" size={16} className="mt-0.5" />
                                {t.forecastHormonalNote}
                            </p>
                        )}
                    </section>
                )}
                </div>
                </div>
                )}


                    {/* Cycles */}
                    {tab === 'history' && <section ref={listRef} className="scroll-mt-4 bg-card rounded-card p-5 sm:p-7 flex flex-col gap-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-1">
                                <h2 className="text-foreground font-semibold text-xl tracking-tight">{es ? 'Tus ciclos' : 'Your cycles'}</h2>
                                <InfoTooltip label={es ? 'Cómo leer tus ciclos' : 'How to read your cycles'}>
                                    <p>{es
                                        ? 'Cada fila es un ciclo: desde el primer día de una regla hasta el primer día de la siguiente. La parte intensa de la barra son los días de regla.'
                                        : 'Each row is a cycle: from the first day of one period to the first day of the next. The solid part of the bar is the period itself.'}</p>
                                    <p>{es
                                        ? `La línea punteada marca ${NORMAL_CYCLE_MAX} días, el límite habitual de un ciclo. Toca una fila para ver el detalle o eliminarla.`
                                        : `The dotted line marks ${NORMAL_CYCLE_MAX} days, the usual upper limit of a cycle. Tap a row to see details or delete it.`}</p>
                                </InfoTooltip>
                            </div>
                            {years.length > 1 && (
                                <div role="tablist" aria-label={es ? 'Año' : 'Year'} className="flex max-w-full gap-0.5 overflow-x-auto rounded-full bg-segmented p-1 scrollbar-hide">
                                    {(['all', ...years] as const).map((y) => {
                                        const on = activeFilter === y;
                                        return (
                                            <button
                                                key={y}
                                                type="button"
                                                role="tab"
                                                aria-selected={on}
                                                onClick={() => pickYear(y)}
                                                className={`shrink-0 min-h-10 rounded-full px-4 text-sm tabular-nums transition-colors ${on ? 'bg-foreground text-background font-semibold' : 'text-muted-foreground hover:text-foreground'}`}
                                            >
                                                {y === 'all' ? (es ? 'Todo' : 'All') : y}
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {loadingPeriods && rawPeriods.length === 0 ? (
                            <div className="flex flex-col gap-3 py-2" aria-busy="true" aria-label={es ? 'Cargando periodos…' : 'Loading periods…'}>
                                {[1, 2, 3].map((n) => (
                                    <div key={n} className="h-14 rounded-2xl bg-secondary animate-pulse" />
                                ))}
                            </div>
                        ) : periods.length === 0 ? (
                            <div className="rounded-3xl bg-secondary p-6 sm:p-8 text-center flex flex-col items-center gap-2">
                                <h3 className="font-semibold text-foreground text-base">
                                    {es ? 'Empieza registrando tu última regla' : t.noPeriodsYet}
                                </h3>
                                <p className="text-muted-foreground text-sm leading-relaxed max-w-sm">
                                    {es
                                        ? 'Marca los días de sangrado en el calendario. Con 2 o más reglas calcularemos tu regularidad, duración media y fases.'
                                        : t.calendarHint}
                                </p>
                                <button type="button" onClick={() => selectTab('calendar')} className="mt-2 min-h-11 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground">
                                    {es ? 'Marcar en el calendario' : 'Mark on the calendar'}
                                </button>
                            </div>
                        ) : (
                            <>
                                <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                    {statTiles.map((s) => (
                                        <div key={s.label} className={`rounded-2xl px-4 py-3 ${toneCls[s.tone]}`}>
                                            <dt className="text-sm text-muted-foreground">{s.label}</dt>
                                            <dd className="mt-0.5 text-[28px] leading-none font-semibold tracking-[-0.03em] tabular-nums">
                                                {s.value ?? '–'}
                                                {s.value != null && <span className="ml-0.5 text-sm font-normal tracking-normal text-muted-foreground">{t.daysUnit}</span>}
                                            </dd>
                                        </div>
                                    ))}
                                </dl>

                                <ul className="flex flex-col">
                                    {visibleRows.map((period) => {
                                        const start = period.start_date.slice(0, 10);
                                        const startDate = parseLocalDate(start);
                                        const span = cycleSpans.get(start);
                                        const isLatest = start === latestStart;
                                        const len = span?.days ?? (isLatest ? currentDay ?? 0 : 0);
                                        const bleed = periodLength(period);
                                        const open = openId === period.id;
                                        const label = startDate.getFullYear() === today.getFullYear()
                                            ? fmt(startDate)
                                            : `${fmt(startDate)} ${String(startDate.getFullYear()).slice(2)}`;
                                        const days = open ? periodBleedingDays(signs, period) : [];
                                        return (
                                            <li key={period.id}>
                                                <button
                                                    type="button"
                                                    aria-expanded={open}
                                                    onClick={() => { setOpenId(open ? null : period.id); setConfirmId(null); }}
                                                    className="grid w-full grid-cols-[4.75rem_1fr_3.75rem] sm:grid-cols-[6rem_1fr_4.5rem] items-center gap-3 rounded-2xl px-2 py-3 text-left transition-colors hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                                >
                                                    <span className="min-w-0">
                                                        <span className="block text-[15px] font-semibold text-foreground">{label}</span>
                                                        <span className="block text-sm text-muted-foreground">{bleed} d {es ? 'regla' : 'period'}</span>
                                                    </span>
                                                    <span className="relative h-5" aria-hidden>
                                                        <span
                                                            className="absolute -inset-y-2 border-l border-dashed border-foreground/30"
                                                            style={{ left: `${(NORMAL_CYCLE_MAX / scale) * 100}%` }}
                                                        />
                                                        {len > 0 && (
                                                            <span
                                                                className="absolute inset-y-0 left-0 flex origin-left overflow-hidden rounded-full animate-seg-fill"
                                                                style={{ width: `${Math.min(100, (len / scale) * 100)}%` }}
                                                            >
                                                                <span className="h-full shrink-0 bg-rosa" style={{ width: `${Math.min(100, (bleed / len) * 100)}%` }} />
                                                                <span className={`h-full flex-1 ${span ? 'bg-rosa-soft' : ''}`} style={span ? undefined : stripes} />
                                                            </span>
                                                        )}
                                                    </span>
                                                    <span className={`text-right text-[15px] font-semibold tabular-nums ${span ? (outOfRange(span.days) ? 'text-durazno-ink' : 'text-foreground') : 'text-vino'}`}>
                                                        {span ? `${span.days} d` : isLatest && currentDay ? `${es ? 'día' : 'day'} ${currentDay}` : '–'}
                                                    </span>
                                                </button>

                                                {open && (
                                                    <div className="mx-2 mb-3 rounded-2xl bg-secondary p-4 flex flex-wrap items-start justify-between gap-3 animate-fade-in">
                                                        <div className="flex min-w-0 basis-56 grow flex-col gap-1.5">
                                                            <p className="font-semibold text-foreground">
                                                                {period.end_date ? `${fmtFull(period.start_date)} – ${fmtFull(period.end_date)}` : fmtFull(period.start_date)}
                                                            </p>
                                                            <p className="text-sm text-muted-foreground">
                                                                {bleed} {t.daysUnit} {es ? 'de sangrado' : 'bleeding'}
                                                                {span && <> · {t.cycleOfDays} <strong className="font-semibold text-foreground">{span.days} {t.daysUnit}</strong></>}
                                                                {!span && isLatest && currentDay && <> · <strong className="font-semibold text-vino">{t.currentCycleDay} {currentDay}</strong></>}
                                                            </p>
                                                            {days.length > 0 && (
                                                                <ul className="mt-1 flex flex-wrap gap-1.5">
                                                                    {days.map((d) => (
                                                                        <li key={d.date} className={`rounded-full px-2.5 py-1 text-xs font-medium ${d.flow === 'very_heavy' || d.flow === 'heavy' ? 'bg-rosa-soft text-vino' : 'bg-card text-muted-foreground'}`}>
                                                                            {Number(d.date.slice(8))}
                                                                            {d.flow ? ` · ${flowText[d.flow]}` : ''}
                                                                            {d.clots ? (es ? ' · coágulos' : ' · clots') : ''}
                                                                            {d.pain != null ? (es ? ` · dolor ${d.pain}/10` : ` · pain ${d.pain}/10`) : ''}
                                                                        </li>
                                                                    ))}
                                                                </ul>
                                                            )}
                                                        </div>
                                                        {confirmId === period.id ? (
                                                            <div role="group" aria-label={t.deletePeriod} className="flex shrink-0 flex-col items-end gap-1.5">
                                                                <span className="text-sm font-medium text-foreground">{es ? '¿Eliminar este periodo?' : 'Delete this period?'}</span>
                                                                <div className="flex gap-1.5">
                                                                    <button type="button" onClick={() => setConfirmId(null)} autoFocus
                                                                        className="min-h-10 rounded-full bg-card px-4 text-sm font-semibold text-foreground hover:bg-border-separator">
                                                                        {es ? 'Cancelar' : 'Cancel'}
                                                                    </button>
                                                                    <button type="button" onClick={() => deletePeriod(period.id)}
                                                                        className="min-h-10 rounded-full bg-destructive px-4 text-sm font-semibold text-white hover:bg-destructive/90">
                                                                        {es ? 'Eliminar' : 'Delete'}
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        ) : editingPeriod?.id === period.id ? (
                                                            <div className="w-full flex flex-wrap items-end gap-2.5 pt-2 border-t border-border-separator">
                                                                <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                                                                    {es ? 'Inicio' : 'Start'}
                                                                    <input
                                                                        type="date"
                                                                        value={editingPeriod.start}
                                                                        max={toISODate(today)}
                                                                        onChange={(e) => setEditingPeriod((ep) => ep ? { ...ep, start: e.target.value } : ep)}
                                                                        className="min-h-10 rounded-full bg-card border border-border px-3 text-sm text-foreground"
                                                                    />
                                                                </label>
                                                                <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                                                                    {es ? 'Fin' : 'End'}
                                                                    <input
                                                                        type="date"
                                                                        value={editingPeriod.end}
                                                                        min={editingPeriod.start}
                                                                        max={toISODate(today)}
                                                                        onChange={(e) => setEditingPeriod((ep) => ep ? { ...ep, end: e.target.value } : ep)}
                                                                        className="min-h-10 rounded-full bg-card border border-border px-3 text-sm text-foreground"
                                                                    />
                                                                </label>
                                                                <div className="flex gap-1.5 ml-auto">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setEditingPeriod(null)}
                                                                        className="min-h-10 rounded-full bg-card px-4 text-sm font-semibold text-foreground hover:bg-border-separator cursor-pointer"
                                                                    >
                                                                        {es ? 'Cancelar' : 'Cancel'}
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        disabled={savingEdit}
                                                                        onClick={() => void handleSaveEditedPeriod()}
                                                                        className="min-h-10 rounded-full bg-primary hover:bg-primary-hover px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50 cursor-pointer"
                                                                    >
                                                                        {savingEdit ? (es ? 'Guardando…' : 'Saving…') : (es ? 'Guardar' : 'Save')}
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <div className="flex shrink-0 flex-wrap items-center gap-2">
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        setEditingPeriod({
                                                                            id: period.id,
                                                                            start: period.start_date.slice(0, 10),
                                                                            end: (period.end_date ?? period.start_date).slice(0, 10),
                                                                        })
                                                                    }
                                                                    className="min-h-10 shrink-0 inline-flex items-center gap-1.5 rounded-full bg-card px-4 text-sm font-semibold text-foreground hover:bg-border-separator transition-colors cursor-pointer"
                                                                >
                                                                    <Icon name="edit" size={16} />
                                                                    {es ? 'Editar fechas' : 'Edit dates'}
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    disabled={savingEdit}
                                                                    onClick={() => void convertPeriodToUncertain(period)}
                                                                    className="min-h-10 shrink-0 inline-flex items-center gap-1.5 rounded-full bg-card px-4 text-sm font-semibold text-durazno-ink hover:bg-durazno-soft transition-colors cursor-pointer disabled:opacity-50"
                                                                >
                                                                    <Icon name="help" size={16} />
                                                                    {es ? 'Es sangrado incierto' : 'Uncertain bleeding'}
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setConfirmId(period.id)}
                                                                    className="min-h-10 shrink-0 inline-flex items-center gap-1.5 rounded-full bg-card px-4 text-sm font-semibold text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                                                                >
                                                                    <Icon name="delete" size={16} />
                                                                    {t.deletePeriod}
                                                                </button>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </li>
                                        );
                                    })}
                                </ul>

                                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-separator pt-4">
                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-muted-foreground" aria-hidden>
                                        <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-full bg-rosa" />{es ? 'Regla' : 'Period'}</span>
                                        <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-full bg-rosa-soft" />{es ? 'Ciclo' : 'Cycle'}</span>
                                        <span className="flex items-center gap-1.5"><span className="w-4 border-t-2 border-dashed border-foreground/30" />{NORMAL_CYCLE_MAX} {t.daysUnit}</span>
                                    </div>
                                    {filtered.length > ROWS_COLLAPSED && (
                                        <button
                                            type="button"
                                            onClick={toggleShowAll}
                                            className="min-h-11 rounded-full bg-secondary px-5 text-[15px] font-semibold text-foreground hover:bg-border-separator transition-colors"
                                        >
                                            {showAll
                                                ? (es ? 'Ver menos' : 'Show less')
                                                : (es ? `Ver los ${filtered.length} periodos` : `See all ${filtered.length} periods`)}
                                        </button>
                                    )}
                                </div>
                            </>
                        )}
                    </section>}

                {tab === 'history' && periods.length > 0 && (
                    <div>
                        {openPeriodReminder && (
                            <p className="mb-3 flex items-start gap-2 rounded-2xl bg-rosa-soft px-4 py-3 text-sm text-vino">
                                <span className="mt-0.5 shrink-0">💧</span>
                                <span>
                                    {es
                                        ? '¿Ya terminó tu regla? Marca el último día para calcular la duración.'
                                        : 'Has your period ended? Mark the last day to calculate its length.'}
                                </span>
                            </p>
                        )}
                        <CycleAnalysisCard
                            periods={periods}
                            signs={signs}
                            pregnancies={pregnancies}
                            expectsLongGaps={expectsLongGaps(answers)}
                            aside={periods.length >= 2 ? <PremenstrualPatternCard periodStarts={periodStarts} lang={locale} /> : undefined}
                            onQuestionsAdded={() => setDoctorQuestionsToast(true)}
                        />
                        {periods.length >= 3 && (
                            <div className="mt-4">
                                <CycleOverlayCard periods={periods} lang={locale} />
                            </div>
                        )}
                        <div className="mt-4 grid grid-cols-1 gap-4">
                            <LastCycleSummaryCard periods={periods} signs={signs} lang={locale} />
                            <LifeEventsCard lang={locale} />
                            <PerimenopauseCard cycleLengthsDays={estimate.lengths} lang={locale} />
                        </div>
                    </div>
                )}

                {tab === 'relief' && (
                    <div id="pain-relief" className="grid grid-cols-1 gap-4">
                        {periods.length > 0 && (
                            <MenstrualPrepCard
                                estimate={estimate}
                                daysToPeriod={projections[0] ? daysBetween(new Date(), projections[0].periodStart) : null}
                                paused={latestStart ? predictionsPaused(latestStart, pregnancies, toISODate(new Date())) : false}
                                hormonalSuppressed={usesHormonalContraception(answers)}
                                predictionsDisabled={hidePredictions}
                                lang={locale}
                            />
                        )}
                        <ReliefLibraryCard lang={locale} />
                        <MenstrualProductsCard lang={locale} />
                        <EmotionalWellbeingCard lang={locale} />
                    </div>
                )}
                </div>
            </div>
            {pendingDelete && typeof document !== 'undefined' && createPortal(
                <div role="status" className="fixed bottom-24 md:bottom-6 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-4 rounded-full border border-border bg-card py-1 pl-5 pr-1 text-sm shadow-lg">
                    <span className="text-foreground">{es ? 'Periodo eliminado' : 'Period deleted'}</span>
                    <button type="button" onClick={undoDelete} className="min-h-10 rounded-full px-4 font-semibold text-vino hover:bg-rosa-soft">
                        {es ? 'Deshacer' : 'Undo'}
                    </button>
                </div>,
                document.body,
            )}
            {doctorQuestionsToast && typeof document !== 'undefined' && createPortal(
                <div role="status" className={`fixed ${pendingDelete ? 'bottom-36 md:bottom-20' : 'bottom-24 md:bottom-6'} left-1/2 z-[60] flex -translate-x-1/2 items-center gap-4 rounded-full border border-border bg-card py-1 pl-5 pr-1 text-sm shadow-lg`}>
                    <span className="text-foreground">{es ? 'Añadido a tus preguntas para el médico' : 'Added to your doctor questions'}</span>
                    <a href="/visit" className="min-h-10 rounded-full px-4 font-semibold text-vino hover:bg-rosa-soft flex items-center">
                        {es ? 'Ver' : 'View'}
                    </a>
                    <button type="button" onClick={() => setDoctorQuestionsToast(false)} className="size-10 inline-flex items-center justify-center rounded-full text-muted-foreground hover:bg-secondary" aria-label={es ? 'Cerrar' : 'Dismiss'}>
                        <Icon name="close" size={16} />
                    </button>
                </div>,
                document.body,
            )}
        </div>
    );
};

export default PeriodHistory;
