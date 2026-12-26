'use client';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { readCycleHistory } from '@/hooks/useCycleHistory';
import { readDailyLogs, readHabitLogs, readPMOSSymptoms } from '@/lib/sync/readRecords';
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { resolveLastPeriodStart, toISODate } from '@/lib/cycle/cycleEngine';
import type { CycleInfo, DailyLog, PMOSSymptomEntry, Habit, HabitLog } from '@/types';
import type { PMOSOverviewData } from '@/hooks/usePMOSOverview';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { effectiveReportSections, REPORT_RANGES, type ReportRange, type ReportSections } from '@/lib/reports/sections';
import { buildPMOSReport } from './buildPMOSReport';
import type { ReportData } from '@/services/medicalReportService';
import type { ReportPage } from '@/lib/reports/reportLayout';

export interface MedicalReportData {
  userName: string;
  cycleLength: number;
  lastPeriodStart: string | null;
  dailyLogs: DailyLog[];
  pmosEntries: PMOSSymptomEntry[];
  habits: Habit[];
  habitLogs: HabitLog[];
}

/** Daily logs and symptom entries of the last `days` days (today included), or since `sinceDate`. */
export function sliceToRange(data: MedicalReportData, days: number, sinceDate?: string | null): MedicalReportData {
  const from = sinceDate
    ? sinceDate.slice(0, 10)
    : (() => {
        const start = new Date();
        start.setDate(start.getDate() - (days - 1));
        return toISODate(start);
      })();
  return {
    ...data,
    dailyLogs: data.dailyLogs.filter((l) => l.date >= from),
    pmosEntries: data.pmosEntries.filter((e) => e.date >= from),
  };
}

/**
 * Loads what the medical PDF needs and generates it on demand. Shared by the export page
 * and the "Report for your doctor" card in the PMOS kit.
 */
export function useMedicalReport(opts: {
  lang: 'es' | 'en';
  defaultPatient: string;
  overview: PMOSOverviewData | null;
  cycleInfo: CycleInfo | null | undefined;
  /** Care focus printed in the header ("PMOS"), or null. */
  focus?: string | null;
  hideNumbers?: boolean;
}) {
  const recordsRevision = useRecordsRevision();
  const { hideNumbers: prefHideNumbers } = useDisplayPrefs();
  const { lang, defaultPatient, overview, cycleInfo, focus = null } = opts;
  const hideNumbers = opts.hideNumbers ?? prefHideNumbers;
  const [data, setData] = useState<MedicalReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState(false);
  const [unavailable, setUnavailable] = useState<ReportSections | null>(null);

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError(false);
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      const user = session?.user;
      if (!user) { if (live) setLoading(false); return; }
      // The longest selectable range; each report trims to the range the user picks.
      const rangeStart = new Date();
      rangeStart.setDate(rangeStart.getDate() - (Math.max(...REPORT_RANGES) - 1));
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
      const [[configRes, periodsRes], logsRes, pmosRes, habitsRes, habitLogsRes] = await Promise.all([
        readCycleHistory(user.id),
        readDailyLogs(user.id, toISODate(rangeStart), toISODate(new Date())),
        readPMOSSymptoms(user.id, toISODate(rangeStart), toISODate(new Date())),
        supabase.from('habits').select('*').eq('user_id', user.id).eq('active', true),
        readHabitLogs(user.id, toISODate(sevenDaysAgo), toISODate(new Date())),
      ]);
      if (!live) return;
      setUnavailable({
        cycle: !!(configRes.error || periodsRes.error), pattern: !!(configRes.error || periodsRes.error),
        daily: !!logsRes.error, symptoms: !!(logsRes.error || pmosRes.error), habits: !!(habitsRes.error || habitLogsRes.error),
        medications: false, labs: false, hirsutism: false, history: false, questions: false, wellbeing: false,
      });
      setData({
        userName: user.user_metadata?.full_name || user.email || defaultPatient,
        cycleLength: configRes.data?.cycle_length ?? 28,
        lastPeriodStart: resolveLastPeriodStart((periodsRes.data ?? []).map((period) => period.start_date), configRes.data?.last_period_start),
        dailyLogs: (logsRes.data as DailyLog[]) ?? [],
        pmosEntries: (pmosRes.data as PMOSSymptomEntry[]) ?? [],
        habits: (habitsRes.data as Habit[]) ?? [],
        habitLogs: (habitLogsRes.data as HabitLog[]) ?? [],
      });
      setLoading(false);
    })().catch(() => { if (live) { setData(null); setError(true); setLoading(false); } });
    return () => { live = false; };
  }, [defaultPatient, recordsRevision]);

  /** Everything the PDF needs for these sections, including the PMOS extras. */
  const load = useCallback(async (sections: ReportSections, rangeDays: number, sinceLastVisit?: string | null) => {
    const activeSections = effectiveReportSections(sections, true, hideNumbers);
    if (!data || loading || !Object.values(activeSections).some(Boolean)) return null;
    if ((!overview && (activeSections.medications || activeSections.labs || activeSections.hirsutism)) ||
        (overview?.unavailable && (Object.keys(overview.unavailable) as (keyof typeof overview.unavailable)[])
          .some((key) => overview.unavailable?.[key] && activeSections[key]))) {
      throw new Error('Report records are unavailable');
    }
    if (unavailable && (Object.keys(unavailable) as (keyof ReportSections)[]).some((key) => unavailable[key] && activeSections[key])) {
      throw new Error("Report records are unavailable");
    }
    const [service, { default: jsPDF }] = await Promise.all([import('@/services/medicalReportService'), import('jspdf')]);
    const pmos = overview ? await buildPMOSReport(overview, activeSections.wellbeing, lang, rangeDays, activeSections) : undefined;
    const input: ReportData = {
      ...sliceToRange(data, rangeDays, sinceLastVisit),
      rangeDays,
      sinceLastVisit: sinceLastVisit ?? null,
      sections: activeSections,
      hideNumbers,
      lang,
      pmos,
      focus,
      cycleInfo: cycleInfo ?? null,
      today: toISODate(new Date()),
      generatedAt: new Date().toLocaleDateString(lang === 'es' ? 'es-ES' : 'en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
    };
    return { service, jsPDF, input };
  }, [data, overview, cycleInfo, lang, focus, loading, unavailable, hideNumbers]);

  const generate = useCallback(async (sections: ReportSections, rangeDays: ReportRange | number = 30, sinceLastVisit?: string | null) => {
    setError(false);
    setGenerating(true);
    try {
      const ready = await load(sections, rangeDays, sinceLastVisit);
      if (!ready) return false;
      ready.service.generateMedicalReport(ready.input, ready.jsPDF);
      return true;
    } catch {
      setError(true);
      return false;
    } finally {
      setGenerating(false);
    }
  }, [load]);

  /** The same PDF as a file, ready to hand to another app. Null when it could not be made. */
  const prepare = useCallback(async (sections: ReportSections, rangeDays: ReportRange | number = 30, sinceLastVisit?: string | null): Promise<File | null> => {
    setError(false);
    setGenerating(true);
    try {
      const ready = await load(sections, rangeDays, sinceLastVisit);
      return ready ? ready.service.buildMedicalReportFile(ready.input, ready.jsPDF) : null;
    } catch {
      setError(true);
      return null;
    } finally {
      setGenerating(false);
    }
  }, [load]);

  /** A4 pages exactly as the PDF will draw them, for the on-screen preview. */
  const preview = useCallback(async (sections: ReportSections, rangeDays: ReportRange | number = 30, sinceLastVisit?: string | null): Promise<ReportPage[] | null> => {
    const ready = await load(sections, rangeDays, sinceLastVisit);
    return ready ? ready.service.buildReportPages(ready.input, ready.jsPDF).pages : null;
  }, [load]);

  return { data, loading, generating, error, generate, prepare, preview };
}
