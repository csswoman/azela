import { formatObservationForReport, observationFields, observationTableMissing, type VisitObservation } from '@/lib/pmos/visitObservations';
import { readContinuityState, sortQuestionsByPriority } from '@/lib/pmos/visitContinuity';
import { buildLabTrends } from '@/lib/reports/labTrends';
import type { ReportSections } from '@/lib/reports/sections';
import { supabase } from '@/lib/supabase';
import type { PMOSOverviewData } from '@/hooks/usePMOSOverview';
import type { PMOSReportExtra, ReportLang } from '@/services/medicalReportService';
import { adherence, instructionLabel, medicationStart, toLocalISO } from '@/lib/medications/schedule';
import { ovulationHistory, periodGap } from '@/lib/pmos/cycleStatus';
import { analyzeCycles, cycleHealthFlags } from '@/lib/cycle/cycleAnalysis';
import { periodBleedingDays } from '@/lib/cycle/bleeding';
import { parseLocalDate, toISODate } from '@/lib/cycle/cycleEngine';
import { cyclePairs } from '@/lib/cycle/pregnancy';
import { forecastNextPeriod } from '@/lib/pmos/periodForecast';
import {
  bloodPressureCategory, derivedSeries, effectiveRange, FAI_HIGH, formatRange, freeAndrogenIndex, homaIr, LAB_MARKERS, markerStatus, type LabMarker,
} from '@/lib/pmos/metrics';
import { phenotype, PHENOTYPE_INFO, type DiagnosisCriteria } from '@/lib/pmos/diagnosis';
import { effectLabel, SEVERITY_LABELS } from '@/lib/pmos/sideEffects';
import { scoreWellbeing, type FGArea, type WellbeingAnswers } from '@/lib/pmos/wellbeing';
import { groupMealGlucose, summarizePostMealRange } from '@/lib/pmos/mealGlucose';

const BP_TEXT = {
  en: { normal: 'normal', elevated: 'elevated', stage1: 'high (stage 1)', stage2: 'high (stage 2)' },
  es: { normal: 'normal', elevated: 'elevada', stage1: 'alta (etapa 1)', stage2: 'alta (etapa 2)' },
};
const DAYS = { en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], es: ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'] };
const CRITERIA_TEXT: Record<ReportLang, Record<keyof DiagnosisCriteria, string>> = {
  en: { irregular_cycles: 'irregular cycles or no ovulation', clinical_hyperandrogenism: 'clinical androgen excess', biochemical_hyperandrogenism: 'high androgens on labs', polycystic_ovaries: 'polycystic ovaries on ultrasound' },
  es: { irregular_cycles: 'ciclos irregulares o sin ovulación', clinical_hyperandrogenism: 'exceso de andrógenos clínico', biochemical_hyperandrogenism: 'andrógenos altos en análisis', polycystic_ovaries: 'ovarios poliquísticos en ecografía' },
};

/** Collects the PMOS follow-up sections of the PDF report. Missing tables just leave sections out. */
export async function buildPMOSReport(data: PMOSOverviewData, includeWellbeing: boolean, lang: ReportLang = 'es', rangeDays = 30, sections?: ReportSections): Promise<PMOSReportExtra> {
  const { data: { session } } = await supabase.auth.getSession();
  const uid = session?.user?.id;
  const rows = async <T,>(section: keyof ReportSections, q: PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> => {
    if (!uid || (sections && !sections[section])) return [];
    const { data: d, error } = await q;
    if (error && sections?.[section]) throw new Error('Report section unavailable: ' + section);
    return error ? [] : ((d as T[]) ?? []);
  };
  const includedObservations = async (): Promise<VisitObservation[]> => {
    if (!uid || sections?.questions === false) return [];
    const { data: observations, error } = await supabase.from('visit_observations').select(observationFields)
      .eq('user_id', uid).eq('include_in_report', true).order('created_at');
    if (error && !observationTableMissing(error)) throw new Error('Report observations unavailable');
    return observations ?? [];
  };
  const [hirsutism, wellbeing, questions, bp, dxRows, eventRows, effectRows, observations] = await Promise.all([
    rows<{ date: string; total: number; scores?: Partial<Record<FGArea, number>> | null }>('hirsutism', supabase.from('hirsutism_scores').select('date,total,scores').eq('user_id', uid ?? '').order('date', { ascending: false }).limit(4)),
    includeWellbeing
      ? rows<WellbeingAnswers & { date: string }>('wellbeing', supabase.from('wellbeing_checks').select('*').eq('user_id', uid ?? '').order('date', { ascending: false }).limit(1))
      : Promise.resolve([]),
    rows<{ id: string; question: string; created_at: string }>('questions', supabase.from('doctor_questions').select('id,question,created_at').eq('user_id', uid ?? '').eq('done', false).order('created_at')),
    rows<{ date: string; systolic: number; diastolic: number }>('labs',
      supabase.from('pmos_metrics').select('date,systolic,diastolic').eq('user_id', uid ?? '').not('systolic', 'is', null).order('date', { ascending: false }).limit(1)),
    rows<DiagnosisCriteria & { diagnosed_on: string | null; notes: string | null }>('history', supabase.from('pmos_diagnosis').select('*').eq('user_id', uid ?? '').limit(1)),
    rows<{ date: string; kind: string; summary: string }>('history', supabase.from('health_events').select('date,kind,summary').eq('user_id', uid ?? '').order('date', { ascending: false }).limit(10)),
    rows<{ medication_id: string; date: string; effect: string; severity: number }>('medications',
      supabase.from('medication_side_effects').select('medication_id,date,effect,severity').eq('user_id', uid ?? '').order('date', { ascending: false }).limit(60)),
    includedObservations(),
  ]);

  const today = data.today;
  const from = new Date(); from.setDate(from.getDate() - (rangeDays - 1));
  const analysis = analyzeCycles(data.periodStarts.map((s) => ({ start_date: s })), new Date(), data.pregnancies);

  const locale = lang === 'es' ? 'es-ES' : 'en-US';
  const num = (v: number) => v.toLocaleString(locale, { maximumFractionDigits: 2 });
  const latestLab = new Map<string, { date: string; value: number; ref_low?: number | null; ref_high?: number | null }>();
  for (const l of [...data.labs].sort((a, b) => a.date.localeCompare(b.date))) latestLab.set(l.marker, l);
  const homa = derivedSeries(data.labs as { date: string; marker: LabMarker; value: number }[], 'fasting_glucose', 'fasting_insulin', homaIr).at(-1);
  const fai = derivedSeries(data.labs as { date: string; marker: LabMarker; value: number }[], 'testosterone', 'shbg', freeAndrogenIndex).at(-1);

  const labs: PMOSReportExtra['labs'] = LAB_MARKERS.flatMap((info) => {
    const l = latestLab.get(info.key);
    if (!l) return [];
    const lab = { low: l.ref_low ?? null, high: l.ref_high ?? null };
    const status = markerStatus(info, l.value, lab);
    const r = effectiveRange(info, lab);
    const range = formatRange(r.low, r.high, '', lang);
    return [{
      label: lang === 'es' ? info.labelEs : info.label, value: `${num(l.value)} ${info.unit}`.trim(), date: l.date,
      flag: status === 'none' ? null : status, range: range && lang === 'es' ? range.replace(/\./g, ',') : range,
      first: new Set(data.labs.filter((x) => x.marker === info.key).map((x) => x.date.slice(0, 10))).size === 1,
    }];
  });
  if (homa && !latestLab.has('homa_ir')) labs.push({ label: lang === 'es' ? 'HOMA-IR (calculado)' : 'HOMA-IR (calculated)', value: num(homa.value), date: homa.date, flag: homa.value > 2.5 ? 'high' : 'ok', range: lang === 'es' ? 'hasta 2,5' : 'up to 2.5' });
  if (fai) labs.push({ label: lang === 'es' ? 'Índice de andrógenos libres (calc.)' : 'Free androgen index (calc.)', value: num(fai.value), date: fai.date, flag: fai.value >= FAI_HIGH ? 'high' : 'ok', range: `< ${num(FAI_HIGH)}` });
  const homaNeedsInsulin = !homa && latestLab.has('fasting_glucose') && !latestLab.has('fasting_insulin') && !latestLab.has('homa_ir');
  const forecast = forecastNextPeriod(data.periodStarts, data.configuredCycleLength ?? null, data.configuredLastPeriod ?? null, parseLocalDate(today), data.pregnancies);
  const starts = Array.from(new Set(data.periodStarts.map((s) => s.slice(0, 10)))).sort();
  const cycleStarts = cyclePairs(starts, data.pregnancies).map(([a]) => a).slice(-6);

  // Only flow, clots and pain go into the report. Sexual activity and notes in the same table stay out.
  const bleedingPeriods = [...data.periodRuns]
    .sort((a, b) => a.start_date.localeCompare(b.start_date))
    .slice(-3)
    .map((per) => ({
      start: per.start_date,
      days: periodBleedingDays(data.signs, per).map((s) => ({ date: s.date, flow: s.flow ?? null, clots: !!s.clots, pain: s.pain ?? null })),
    }))
    .filter((per) => per.days.length > 0);
  const bleedingFlags = cycleHealthFlags(data.periodRuns, parseLocalDate(today), data.signs, data.pregnancies).filter((f) => f === 'heavyBleeding' || f === 'heavyAfterGap');
  const CRITERIA_EN = CRITERIA_TEXT[lang];
  const dx = dxRows[0];
  const pheno = dx ? phenotype(dx) : null;
  const diagnosis: PMOSReportExtra['diagnosis'] = dx || eventRows.length ? {
    phenotype: pheno ? `${pheno}: ${PHENOTYPE_INFO[pheno][lang]}` : null,
    diagnosedOn: dx?.diagnosed_on ? dx.diagnosed_on.slice(0, 10) : null,
    criteria: dx ? (Object.keys(CRITERIA_EN) as (keyof DiagnosisCriteria)[]).filter((k) => dx[k]).map((k) => CRITERIA_EN[k]) : [],
    notes: dx?.notes ?? null,
    events: eventRows.map((e) => ({ date: e.date.slice(0, 10), kind: e.kind, summary: e.summary })),
  } : undefined;
  const sideEffects: PMOSReportExtra['sideEffects'] = data.medications.flatMap((m) => {
    const entries = effectRows.filter((e) => e.medication_id === m.id).slice(0, 8)
      .map((e) => ({ date: e.date.slice(0, 10), effect: effectLabel(e.effect, lang), severity: SEVERITY_LABELS[Number(e.severity) as 1 | 2 | 3]?.[lang] ?? '' }));
    return entries.length ? [{ medication: m.name, entries }] : [];
  });
  const fromIso = toLocalISO(from);
  const inRangeMeals = data.mealReadings.filter((r) => !!r.date && r.date >= fromIso && r.date <= today);
  const mealSummary = summarizePostMealRange(inRangeMeals, fromIso, today);
  const postMealGlucose: PMOSReportExtra['postMealGlucose'] = mealSummary
    ? {
        ...mealSummary,
        meals: groupMealGlucose(inRangeMeals).slice(0, 6).map(({ label, averageMgDl, count, aboveThreshold }) => ({
          label, averageMgDl, count, aboveThreshold,
        })),
      }
    : undefined;
  const w = wellbeing[0];
  const ws = w ? scoreWellbeing(w) : null;

  return {
    cycleLengths: analysis.cycles,
    cycleStarts: cycleStarts.length === analysis.cycles.length ? cycleStarts : undefined,
    nextPeriod: forecast ? { earliest: toISODate(forecast.earliest), latest: toISODate(forecast.latest) } : null,
    homaNeedsInsulin,
    daysSinceLastPeriod: periodGap(data.periodStarts.length ? data.periodStarts : data.configuredLastPeriod ? [data.configuredLastPeriod] : [], today, data.pregnancies)?.days ?? null,
    ovulation: data.hormonal ? [] : ovulationHistory(data.periodStarts, data.signs, today).map((o) => ({ start: o.start, length: o.length, status: o.status })),
    bleeding: bleedingPeriods.length ? { flags: bleedingFlags, periods: bleedingPeriods } : undefined,
    medications: data.medications.filter((m) => m.active).map((m) => {
      const times = m.times.map((t) => {
        const ins = instructionLabel(m.time_instructions?.[t], lang);
        return ins ? `${t} (${ins.toLowerCase()})` : t;
      }).join(', ');
      const days = m.pack_active_days
        ? `${lang === 'es' ? 'blíster' : 'pack'} ${m.pack_active_days}+${m.pack_break_days ?? 0}`
        : m.days_of_week?.length && m.days_of_week.length < 7 ? m.days_of_week.map((d) => DAYS[lang][d]).join('/') : lang === 'es' ? 'diario' : 'daily';
      const a = adherence([m], data.medLogs, toLocalISO(from), today, today);
      return { name: m.name, dose: m.dose, schedule: `${days} · ${times}`, notes: m.notes, adherencePct: a.total >= 3 ? a.pct : null, taken: a.taken, total: a.total, since: medicationStart(m), paused: !!m.paused_since && m.paused_since.slice(0, 10) <= today };
    }),
    labs,
    labTrends: buildLabTrends(data.labs, lang),
    bloodPressure: bp[0] ? { value: `${bp[0].systolic}/${bp[0].diastolic}`, date: bp[0].date, category: BP_TEXT[lang][bloodPressureCategory(bp[0].systolic, bp[0].diastolic)] } : null,
    postMealGlucose,
    hirsutism: hirsutism.length ? { scores: [...hirsutism].reverse().map((h) => ({ date: h.date, total: h.total, ...(h.scores ? { areas: h.scores } : {}) })) } : null,
    wellbeing: w && ws ? { date: w.date, phq2: ws.phq2, gad2: ws.gad2, sleepSigns: ws.sleepSigns } : null,
    questions: [
      // Same order the user gave them in the visit view.
      ...sortQuestionsByPriority(questions, readContinuityState(uid ?? '').questionMeta).map((q) => q.question),
    ],
    observations: observations.map((item) => formatObservationForReport(item, lang)).filter(Boolean),
    diagnosis,
    sideEffects: sideEffects.length ? sideEffects : undefined,
    doseChanges: data.doseChanges.flatMap((c) => {
      const medication = data.medications.find((m) => m.id === c.medication_id)?.name;
      return medication ? [{ medication, dose: c.dose, date: c.date }] : [];
    }),
  };
}
