'use client';

import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { useLanguage } from '@/i18n/LanguageContext';
import { useGuest } from '@/hooks/useGuest';
import { usePMOSSymptoms } from '@/hooks/usePMOSSymptoms';
import { useMedications, localDateString } from '@/hooks/useMedications';
import { usePMOSMetrics } from '@/hooks/usePMOSMetrics';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { useAppStore } from '@/stores/appStore';
import { supabase } from '@/lib/supabase';
import { weightSeries } from '@/lib/health/dailyMeasurements';
import { bloodPressureCategory } from '@/lib/pmos/metrics';
import { isOnMetformin } from '@/lib/pmos/metformin';
import { scoresFromEntry, symptomLabel } from '@/lib/pmos/symptomCatalog';
import { bmi } from '@/lib/pmos/screening';
import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';
import { dashboardText } from '../dashboardText';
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
        collapse: 'Ocultar resumen SOMP',
        expand: 'Mostrar resumen SOMP',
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
        markDose: (name: string, time: string) => `Marcar ${name} (${time})`,
        allTaken: 'Todas las tomas de hoy listas',
        medError: 'No se pudo guardar la toma.',
        medChecklist: 'Checklist',
        medChecklistAria: 'Abrir checklist de medicación',
        addMed: 'Añadir medicación',
        glucoseTitle: 'Glucosa post-comida · última',
        guestGlucoseValue: '112 mg/dL',
        guestGlucoseSub: 'Desayuno · 120 min después',
        glucoseView: 'Ver lecturas',
        glucoseLog: 'Registrar glucosa',
        viewKit: 'Kit SOMP',
    },
    en: {
        title: 'Today’s PMOS snapshot',
        collapse: 'Collapse PMOS snapshot',
        expand: 'Expand PMOS snapshot',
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
        markDose: (name: string, time: string) => `Take ${name} (${time})`,
        allTaken: 'All doses taken today',
        medError: 'Could not save dose.',
        medChecklist: 'Checklist',
        medChecklistAria: 'Open medication checklist',
        addMed: 'Add medication',
        glucoseTitle: 'Post-meal glucose · latest',
        guestGlucoseValue: '112 mg/dL',
        guestGlucoseSub: 'Breakfast · 120 min after',
        glucoseView: 'View readings',
        glucoseLog: 'Log glucose',
        viewKit: 'PMOS kit',
    },
} as const;

const PILL_BTN =
    'self-start inline-flex items-center min-h-10 px-4 rounded-full bg-muted border border-border/70 text-foreground text-xs font-semibold hover:bg-segmented transition-colors cursor-pointer';

interface LabRow {
    date: string;
    marker: string;
    value: number;
}

export const PmosDailySummaryCard: React.FC<{
    heightCm?: number | null;
    onOpenGuestCheckin?: () => void;
}> = ({ heightCm = null, onOpenGuestCheckin }) => {
    const { language } = useLanguage();
    const lang = language === 'es' ? 'es' : 'en';
    const text = dashboardText[lang];
    const c = COPY[lang];
    const { isGuest } = useGuest();
    const userId = useAppStore((s) => s.user?.id ?? null);
    const authReady = useAppStore((s) => s.authReady);
    const recordsRevision = useRecordsRevision();

    const { entries: metricEntries, healthWeights, loading: metricsLoading } = usePMOSMetrics();
    const meds = useMedications();
    const { todayEntry, loading: symLoading } = usePMOSSymptoms(14);
    const [labs, setLabs] = useState<LabRow[]>([]);
    const [labsLoadedFor, setLabsLoadedFor] = useState<string | null>(null);
    const [open, setOpen] = useState(true);
    const [busyDose, setBusyDose] = useState(false);
    const [doseErr, setDoseErr] = useState(false);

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

    const glucoseValue = isGuest ? c.guestGlucoseValue : metricsLoading ? '…' : glucose.valueLabel;
    const glucoseSub = isGuest
        ? c.guestGlucoseSub
        : metricsLoading
            ? null
            : [glucose.contextLabel, glucose.dateLabel].filter(Boolean).join(' · ') || null;

    const medsValue = isGuest ? c.guestMedsValue : meds.loading ? '…' : medsSummary.label;
    const medsSub = isGuest ? c.guestMedsSub : meds.loading ? null : medsSummary.detail;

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

    const collapsedPreview = [
        symptomValue !== '…' ? symptomValue : null,
        medsValue !== '…' ? medsValue : null,
        glucoseValue !== '…' ? glucoseValue : null,
    ].filter(Boolean).join(' · ');

    return (
        <section
            aria-labelledby={headingId}
            className="bg-card rounded-[28px] border border-border p-5 sm:p-6 flex flex-col gap-4"
        >
            <h2 id={headingId} className="text-[17px] sm:text-[18px] font-semibold tracking-tight text-foreground">
                <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={bodyId}
                    aria-label={open ? `${c.title}: ${c.collapse}` : `${c.title}: ${c.expand}`}
                    onClick={toggleOpen}
                    className="w-full min-h-10 flex items-center justify-between gap-3 text-left rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary cursor-pointer"
                >
                    <span className="min-w-0 flex-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                        <span className="inline-flex items-center gap-2 shrink-0">
                            <Icon name="monitoring" size={18} className="text-vino" />
                            <span>{c.title}</span>
                        </span>
                        {!open && collapsedPreview && (
                            <span className="text-xs font-normal text-muted-foreground truncate tabular-nums">
                                {collapsedPreview}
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
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                    <div className="rounded-2xl bg-background/55 dark:bg-background/40 border border-border/80 p-4 sm:p-5 flex flex-col justify-between gap-4 min-w-0">
                        <div className="flex flex-col gap-3 min-w-0">
                            <div className="flex items-center gap-2.5 min-w-0">
                                <span className="size-10 rounded-full bg-rosa-soft text-vino flex items-center justify-center shrink-0" aria-hidden="true">
                                    <Icon name="monitor_heart" size={18} />
                                </span>
                                <p className="text-xs font-medium text-muted-foreground truncate">{c.symptomsTitle}</p>
                            </div>
                            <div className="min-w-0 flex flex-col gap-0.5">
                                <p className="text-base font-semibold text-foreground leading-snug truncate">{symptomValue}</p>
                                {symptomSub && (
                                    <p className="text-xs text-muted-foreground truncate">{symptomSub}</p>
                                )}
                            </div>
                        </div>
                        {isGuest ? (
                            <button
                                type="button"
                                onClick={onOpenGuestCheckin}
                                className={PILL_BTN}
                            >
                                {text.logCta}
                            </button>
                        ) : (
                            <Link
                                href="/log#log-card-symptoms"
                                className={PILL_BTN}
                            >
                                {hasRatings ? c.edit : c.rate}
                            </Link>
                        )}
                    </div>

                    <div className="rounded-2xl bg-background/55 dark:bg-background/40 border border-border/80 p-4 sm:p-5 flex flex-col justify-between gap-4 min-w-0">
                        <div className="flex flex-col gap-3 min-w-0">
                            <div className="flex items-center gap-2.5 min-w-0">
                                <span className="size-10 rounded-full bg-verde-soft text-verde-ink flex items-center justify-center shrink-0" aria-hidden="true">
                                    <Icon name="medication" size={18} />
                                </span>
                                <p className="text-xs font-medium text-muted-foreground truncate">{c.medsTitle}</p>
                            </div>
                            <div className="min-w-0 flex flex-col gap-0.5">
                                <p className="text-base font-semibold text-foreground leading-snug tabular-nums truncate">{medsValue}</p>
                                {medsSub && (
                                    <p className="text-xs text-muted-foreground truncate">{medsSub}</p>
                                )}
                                {doseErr && <p role="alert" className="text-xs text-destructive">{c.medError}</p>}
                            </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            {isGuest ? (
                                <Link href="/pmos" className={PILL_BTN}>
                                    {c.viewKit}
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

                    <div className="rounded-2xl bg-background/55 dark:bg-background/40 border border-border/80 p-4 sm:p-5 flex flex-col justify-between gap-4 min-w-0">
                        <div className="flex flex-col gap-3 min-w-0">
                            <div className="flex items-center gap-2.5 min-w-0">
                                <span className="size-10 rounded-full bg-durazno-soft text-durazno-ink flex items-center justify-center shrink-0" aria-hidden="true">
                                    <Icon name="glucose" size={18} />
                                </span>
                                <p className="text-xs font-medium text-muted-foreground truncate">{c.glucoseTitle}</p>
                            </div>
                            <div className="min-w-0 flex flex-col gap-0.5">
                                <p className="text-base font-semibold text-foreground leading-snug tabular-nums truncate">{glucoseValue}</p>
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

                {pendingGlucose && (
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
