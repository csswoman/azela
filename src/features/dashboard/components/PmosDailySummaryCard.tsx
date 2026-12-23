'use client';

import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { useLanguage } from '@/i18n/LanguageContext';
import { useGuest } from '@/hooks/useGuest';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { usePMOSSymptoms } from '@/hooks/usePMOSSymptoms';
import { useMedications, localDateString } from '@/hooks/useMedications';
import { usePMOSMetrics } from '@/hooks/usePMOSMetrics';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import type { TodayCheckinState } from '@/hooks/useTodayCheckin';
import { useAppStore } from '@/stores/appStore';
import { supabase } from '@/lib/supabase';
import { weightSeries } from '@/lib/health/dailyMeasurements';
import { bloodPressureCategory } from '@/lib/pmos/metrics';
import { isOnMetformin } from '@/lib/pmos/metformin';
import { scoresFromEntry, symptomLabel } from '@/lib/pmos/symptomCatalog';
import { addDays, parseLocalDate, toISODate } from '@/lib/cycle/cycleEngine';
import { useSymptomDetails } from '@/features/health/pmos/useConfiguredSymptoms';
import {
    SYMPTOM_STATUS_OPTIONS,
    formatSymptomList,
    getPreviousDayActiveSymptoms,
    resolveSeverityFromStatus,
    type PreviousDaySymptom,
    type SymptomChangeStatus,
} from '@/lib/pmos/symptomTracking';
import { bmi } from '@/lib/pmos/screening';
import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';
import {
    summarizeLatestGlucose,
    summarizeMostSevereSymptomToday,
    summarizePendingGlucoseControl,
    summarizeTodayMedications,
} from '../todaySummary';

const COLLAPSE_KEY = 'pmos_daily_summary_open';

const COPY = {
    es: {
        title: 'Resumen SOMP de hoy',
        defaultTitle: 'Resumen de hoy',
        collapse: 'Ocultar resumen',
        expand: 'Mostrar resumen',
        symptomsTitle: 'Síntomas y piel hoy',
        guestSymptoms: 'Fatiga leve · piel estable',
        guestSymptomSub: 'Síntoma más severo: Cansancio · Leve',
        mostSeverePrefix: 'Síntoma más severo',
        noSymptoms: 'Sin molestias en los síntomas evaluados',
        unrated: 'Síntomas sin evaluar',
        edit: 'Editar síntomas',
        rate: 'Registrar síntomas',
        medsTitle: 'Medicación',
        guestMedsValue: '1 de 2 tomadas',
        guestMedsSub: 'Próxima toma a las 20:00',
        medsPendingHidden: 'Dosis pendiente hoy',
        medsNoneHidden: 'Sin pauta activa',
        markDose: (name: string, time: string) => `Marcar ${name} (${time})`,
        allTaken: 'Todas las tomas de hoy listas',
        medError: 'No se pudo guardar la toma.',
        medChecklist: 'Checklist',
        medChecklistAria: 'Abrir checklist de medicación',
        addMed: 'Añadir medicación',
        glucoseTitle: 'Glucosa post-comida · última',
        guestGlucoseValue: '112 mg/dL',
        guestGlucoseSub: 'Desayuno · 120 min después',
        glucoseHiddenLogged: 'Lectura registrada',
        glucoseHiddenEmpty: 'Sin lecturas recientes',
        glucoseView: 'Ver lecturas',
        glucoseLog: 'Registrar glucosa',
        viewKit: 'SOMP',
        checkinTitle: 'Cómo te sientes hoy',
        moodLabel: 'Ánimo',
        moods: ['Tranquila', 'Con energía', 'Cansada', 'Sensible'],
        energyLabel: 'Energía hoy',
        energies: [
            { label: 'Baja', value: 3 },
            { label: 'Media', value: 6 },
            { label: 'Alta', value: 9 },
        ],
        saving: 'Guardando…',
        saved: 'Guardado',
        guestSaved: 'Guardado en esta sesión',
        checkinError: 'No se pudo guardar. Intenta de nuevo.',
        fullLog: 'Registro completo',
        createAccount: 'Crear cuenta para guardar',
    },
    en: {
        title: 'Today’s PMOS snapshot',
        defaultTitle: 'Today’s summary',
        collapse: 'Collapse summary',
        expand: 'Expand summary',
        symptomsTitle: 'Symptoms & skin today',
        guestSymptoms: 'Mild fatigue · stable skin',
        guestSymptomSub: 'Most severe symptom: Fatigue · Mild',
        mostSeverePrefix: 'Most severe symptom',
        noSymptoms: 'No symptoms among those rated',
        unrated: 'Symptoms not rated',
        edit: 'Edit symptoms',
        rate: 'Log symptoms',
        medsTitle: 'Medication',
        guestMedsValue: '1 of 2 doses taken',
        guestMedsSub: 'Next dose at 20:00',
        medsPendingHidden: 'Dose pending today',
        medsNoneHidden: 'No active schedule',
        markDose: (name: string, time: string) => `Take ${name} (${time})`,
        allTaken: 'All doses taken today',
        medError: 'Could not save dose.',
        medChecklist: 'Checklist',
        medChecklistAria: 'Open medication checklist',
        addMed: 'Add medication',
        glucoseTitle: 'Post-meal glucose · latest',
        guestGlucoseValue: '112 mg/dL',
        guestGlucoseSub: 'Breakfast · 120 min after',
        glucoseHiddenLogged: 'Reading logged',
        glucoseHiddenEmpty: 'No recent readings',
        glucoseView: 'View readings',
        glucoseLog: 'Log glucose',
        viewKit: 'PMOS',
        checkinTitle: 'How you feel today',
        moodLabel: 'Mood',
        moods: ['Calm', 'Energized', 'Tired', 'Sensitive'],
        energyLabel: 'Energy today',
        energies: [
            { label: 'Low', value: 3 },
            { label: 'Medium', value: 6 },
            { label: 'High', value: 9 },
        ],
        saving: 'Saving…',
        saved: 'Saved',
        guestSaved: 'Saved for this session',
        checkinError: 'Could not save. Please try again.',
        fullLog: 'Full log',
        createAccount: 'Create account to save',
    },
} as const;

const PILL_BTN =
    'self-start xl:self-center shrink-0 inline-flex items-center min-h-10 px-4 rounded-full bg-muted border border-border/70 text-foreground text-xs font-semibold hover:bg-segmented transition-colors cursor-pointer';

const CHIP_BASE =
    'inline-flex items-center min-h-10 px-3 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer';

interface LabRow {
    date: string;
    marker: string;
    value: number;
}

export interface GuestCheckinDraft {
    mood: string | null;
    energy: number | null;
}

export const PmosDailySummaryCard: React.FC<{
    heightCm?: number | null;
    userName?: string;
    isPmos?: boolean;
    checkin: TodayCheckinState;
    guestCheckin?: GuestCheckinDraft;
    onGuestCheckinChange?: (next: GuestCheckinDraft) => void;
    onPromptSignup?: () => void;
}> = ({ heightCm = null, userName, isPmos = true, checkin, guestCheckin, onGuestCheckinChange, onPromptSignup }) => {
    const { language } = useLanguage();
    const lang = language === 'es' ? 'es' : 'en';
    const c = COPY[lang];
    const cardTitle = isPmos ? c.title : c.defaultTitle;
    const { isGuest } = useGuest();
    const { hideNumbers } = useDisplayPrefs();
    const userId = useAppStore((s) => s.user?.id ?? null);
    const authReady = useAppStore((s) => s.authReady);
    const recordsRevision = useRecordsRevision();

    const { entries: metricEntries, healthWeights, loading: metricsLoading } = usePMOSMetrics();
    const meds = useMedications();
    const { todayEntry, entryFor, saveForDate, loading: symLoading } = usePMOSSymptoms(14);
    const { detailsFor: symptomDetailsFor, updateDetail: updateSymptomDetail } = useSymptomDetails();
    const [labs, setLabs] = useState<LabRow[]>([]);
    const [labsLoadedFor, setLabsLoadedFor] = useState<string | null>(null);
    const [open, setOpen] = useState(true);
    const [busyDose, setBusyDose] = useState(false);
    const [doseErr, setDoseErr] = useState(false);
    const [savingCheckin, setSavingCheckin] = useState(false);
    const [checkinErr, setCheckinErr] = useState(false);
    const [checkinSavedNow, setCheckinSavedNow] = useState(false);

    const headingId = useId();
    const bodyId = useId();
    const today = localDateString();

    useEffect(() => {
        if (!authReady) return;
        const saved = readUserJson(userId, COLLAPSE_KEY);
        setOpen(typeof saved === 'boolean' ? saved : true);
    }, [authReady, userId]);

    const toggleOpen = useCallback(() => {
        setOpen((prev) => {
            const next = !prev;
            if (authReady) writeUserJson(userId, COLLAPSE_KEY, next);
            return next;
        });
    }, [authReady, userId]);

    useEffect(() => {
        if (!authReady || !userId || isGuest) {
            setLabs([]);
            setLabsLoadedFor(null);
            return;
        }
        let cancelled = false;
        (async () => {
            const { data, error } = await supabase
                .from('lab_results')
                .select('date,marker,value')
                .eq('user_id', userId);
            if (cancelled) return;
            if (error || !data) {
                setLabs([]);
            } else {
                setLabs(
                    data.map((r) => ({
                        date: String(r.date).slice(0, 10),
                        marker: String(r.marker),
                        value: Number(r.value),
                    })),
                );
            }
            setLabsLoadedFor(userId);
        })().catch(() => {
            if (!cancelled) {
                setLabs([]);
                setLabsLoadedFor(userId);
            }
        });
        return () => {
            cancelled = true;
        };
    }, [authReady, userId, isGuest, recordsRevision]);

    const glucose = useMemo(
        () => summarizeLatestGlucose(metricEntries, today, lang),
        [metricEntries, today, lang],
    );

    const medsSummary = useMemo(
        () => summarizeTodayMedications(meds.todayDoses, meds.isTaken, lang),
        [meds.todayDoses, meds.isTaken, lang],
    );

    const symptomSummary = useMemo(
        () => summarizeMostSevereSymptomToday(todayEntry, lang),
        [todayEntry, lang],
    );

    const pendingGlucose = useMemo(() => {
        if (isGuest || !userId || labsLoadedFor !== userId || metricsLoading || meds.loading) return null;
        const bpRows = metricEntries
            .filter((m) => m.systolic != null && m.diastolic != null)
            .sort((a, b) => a.date.localeCompare(b.date));
        const lastBp = bpRows.at(-1);
        const latestWeightKg = weightSeries(metricEntries, healthWeights).at(-1)?.value ?? null;
        return summarizePendingGlucoseControl(
            {
                labs,
                bloodPressureDates: metricEntries.filter((m) => m.systolic != null).map((m) => m.date),
                onMetformin: isOnMetformin(meds.medications),
                risk: {
                    bmi: bmi(heightCm, latestWeightKg),
                    highBloodPressure: !!lastBp && ['stage1', 'stage2'].includes(
                        bloodPressureCategory(Number(lastBp.systolic), Number(lastBp.diastolic)),
                    ),
                },
            },
            today,
            lang,
        );
    }, [isGuest, userId, labsLoadedFor, metricsLoading, meds.loading, meds.medications, metricEntries, healthWeights, labs, heightCm, today, lang]);

    const scores = useMemo(() => scoresFromEntry(todayEntry ?? {}), [todayEntry]);
    const yesterdayIso = useMemo(
        () => toISODate(addDays(parseLocalDate(today), -1)),
        [today],
    );
    const yesterdaySymptoms = useMemo(
        () => (isGuest ? [] : getPreviousDayActiveSymptoms(entryFor(yesterdayIso), lang)),
        [entryFor, isGuest, lang, yesterdayIso],
    );
    const todayDetails = useMemo(
        () => symptomDetailsFor(today),
        [symptomDetailsFor, today],
    );
    const [savingFollowUp, setSavingFollowUp] = useState(false);

    const handleFollowUp = async (item: PreviousDaySymptom, status: SymptomChangeStatus) => {
        if (isGuest || savingFollowUp) return;
        setSavingFollowUp(true);
        setCheckinErr(false);
        try {
            const nextScore = resolveSeverityFromStatus(item.previousSeverity, status);
            const nextScores = { ...scores, [item.key]: nextScore };
            const ok = await saveForDate(today, nextScores);
            if (ok) {
                updateSymptomDetail(today, item.key, {
                    status,
                    interference: status === 'resolved' ? undefined : todayDetails[item.key]?.interference,
                });
                setCheckinSavedNow(true);
            } else {
                setCheckinErr(true);
            }
        } catch {
            setCheckinErr(true);
        } finally {
            setSavingFollowUp(false);
        }
    };
    const activeSymptoms = useMemo(() => {
        return Object.entries(scores)
            .filter(([, v]) => typeof v === 'number' && v > 0)
            .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
            .map(([k]) => symptomLabel(k, lang));
    }, [scores, lang]);
    const hasRatings = Object.keys(scores).length > 0;

    const nextDose = useMemo(
        () => meds.todayDoses.find((d) => !meds.isTaken(d.med.id, d.time)) ?? null,
        [meds],
    );

    const handleMarkNext = async () => {
        if (!nextDose || busyDose) return;
        setBusyDose(true);
        setDoseErr(false);
        try {
            await meds.setTaken(nextDose.med.id, nextDose.time, true);
        } catch {
            setDoseErr(true);
        } finally {
            setBusyDose(false);
        }
    };

    const glucoseValue = hideNumbers
        ? (isGuest || glucose.hasReading ? c.glucoseHiddenLogged : c.glucoseHiddenEmpty)
        : isGuest
            ? c.guestGlucoseValue
            : metricsLoading ? '…' : glucose.valueLabel;
    const glucoseSub = hideNumbers
        ? null
        : isGuest
            ? c.guestGlucoseSub
            : metricsLoading
                ? null
                : [glucose.contextLabel, glucose.dateLabel].filter(Boolean).join(' · ') || null;

    const medsValue = hideNumbers
        ? (isGuest ? c.medsPendingHidden : meds.loading ? '…' : nextDose ? c.medsPendingHidden : meds.todayDoses.length > 0 ? c.allTaken : c.medsNoneHidden)
        : isGuest
            ? c.guestMedsValue
            : meds.loading ? '…' : medsSummary.label;
    const medsSub = hideNumbers
        ? null
        : isGuest
            ? c.guestMedsSub
            : meds.loading ? null : medsSummary.detail;

    const symptomValue = isGuest
        ? c.guestSymptoms
        : symLoading
            ? '…'
            : activeSymptoms.length > 0
                ? `${activeSymptoms.slice(0, 2).join(' · ')}${activeSymptoms.length > 2 ? ` +${activeSymptoms.length - 2}` : ''}`
                : hasRatings ? c.noSymptoms : c.unrated;

    const symptomSub = isGuest
        ? c.guestSymptomSub
        : symLoading
            ? null
            : symptomSummary.status === 'active'
                ? `${c.mostSeverePrefix}: ${symptomSummary.label}`
                : symptomSummary.detail;

    const activeMood = isGuest ? (guestCheckin?.mood ?? null) : checkin.log.mood;
    const rawEnergy = isGuest ? (guestCheckin?.energy ?? null) : checkin.log.energyLevel;
    const activeEnergy = rawEnergy == null ? null : rawEnergy <= 3 ? 3 : rawEnergy <= 6 ? 6 : 9;

    const handlePickMood = async (mood: string) => {
        setCheckinErr(false);
        if (isGuest) {
            onGuestCheckinChange?.({ mood, energy: guestCheckin?.energy ?? null });
            setCheckinSavedNow(true);
            return;
        }
        setSavingCheckin(true);
        try {
            await checkin.save({ mood });
            setCheckinSavedNow(true);
        } catch {
            setCheckinErr(true);
        } finally {
            setSavingCheckin(false);
        }
    };

    const handlePickEnergy = async (value: number) => {
        setCheckinErr(false);
        if (isGuest) {
            onGuestCheckinChange?.({ mood: guestCheckin?.mood ?? null, energy: value });
            setCheckinSavedNow(true);
            return;
        }
        setSavingCheckin(true);
        try {
            await checkin.save({ energyLevel: value });
            setCheckinSavedNow(true);
        } catch {
            setCheckinErr(true);
        } finally {
            setSavingCheckin(false);
        }
    };

    const collapsedItems = [
        activeMood,
        symptomValue !== '…' ? symptomValue : null,
        medsValue !== '…' ? medsValue : null,
        glucoseValue !== '…' ? glucoseValue : null,
    ].filter((item): item is string => Boolean(item));

    return (
        <section
            aria-labelledby={headingId}
            className="bg-card rounded-[28px] p-4 sm:p-5 flex flex-col gap-3"
        >
            <h2 id={headingId} className="text-[17px] sm:text-[18px] font-semibold tracking-tight text-foreground">
                <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={bodyId}
                    aria-label={open ? `${cardTitle}: ${c.collapse}` : `${cardTitle}: ${c.expand}`}
                    onClick={toggleOpen}
                    className="w-full min-h-10 flex items-center justify-between gap-3 text-left rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary cursor-pointer"
                >
                    <span className="min-w-0 flex-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span className="shrink-0">{cardTitle}</span>
                        {!open && collapsedItems.length > 0 && (
                            <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-normal text-muted-foreground tabular-nums">
                                {collapsedItems.map((item, idx) => (
                                    <span key={`${idx}-${item}`} className="whitespace-nowrap">
                                        {item}{idx < collapsedItems.length - 1 && <span aria-hidden="true" className="ml-2">·</span>}
                                    </span>
                                ))}
                            </span>
                        )}
                    </span>
                    <Icon
                        name="expand_more"
                        size={20}
                        className={`shrink-0 text-muted-foreground motion-safe:transition-transform ${open ? 'rotate-180' : ''}`}
                    />
                </button>
            </h2>

            <div id={bodyId} hidden={!open} className={open ? 'flex flex-col gap-3' : undefined}>
                <div className="rounded-2xl bg-background/55 dark:bg-background/40 border border-border/80 px-3.5 py-2.5 sm:px-4 sm:py-3 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2 min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                            <p className="text-xs font-semibold text-foreground truncate">
                                {userName
                                    ? (lang === 'es' ? `¿Cómo te sientes hoy, ${userName}?` : `How are you feeling today, ${userName}?`)
                                    : c.checkinTitle}
                            </p>
                            {savingCheckin ? (
                                <span role="status" className="text-xs font-medium text-muted-foreground shrink-0">{c.saving}</span>
                            ) : checkinSavedNow || (!isGuest && (activeMood || activeEnergy != null)) ? (
                                <span role="status" className="inline-flex items-center gap-1 text-xs font-semibold text-verde-ink shrink-0">
                                    <Icon name="check_circle" size={14} />
                                    {isGuest ? c.guestSaved : c.saved}
                                </span>
                            ) : null}
                        </div>
                        {isGuest ? (
                            (activeMood || activeEnergy != null) && onPromptSignup ? (
                                <button
                                    type="button"
                                    onClick={onPromptSignup}
                                    className="min-h-10 inline-flex items-center px-1.5 text-xs font-semibold text-vino hover:underline cursor-pointer shrink-0"
                                >
                                    {c.createAccount}
                                </button>
                            ) : null
                        ) : (
                            <Link
                                href="/log"
                                className="min-h-10 inline-flex items-center gap-1 px-1.5 text-xs font-semibold text-vino hover:underline shrink-0"
                            >
                                {c.fullLog} <Icon name="arrow_forward" size={14} />
                            </Link>
                        )}
                    </div>
                    <div className="flex flex-col lg:flex-row lg:flex-wrap lg:items-center lg:justify-between gap-2 lg:gap-x-4">
                        <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xs font-medium text-muted-foreground shrink-0">{c.moodLabel}</span>
                            <div className="flex flex-wrap items-center gap-1.5 py-0.5" role="group" aria-label={c.moodLabel}>
                                {c.moods.map((m) => {
                                    const selected = activeMood === m;
                                    return (
                                        <button
                                            key={m}
                                            type="button"
                                            aria-pressed={selected}
                                            disabled={savingCheckin}
                                            onClick={() => handlePickMood(m)}
                                            className={`${CHIP_BASE} ${selected ? 'bg-rosa-soft border-[1.5px] border-primary text-vino' : 'bg-muted border border-border/70 text-foreground hover:bg-segmented'}`}
                                        >
                                            {m}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                        <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xs font-medium text-muted-foreground shrink-0">{c.energyLabel}</span>
                            <div className="flex flex-wrap items-center gap-1.5 py-0.5" role="group" aria-label={c.energyLabel}>
                                {c.energies.map((e) => {
                                    const selected = activeEnergy === e.value;
                                    return (
                                        <button
                                            key={e.value}
                                            type="button"
                                            aria-pressed={selected}
                                            disabled={savingCheckin}
                                            onClick={() => handlePickEnergy(e.value)}
                                            className={`${CHIP_BASE} ${selected ? 'bg-rosa-soft border-[1.5px] border-primary text-vino' : 'bg-muted border border-border/70 text-foreground hover:bg-segmented'}`}
                                        >
                                            {e.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                    {checkinErr && (
                        <p role="alert" className="text-xs text-destructive">{c.checkinError}</p>
                    )}

                    {!isGuest && yesterdaySymptoms.length > 0 && (
                        <div className="border-t border-border/70 pt-2.5 mt-0.5 flex flex-col gap-2.5">
                            <p className="text-xs text-muted-foreground">
                                {lang === 'es'
                                    ? `Ayer registraste ${formatSymptomList(yesterdaySymptoms.map((s) => s.label), lang)}.`
                                    : `Yesterday you logged ${formatSymptomList(yesterdaySymptoms.map((s) => s.label), lang)}.`}
                            </p>
                            <div className="flex flex-col gap-2">
                                {yesterdaySymptoms.map((item) => {
                                    const currentScore = scores[item.key];
                                    const effectiveStatus =
                                        todayDetails[item.key]?.status ?? (currentScore === 0 ? 'resolved' : undefined);
                                    return (
                                        <div key={item.key} className="flex flex-col gap-1.5">
                                            <span className="text-xs font-semibold text-foreground">{item.label}</span>
                                            <div className="flex flex-wrap gap-1.5" role="group" aria-label={item.label}>
                                                {SYMPTOM_STATUS_OPTIONS.map((opt) => {
                                                    const selected = effectiveStatus === opt.value;
                                                    return (
                                                        <button
                                                            key={opt.value}
                                                            type="button"
                                                            aria-pressed={selected}
                                                            disabled={savingFollowUp}
                                                            onClick={() => handleFollowUp(item, opt.value)}
                                                            className={`${CHIP_BASE} ${
                                                                selected
                                                                    ? opt.value === 'resolved'
                                                                        ? 'bg-verde-soft border border-verde text-verde-ink'
                                                                        : 'bg-rosa-soft border-[1.5px] border-primary text-vino'
                                                                    : 'bg-muted border border-border/70 text-foreground hover:bg-segmented'
                                                            }`}
                                                        >
                                                            {opt[lang]}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                            <Link
                                href="/log#log-card-symptoms"
                                className="self-start inline-flex items-center gap-1 min-h-8 text-xs font-semibold text-vino hover:underline"
                            >
                                <Icon name="add" size={14} />
                                {lang === 'es' ? 'Registrar otro síntoma' : 'Log another symptom'}
                            </Link>
                        </div>
                    )}
                </div>

                <div className="flex md:grid md:grid-cols-3 xl:grid-cols-1 gap-2.5 md:gap-3 xl:gap-2 overflow-x-auto snap-x snap-mandatory scrollbar-hide">
                    <div className="min-w-[235px] sm:min-w-[255px] md:min-w-0 shrink-0 snap-start rounded-2xl bg-background/55 dark:bg-background/40 border border-border/80 p-3.5 sm:p-4 flex flex-col justify-between gap-3 xl:flex-row xl:items-center xl:py-3">
                        <div className="flex flex-col gap-2 min-w-0 xl:flex-1 xl:gap-1">
                            <div className="flex items-center gap-2 min-w-0">
                                <span className="size-8 rounded-full bg-rosa-soft text-vino flex items-center justify-center shrink-0" aria-hidden="true">
                                    <Icon name="monitor_heart" size={16} />
                                </span>
                                <p className="text-xs font-medium text-muted-foreground truncate">{c.symptomsTitle}</p>
                            </div>
                            <div className="min-w-0 flex flex-col gap-0.5">
                                <p className="text-sm sm:text-base font-semibold text-foreground leading-snug truncate">{symptomValue}</p>
                                {symptomSub && (
                                    <p className="text-xs text-muted-foreground truncate">{symptomSub}</p>
                                )}
                            </div>
                        </div>
                        <Link
                            href="/log#log-card-symptoms"
                            className={PILL_BTN}
                        >
                            {!isGuest && hasRatings ? c.edit : c.rate}
                        </Link>
                    </div>

                    <div className="min-w-[235px] sm:min-w-[255px] md:min-w-0 shrink-0 snap-start rounded-2xl bg-background/55 dark:bg-background/40 border border-border/80 p-3.5 sm:p-4 flex flex-col justify-between gap-3 xl:flex-row xl:items-center xl:py-3">
                        <div className="flex flex-col gap-2 min-w-0 xl:flex-1 xl:gap-1">
                            <div className="flex items-center gap-2 min-w-0">
                                <span className="size-8 rounded-full bg-verde-soft text-verde-ink flex items-center justify-center shrink-0" aria-hidden="true">
                                    <Icon name="medication" size={16} />
                                </span>
                                <p className="text-xs font-medium text-muted-foreground truncate">{c.medsTitle}</p>
                            </div>
                            <div className="min-w-0 flex flex-col gap-0.5">
                                <p className="text-sm sm:text-base font-semibold text-foreground leading-snug tabular-nums truncate">{medsValue}</p>
                                {medsSub && (
                                    <p className="text-xs text-muted-foreground truncate">{medsSub}</p>
                                )}
                                {doseErr && <p role="alert" className="text-xs text-destructive">{c.medError}</p>}
                            </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 xl:justify-end xl:max-w-[60%]">
                            {isGuest ? (
                                <Link href={isPmos ? '/pmos' : '/log'} className={PILL_BTN}>
                                    {isPmos ? c.viewKit : c.fullLog}
                                </Link>
                            ) : nextDose ? (
                                <>
                                    <button
                                        type="button"
                                        onClick={handleMarkNext}
                                        disabled={busyDose}
                                        className="inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-full bg-verde-soft text-verde-ink text-xs font-semibold hover:opacity-90 disabled:opacity-60 cursor-pointer transition-opacity max-w-full"
                                    >
                                        <Icon name="check" size={15} />
                                        <span className="truncate">{c.markDose(nextDose.med.name, nextDose.time)}</span>
                                    </button>
                                    <Link
                                        href="/log?tab=meds"
                                        aria-label={c.medChecklistAria}
                                        className={PILL_BTN}
                                    >
                                        {c.medChecklist}
                                    </Link>
                                </>
                            ) : (
                                <Link href="/log?tab=meds" className={PILL_BTN}>
                                    {meds.todayDoses.length === 0 ? c.addMed : c.medChecklist}
                                </Link>
                            )}
                        </div>
                    </div>

                    <div className="min-w-[235px] sm:min-w-[255px] md:min-w-0 shrink-0 snap-start rounded-2xl bg-background/55 dark:bg-background/40 border border-border/80 p-3.5 sm:p-4 flex flex-col justify-between gap-3 xl:flex-row xl:items-center xl:py-3">
                        <div className="flex flex-col gap-2 min-w-0 xl:flex-1 xl:gap-1">
                            <div className="flex items-center gap-2 min-w-0">
                                <span className="size-8 rounded-full bg-durazno-soft text-durazno-ink flex items-center justify-center shrink-0" aria-hidden="true">
                                    <Icon name="glucose" size={16} />
                                </span>
                                <p className="text-xs font-medium text-muted-foreground truncate">{c.glucoseTitle}</p>
                            </div>
                            <div className="min-w-0 flex flex-col gap-0.5">
                                <p className="text-sm sm:text-base font-semibold text-foreground leading-snug tabular-nums truncate">{glucoseValue}</p>
                                {glucoseSub && (
                                    <p className="text-xs text-muted-foreground truncate">{glucoseSub}</p>
                                )}
                            </div>
                        </div>
                        <Link href="/pmos?tab=labs" className={PILL_BTN}>
                            {isGuest || glucose.hasReading ? c.glucoseView : c.glucoseLog}
                        </Link>
                    </div>
                </div>

                {isPmos && pendingGlucose && (
                    <Link
                        href={pendingGlucose.href}
                        className="flex items-center justify-between gap-3 rounded-2xl bg-durazno-soft/75 text-durazno-ink px-4 py-2.5 min-h-10 text-xs font-medium hover:bg-durazno-soft transition-colors"
                    >
                        <span className="flex items-center gap-2 min-w-0">
                            <Icon name="schedule" size={16} className="shrink-0" />
                            <span className="truncate">{pendingGlucose.message}</span>
                        </span>
                        <span className="shrink-0 font-semibold">
                            {c.viewKit} <span aria-hidden="true">→</span>
                        </span>
                    </Link>
                )}
            </div>
        </section>
    );
};
