'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { useMedications } from '@/hooks/useMedications';
import { usePMOSMetrics } from '@/hooks/usePMOSMetrics';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { weightSeries } from '@/lib/health/dailyMeasurements';
import { isOnMetformin } from '@/lib/pmos/metformin';
import { bloodPressureCategory } from '@/lib/pmos/metrics';
import { bmi } from '@/lib/pmos/screening';
import { readScreeningOverrides } from '@/lib/pmos/screeningOverrides';
import { supabase } from '@/lib/supabase';
import { summarizePendingGlucoseControl } from '../todaySummary';

interface LabRow {
    date: string;
    marker: string;
    value: number;
}

/**
 * Reminder for the periodic glucose lab check, only from the day it is due. A date agreed with a
 * clinician or an exam waiting for its result takes priority. Renders nothing while loading or if
 * the lab results could not be read, so it never reports a check as pending by mistake.
 */
export const GlucoseReminder: React.FC<{ userId: string; heightCm: number | null; today: string; lang: 'es' | 'en' }> = ({ userId, heightCm, today, lang }) => {
    const { entries, healthWeights, loading: metricsLoading } = usePMOSMetrics();
    const { medications, loading: medsLoading } = useMedications();
    const revision = useRecordsRevision();
    const [labs, setLabs] = useState<LabRow[] | null>(null);

    useEffect(() => {
        let cancelled = false;
        void (async () => {
            const { data, error } = await supabase.from('lab_results').select('date,marker,value').eq('user_id', userId);
            if (cancelled) return;
            setLabs(error || !data ? null : data.map((r) => ({ date: String(r.date).slice(0, 10), marker: String(r.marker), value: Number(r.value) })));
        })().catch(() => { if (!cancelled) setLabs(null); });
        return () => { cancelled = true; };
    }, [userId, revision]);

    const notice = useMemo(() => {
        if (!labs || metricsLoading || medsLoading) return null;
        const pressure = entries.filter((m) => m.systolic != null && m.diastolic != null).sort((a, b) => a.date.localeCompare(b.date));
        const latest = pressure.at(-1);
        return summarizePendingGlucoseControl({
            labs,
            bloodPressureDates: pressure.map((m) => m.date),
            onMetformin: isOnMetformin(medications),
            risk: {
                bmi: bmi(heightCm, weightSeries(entries, healthWeights).at(-1)?.value ?? null),
                highBloodPressure: !!latest && ['stage1', 'stage2'].includes(bloodPressureCategory(Number(latest.systolic), Number(latest.diastolic))),
            },
            overrides: readScreeningOverrides(userId),
        }, today, lang);
    }, [labs, metricsLoading, medsLoading, entries, healthWeights, medications, heightCm, userId, today, lang]);

    if (notice?.status !== 'due') return null;
    return (
        <Link href={notice.href} className="flex items-center gap-3 rounded-[28px] bg-durazno-soft px-5 sm:px-7 py-4 text-base text-durazno-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            <Icon name="science" size={22} />
            <span className="flex-1 min-w-0">{notice.message}</span>
            <span className="shrink-0 font-semibold underline underline-offset-4">{lang === 'es' ? 'Ver análisis' : 'See labs'}</span>
        </Link>
    );
};
