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
        collapse: 'Ocultar resumen SOMP',
        expand: 'Mostrar resumen SOMP',
        glucoseLabel: 'Última glucosa',
        medsLabel: 'Tomas de hoy',
        symptomLabel: 'Síntoma más severo',
        viewKit: 'Kit SOMP',
        guestGlucoseValue: '112 mg/dL',
        guestGlucoseContext: 'post-desayuno, 120 min después',
        guestMedsValue: '1 de 2 tomadas',
        guestMedsContext: 'Ejemplo · próxima 20:00',
        guestSymptomValue: 'Cansancio · Leve',
        guestSymptomContext: 'Dato de ejemplo',
    },
    en: {
        title: 'Today’s PMOS snapshot',
        collapse: 'Collapse PMOS snapshot',
        expand: 'Expand PMOS snapshot',
        glucoseLabel: 'Latest glucose',
        medsLabel: 'Doses today',
        symptomLabel: 'Most severe symptom',
        viewKit: 'PMOS kit',
        guestGlucoseValue: '112 mg/dL',
        guestGlucoseContext: 'post-breakfast, 120 min after',
        guestMedsValue: '1 of 2 taken',
        guestMedsContext: 'Sample · next 20:00',
        guestSymptomValue: 'Fatigue · Mild',
        guestSymptomContext: 'Sample data',
    },
} as const;

interface LabRow {
    date: string;
    marker: string;
    value: number;
}

export const PmosDailySummaryCard: React.FC<{ heightCm?: number | null }> = ({ heightCm = null }) => {
    const { language } = useLanguage();
    const lang = language === 'es' ? 'es' : 'en';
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

    const glucoseValue = isGuest ? c.guestGlucoseValue : metricsLoading ? '…' : glucose.valueLabel;
    const glucoseSub = isGuest
        ? c.guestGlucoseContext
        : metricsLoading
            ? null
            : [glucose.contextLabel, glucose.dateLabel].filter(Boolean).join(' · ') || null;

    const medsValue = isGuest ? c.guestMedsValue : meds.loading ? '…' : medsSummary.label;
    const medsSub = isGuest ? c.guestMedsContext : meds.loading ? null : medsSummary.detail;

    const symptomValue = isGuest ? c.guestSymptomValue : symLoading ? '…' : symptomSummary.label;
    const symptomSub = isGuest ? c.guestSymptomContext : symLoading ? null : symptomSummary.detail;

    const collapsedPreview = [
        glucoseValue !== '…' ? glucoseValue : null,
        medsValue !== '…' ? medsValue : null,
        symptomValue !== '…' ? symptomValue : null,
    ].filter(Boolean).join(' · ');

    return (
        <section
            aria-labelledby={headingId}
            className="bg-card rounded-[28px] border border-border px-4 py-3 sm:px-5 sm:py-3.5 flex flex-col gap-3"
        >
            <h2 id={headingId} className="text-sm font-semibold text-foreground">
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

            <div id={bodyId} hidden={!open} className={open ? 'flex flex-col gap-2.5' : undefined}>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    <Link
                        href="/pmos?tab=labs"
                        className="flex items-start gap-3 rounded-2xl bg-muted/70 px-3.5 py-2.5 min-h-11 hover:bg-segmented transition-colors min-w-0"
                    >
                        <Icon name="glucose" size={18} className="text-durazno-ink shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-muted-foreground">{c.glucoseLabel}</p>
                            <p className="text-sm font-semibold text-foreground tabular-nums truncate">{glucoseValue}</p>
                            {glucoseSub && (
                                <p className="text-xs text-muted-foreground truncate">{glucoseSub}</p>
                            )}
                        </div>
                    </Link>

                    <Link
                        href="/log?tab=meds"
                        className="flex items-start gap-3 rounded-2xl bg-muted/70 px-3.5 py-2.5 min-h-11 hover:bg-segmented transition-colors min-w-0"
                    >
                        <Icon name="medication" size={18} className="text-verde-ink shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-muted-foreground">{c.medsLabel}</p>
                            <p className="text-sm font-semibold text-foreground tabular-nums truncate">{medsValue}</p>
                            {medsSub && (
                                <p className="text-xs text-muted-foreground truncate">{medsSub}</p>
                            )}
                        </div>
                    </Link>

                    <Link
                        href="/log#log-card-symptoms"
                        className="flex items-start gap-3 rounded-2xl bg-muted/70 px-3.5 py-2.5 min-h-11 hover:bg-segmented transition-colors min-w-0"
                    >
                        <Icon name="monitor_heart" size={18} className="text-vino shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-muted-foreground">{c.symptomLabel}</p>
                            <p className="text-sm font-semibold text-foreground truncate">{symptomValue}</p>
                            {symptomSub && (
                                <p className="text-xs text-muted-foreground truncate">{symptomSub}</p>
                            )}
                        </div>
                    </Link>
                </div>

                {pendingGlucose && (
                    <Link
                        href={pendingGlucose.href}
                        className="flex items-center justify-between gap-3 rounded-2xl bg-durazno-soft/75 text-durazno-ink px-3.5 py-2 min-h-10 text-xs font-medium hover:bg-durazno-soft transition-colors"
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
