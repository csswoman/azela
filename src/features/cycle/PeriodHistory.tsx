import { CYCLE_CHANGED_EVENT, RECORDS_REFRESH_EVENT } from '@/lib/sync/recordEvents';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '@/lib/supabase';
import { useLanguage } from '@/i18n/LanguageContext';
import { usesHormonalContraception, expectsLongGaps, cycleProfile } from '@/features/setup/onboarding';
import { useOnboardingAnswers } from '@/hooks/useOnboardingAnswers';
import { MenstrualPrepCard } from './MenstrualPrepCard';
import { EmotionalWellbeingCard } from './EmotionalWellbeingCard';
import { MenstrualProductsCard } from './MenstrualProductsCard';
import { Icon } from '@/components/ui/Icon';
import { linkBtn, primaryBtn, softPill } from '@/components/ui/classes';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { PeriodDayCalendar, type CalendarMode } from '@/components/PeriodDayCalendar';
import {
    addDays, daysBetween, estimateCycle, explainConfidence, groupDaysIntoPeriods, parseLocalDate, projectCycles, toISODate,
} from '@/lib/cycle/cycleEngine';
import { middleOf, possiblePeriodDays } from '@/lib/cycle/cycleView';
import type { CycleInterval } from '@/lib/cycle/patternsView';
import { detectTemperatureShift, readingsInCycle } from '@/lib/cycle/fertilitySigns';
import { useCycleSigns } from '@/hooks/useCycleSigns';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { usePregnancies } from '@/hooks/usePregnancies';
import { predictionsPaused } from '@/lib/cycle/pregnancy';
import { FlowQuickEditor } from './components/FlowQuickEditor';
import { isUncertainBleeding, withUncertainBleeding } from '@/lib/cycle/bleeding';
import { EstimateCard } from './view/EstimateCard';
import { HistoryTab } from './view/HistoryTab';
import { PeriodListDialog, type Period } from './view/PeriodListDialog';
import { ReliefCard } from './view/ReliefCard';
import { daysText } from './view/shared';

const SIGNS_FROM = toISODate(addDays(new Date(), -400));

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
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    // A period waiting for its undo window to close is hidden everywhere.
    const periods = useMemo(() => rawPeriods.filter((p) => p.id !== pendingDelete?.id), [rawPeriods, pendingDelete]);
    const [configLength, setConfigLength] = useState<number | null>(null);
    const [selectedDays, setSelectedDays] = useState<string[]>([]);
    const [saving, setSaving] = useState(false);
    const [loadingPeriods, setLoadingPeriods] = useState(true);
    const [listOpen, setListOpen] = useState(false);
    /** Month the calendar opens on when sent there to look for a missing period. */
    const [calendarMonth, setCalendarMonth] = useState<Date | undefined>();
    const [startedToday, setStartedToday] = useState<string | null>(null);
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
        setCalendarMonth(undefined);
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

    const startToday = async () => {
        const iso = toISODate(new Date());
        setSaving(true);
        setErrorMsg(null);
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error('User not found');
            const { error } = await supabase.rpc('save_period_history', { p_user_id: user.id, p_periods: [{ user_id: user.id, start_date: iso, end_date: null }] });
            if (error) throw error;
            setSelectedDays((days) => days.filter((d) => d !== iso));
            setStartedToday(iso);
            window.dispatchEvent(new Event(CYCLE_CHANGED_EVENT));
            await fetchPeriods();
        } catch {
            setErrorMsg(es ? 'No se pudo guardar el periodo. Inténtalo de nuevo.' : 'Could not save the period. Please try again.');
        } finally {
            setSaving(false);
        }
    };
    const undoStartToday = () => {
        const period = rawPeriods.find((p) => p.start_date.slice(0, 10) === startedToday);
        setStartedToday(null);
        if (period) void commitDelete(period);
    };
    useEffect(() => {
        if (!startedToday) return;
        const id = setTimeout(() => setStartedToday(null), 8000);
        return () => clearTimeout(id);
    }, [startedToday]);

    const savePeriodDates = async (id: string, start: string, end: string): Promise<boolean> => {
        setErrorMsg(null);
        if (!start || (end && end < start)) {
            setErrorMsg(es ? 'La fecha de fin no puede ser anterior al inicio.' : 'End date cannot be before start date.');
            return false;
        }
        const duplicate = periods.some((p) => p.id !== id && p.start_date.slice(0, 10) === start);
        if (duplicate) {
            setErrorMsg(es ? 'Ya existe otro periodo que empieza en esa fecha.' : 'Another period already starts on that date.');
            return false;
        }
        setSavingEdit(true);
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) return false;
            const { error } = await supabase
                .from('periods')
                .update({ start_date: start, end_date: end && end !== start ? end : null })
                .eq('id', id)
                .eq('user_id', session.user.id);
            if (error) throw error;
            window.dispatchEvent(new Event(CYCLE_CHANGED_EVENT));
            await fetchPeriods();
            return true;
        } catch {
            setErrorMsg(es ? 'No se pudieron actualizar las fechas. Inténtalo de nuevo.' : 'Could not update dates. Please try again.');
            return false;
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

    const firstYear = periods.reduce<number | null>((min, p) => { const y = Number(p.start_date.slice(0, 4)); return min === null || y < min ? y : min; }, null);
    const currentDay = latestStart ? daysBetween(parseLocalDate(latestStart), today) + 1 : null;

    const paused = predictionsPaused(latestStart, pregnancies, toISODate(today));
    // Nothing useful to say about "today" while the calculations are paused by a pregnancy.
    const showToday = !loadingPeriods && (periods.length === 0 || (!paused && (!!next || hidePredictions)));
    const canStartToday = !savedDays.includes(toISODate(today)) && (currentDay === null || currentDay > 10);
    const showPrep = periods.length > 0 && !paused && !usesHormonalContraception(answers);
    const addMissing = (cycle: CycleInterval) => {
        selectTab('calendar');
        setCalendarMode('period');
        setCalendarMonth(middleOf(cycle.start, cycle.length));
    };
    const openReminder = periods.length > 0 && openPeriodReminder && (
        <p className="flex items-center gap-3 rounded-[20px] bg-rosa-soft px-4 py-3 text-sm text-vino">
            <Icon name="water_drop" weight="fill" size={18} className="shrink-0" />
            {es ? '¿Ya terminó tu regla? Marca el último día para calcular la duración.' : 'Has your period ended? Mark the last day to calculate its length.'}
        </p>
    );
    const modeHint = {
        period: savedDays.length > 0
            ? (es ? 'Toca un día de regla guardado para anotar la intensidad del sangrado o el dolor.' : 'Tap a saved period day to log bleeding intensity or pain.')
            : (es ? 'Toca el primer día de la regla y luego el último para marcar el rango.' : t.calendarHint),
        spotting: es ? 'Toca un día para marcar o quitar manchado (sangrado leve fuera de la regla). Se guarda al momento y no cuenta como regla.' : 'Tap a day to add or remove spotting (light bleeding outside your period). It saves right away and does not count as a period.',
        uncertain: es ? '¿No sabes si fue regla o sangrado intermenstrual? Márcalo aquí: se guarda sin alterar la duración ni las predicciones hasta que lo confirmes.' : 'Not sure whether it was a period or mid-cycle bleeding? Mark it here: it saves without affecting cycle lengths or predictions until you confirm.',
        sex: es ? 'Toca un día para marcar o quitar una relación sexual. Se guarda al momento y solo tú puedes verlo. Para añadir detalles (protección, número de veces) usa el registro diario.' : 'Tap a day to add or remove sexual activity. It saves right away and only you can see it. Add details (protection, times) in the daily log.',
    }[calendarMode];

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
                                {es ? `duración habitual ${daysText(estimate.cycleLength, locale)}` : `usual length ${daysText(estimate.cycleLength, locale)}`}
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
                    <div role="alert" className="flex items-start justify-between gap-3 rounded-[20px] bg-destructive/10 px-4 py-3 text-sm text-foreground">
                        <span>{errorMsg}</span>
                        <button type="button" onClick={() => setErrorMsg(null)} className="shrink-0 min-h-11 px-2 font-semibold text-foreground">{es ? 'Cerrar' : 'Dismiss'}</button>
                    </div>
                )}

                <div id="cycle-panel" role="tabpanel" aria-labelledby={`cycle-tab-${tab}`} className="flex flex-col gap-3 sm:gap-4">
                {tab === 'calendar' && (
                    <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-12">
                        {showToday && (
                            <div className="min-w-0 lg:col-span-5">
                                <EstimateCard
                                    estimate={estimate} info={confidenceInfo} next={next} start={latestStart} day={currentDay} today={today}
                                    hidden={hidePredictions} onHide={(hide) => void updateDisplayPrefs({ hidePredictions: hide })}
                                    hormonal={usesHormonalContraception(answers)} wantsPregnancy={answers.goal === 'fertility'} ovulationUnconfirmed={showSompFertileNote}
                                    canStartToday={canStartToday} saving={saving} onStartToday={() => void startToday()}
                                />
                            </div>
                        )}
                        <section aria-labelledby="cycle-log-title" className={`flex min-w-0 flex-col gap-4 rounded-card bg-card p-4 sm:p-6 ${showToday ? 'lg:col-span-7' : 'lg:col-span-12'}`}>
                            <div className="flex items-center gap-1">
                                <h2 id="cycle-log-title" className="text-xl font-semibold tracking-tight text-foreground">{es ? 'Registrar' : 'Log'}</h2>
                                <InfoTooltip label={es ? 'Cómo marcar días' : 'How to mark days'} className="!-my-2 !size-11">
                                    <p>{es
                                        ? 'Toca el primer día de sangrado y luego el último: se rellena el rango (hasta 10 días). Toca un día marcado para quitarlo.'
                                        : 'Tap the first bleeding day, then the last: the range fills in (up to 10 days). Tap a marked day to remove it.'}</p>
                                    <p>{es
                                        ? 'Toca un día de regla ya guardado para anotar la intensidad del sangrado y el dolor.'
                                        : 'Tap a saved period day to log bleeding intensity and pain.'}</p>
                                    <p className="text-[13px] text-muted-foreground">{es
                                        ? 'Los días futuros solo muestran predicciones y no se pueden marcar.'
                                        : 'Future days only show predictions and cannot be marked.'}</p>
                                </InfoTooltip>
                            </div>
                            <div role="group" aria-label={es ? 'Qué marcar' : 'What to mark'} className="-mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 scrollbar-hide sm:-mx-6 sm:px-6">
                                {([
                                    { id: 'period', icon: 'water_drop', es: 'Regla', en: 'Period' },
                                    { id: 'spotting', icon: 'grain', es: 'Manchado', en: 'Spotting' },
                                    { id: 'uncertain', icon: 'help', es: 'Incierto', en: 'Uncertain' },
                                    { id: 'sex', icon: 'favorite', es: 'Intimidad', en: 'Sex' },
                                ] as const).map((m) => (
                                    <button key={m.id} type="button" aria-pressed={calendarMode === m.id} onClick={() => setCalendarMode(m.id)} className={`${softPill(calendarMode === m.id)} inline-flex shrink-0 items-center gap-1.5`}>
                                        <Icon name={m.icon} size={17} />{m[locale]}
                                    </button>
                                ))}
                            </div>

                            <PeriodDayCalendar
                                key={calendarMonth ? toISODate(calendarMonth) : 'now'}
                                initialMonth={calendarMonth}
                                className="max-w-none"
                                selected={selectedDays}
                                onChange={setSelectedDays}
                                saved={savedDays}
                                fertileDays={fertileDays}
                                ovulationDays={ovulationDays}
                                possibleDays={possiblePeriodDays(next, today)}
                                mode={calendarMode}
                                onMarkerToggle={toggleMarker}
                                onSavedDayClick={setFlowDay}
                                flowByDay={flowByDay}
                                spottingDays={spottingDays}
                                uncertainDays={uncertainDays}
                                sexDays={sexDays}
                                confirmedOvulationDays={Array.from(confirmedOvulations.values())}
                            />

                            {calendarMode === 'period' && flowDay && (
                                <FlowQuickEditor lang={locale} sign={signFor(flowDay)} onSave={saveSign} onClose={() => setFlowDay(null)} />
                            )}
                            {calendarMode !== 'period' && signsError ? (
                                <p className="text-sm font-semibold text-destructive" role="alert">{es ? 'No se pudo guardar el registro. Inténtalo de nuevo.' : 'Could not save this entry. Please try again.'}</p>
                            ) : calendarMode !== 'period' && signFeedback ? (
                                <p className="text-sm font-semibold text-verde-ink" role="status">{signFeedback}</p>
                            ) : (calendarMode !== 'period' || (!flowDay && selectedDays.length === 0)) && (
                                <p className="text-sm text-muted-foreground text-pretty">{modeHint}</p>
                            )}
                            {calendarMode === 'period' && selectedDays.length > 0 && (
                                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-[20px] bg-secondary py-2 pl-4 pr-2">
                                    <div className="flex min-w-0 flex-wrap items-center gap-x-3 text-[15px] font-semibold text-foreground">
                                        <span role="status">{daysText(selectedDays.length, locale)}{periodsFound > 1 && `, ${periodsFound} ${t.periodPlural}`}</span>
                                        <button type="button" onClick={() => setSelectedDays([])} className={linkBtn}>{t.clearSelection}</button>
                                    </div>
                                    <button type="button" onClick={handleSaveDays} disabled={saving} className={primaryBtn}>
                                        {saving && <Icon name="progress_activity" size={18} className="animate-spin" />}
                                        {saving ? (es ? 'Guardando…' : 'Saving…') : (es ? 'Guardar' : 'Save')}
                                    </button>
                                </div>
                            )}
                            {openReminder}
                        </section>
                    </div>
                )}

                {tab === 'history' && (loadingPeriods && rawPeriods.length === 0 ? (
                    <div className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-12" aria-busy="true" aria-label={es ? 'Cargando periodos…' : 'Loading periods…'}>
                        {['lg:col-span-8', 'lg:col-span-4', 'lg:col-span-12'].map((c) => <div key={c} className={`h-64 animate-pulse rounded-card bg-card ${c}`} />)}
                    </div>
                ) : !latestStart || currentDay === null ? (
                    <div className="flex flex-col items-center gap-2 rounded-card bg-card p-8 text-center">
                        <span className="mb-1 grid size-16 place-items-center rounded-full bg-rosa-soft text-vino"><Icon name="water_drop" size={30} /></span>
                        <h2 className="text-xl font-semibold tracking-tight text-foreground">{es ? 'Empieza registrando tu última regla' : t.noPeriodsYet}</h2>
                        <p className="max-w-sm text-sm text-muted-foreground text-pretty">{es
                            ? 'Marca los días de sangrado en el calendario. Con 2 o más reglas calcularemos tu regularidad, duración media y fases.'
                            : t.calendarHint}</p>
                        <button type="button" onClick={() => selectTab('calendar')} className={`${primaryBtn} mt-2`}>{es ? 'Marcar en el calendario' : 'Mark on the calendar'}</button>
                    </div>
                ) : (
                    <>
                        {openReminder}
                        <HistoryTab
                            lang={locale} periods={periods} signs={signs} pregnancies={pregnancies} estimate={estimate} latestStart={latestStart} currentDay={currentDay}
                            expectsLongGaps={expectsLongGaps(answers)} onQuestionsAdded={() => setDoctorQuestionsToast(true)}
                            onSeeAll={() => { setErrorMsg(null); setListOpen(true); }} onAddMissing={addMissing}
                        />
                    </>
                ))}

                {tab === 'relief' && (
                    <div id="pain-relief" className="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-12">
                        <ReliefCard lang={locale} className={showPrep ? 'lg:col-span-7' : 'lg:col-span-12'} />
                        {showPrep && (
                            <MenstrualPrepCard
                                className="lg:col-span-5"
                                estimate={estimate}
                                daysToPeriod={next ? daysBetween(new Date(), next.periodStart) : null}
                                paused={paused}
                                hormonalSuppressed={usesHormonalContraception(answers)}
                                predictionsDisabled={hidePredictions}
                                lang={locale}
                            />
                        )}
                        <MenstrualProductsCard lang={locale} className="lg:col-span-6" />
                        <EmotionalWellbeingCard lang={locale} className="lg:col-span-6" />
                    </div>
                )}
                </div>
            </div>
            {listOpen && periods.length > 0 && (
                <PeriodListDialog
                    lang={locale} periods={periods} spans={cycleSpans} signs={signs} latestStart={latestStart} currentDay={currentDay}
                    busy={savingEdit} error={errorMsg} notice={signFeedback}
                    onSaveDates={savePeriodDates} onMarkUncertain={convertPeriodToUncertain} onDelete={deletePeriod}
                    onClose={() => { setListOpen(false); setErrorMsg(null); }}
                />
            )}
            {startedToday && !pendingDelete && typeof document !== 'undefined' && createPortal(
                <div role="status" className="fixed bottom-24 md:bottom-6 left-1/2 z-[60] flex w-max max-w-[calc(100vw-32px)] -translate-x-1/2 items-center gap-2 rounded-full bg-foreground py-1 pl-5 pr-1 text-sm text-background">
                    <span>{es ? 'Regla guardada desde hoy' : 'Period saved from today'}</span>
                    <button type="button" onClick={undoStartToday} className="min-h-11 cursor-pointer rounded-full px-4 font-semibold underline underline-offset-2">{es ? 'Deshacer' : 'Undo'}</button>
                </div>,
                document.body,
            )}
            {pendingDelete && typeof document !== 'undefined' && createPortal(
                <div role="status" className="fixed bottom-24 md:bottom-6 left-1/2 z-[60] flex w-max max-w-[calc(100vw-32px)] -translate-x-1/2 items-center gap-2 rounded-full bg-foreground py-1 pl-5 pr-1 text-sm text-background">
                    <span>{es ? 'Periodo eliminado' : 'Period deleted'}</span>
                    <button type="button" onClick={undoDelete} className="min-h-11 cursor-pointer rounded-full px-4 font-semibold underline underline-offset-2">
                        {es ? 'Deshacer' : 'Undo'}
                    </button>
                </div>,
                document.body,
            )}
            {doctorQuestionsToast && typeof document !== 'undefined' && createPortal(
                <div role="status" className={`fixed ${pendingDelete ? 'bottom-36 md:bottom-20' : 'bottom-24 md:bottom-6'} left-1/2 z-[60] flex w-max max-w-[calc(100vw-32px)] -translate-x-1/2 items-center gap-2 rounded-full bg-foreground py-1 pl-5 pr-1 text-sm text-background`}>
                    <span>{es ? 'Añadido a tus preguntas para el médico' : 'Added to your doctor questions'}</span>
                    <a href="/visit" className="min-h-11 cursor-pointer rounded-full px-4 font-semibold underline underline-offset-2 flex items-center">
                        {es ? 'Ver' : 'View'}
                    </a>
                    <button type="button" onClick={() => setDoctorQuestionsToast(false)} className="size-11 inline-flex cursor-pointer items-center justify-center rounded-full" aria-label={es ? 'Cerrar' : 'Dismiss'}>
                        <Icon name="close" size={16} />
                    </button>
                </div>,
                document.body,
            )}
        </div>
    );
};

export default PeriodHistory;
