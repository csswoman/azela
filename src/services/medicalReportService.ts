import type { CycleInfo, DailyLog, PMOSSymptomEntry, Habit, HabitLog } from '@/types';
import type jsPDF from 'jspdf';
import { effectiveReportSections, REPORT_SECTION_KEYS, type ReportSections } from '@/lib/reports/sections';
import type { FGArea } from '@/lib/pmos/wellbeing';
import type { LabTrend } from '@/lib/reports/labTrends';
import { buildReportDocument, type ReportDoc } from '@/lib/reports/reportDocument';
import { jsPdfMeasure, layoutReport, paintPdf, type ReportPage } from '@/lib/reports/reportLayout';

export type ReportLang = 'es' | 'en';

export interface ReportData {
  lang: ReportLang;
  userName: string;
  /** Long, localised date for the footer ("30 de noviembre de 2026"). */
  generatedAt: string;
  /** ISO date of the report (defaults to today); the period covered is the 30 days up to it. */
  today?: string;
  /** Days covered by daily logs, symptoms and adherence (default 30). */
  rangeDays?: number;
  /** ISO date of the previous visit when "Since my last visit" is selected. */
  sinceLastVisit?: string | null;
  /** Care focus shown in the header, e.g. "PMOS". */
  focus?: string | null;
  cycleInfo: CycleInfo | null;
  cycleLength: number;
  lastPeriodStart: string | null;
  dailyLogs: DailyLog[];
  pmosEntries: PMOSSymptomEntry[];
  habits: Habit[];
  habitLogs: HabitLog[];
  pmos?: PMOSReportExtra;
  sections?: ReportSections;
  hideNumbers?: boolean;
}

const ALL_REPORT_SECTIONS = Object.fromEntries(REPORT_SECTION_KEYS.map((k) => [k, true])) as ReportSections;

/** Filter at the PDF boundary as well as in the UI. No unselected or hidden-by-mode section is rendered. */
export function selectReportData(data: ReportData): ReportData {
  if (!data.sections && !data.hideNumbers) return data; // Existing integrations retain their original output.
  const s = data.hideNumbers
    ? effectiveReportSections(data.sections ?? ALL_REPORT_SECTIONS, true, true)
    : data.sections!;
  const p = data.pmos;
  return {
    ...data,
    sections: s,
    cycleInfo: s.cycle ? data.cycleInfo : null,
    lastPeriodStart: s.cycle ? data.lastPeriodStart : null,
    dailyLogs: s.daily || s.symptoms ? data.dailyLogs : [],
    pmosEntries: s.symptoms ? data.pmosEntries : [],
    habits: s.habits ? data.habits : [],
    habitLogs: s.habits ? data.habitLogs : [],
    pmos: p ? {
      cycleLengths: s.pattern ? p.cycleLengths : [],
      cycleStarts: s.pattern ? p.cycleStarts : undefined,
      nextPeriod: s.cycle ? p.nextPeriod : null,
      daysSinceLastPeriod: s.cycle ? p.daysSinceLastPeriod : null,
      ovulation: s.pattern ? p.ovulation : [],
      bleeding: s.cycle ? p.bleeding : undefined,
      medications: s.medications ? p.medications : [],
      sideEffects: s.medications ? p.sideEffects : undefined,
      doseChanges: s.medications ? p.doseChanges : undefined,
      labs: s.labs ? p.labs : [],
      labTrends: s.labs ? p.labTrends : undefined,
      homaNeedsInsulin: s.labs ? p.homaNeedsInsulin : false,
      bloodPressure: s.labs ? p.bloodPressure : null,
      postMealGlucose: s.labs ? p.postMealGlucose : undefined,
      hirsutism: s.hirsutism ? p.hirsutism : null,
      diagnosis: s.history ? p.diagnosis : undefined,
      questions: s.questions ? p.questions : [],
      observations: s.questions ? p.observations : undefined,
      wellbeing: s.wellbeing ? p.wellbeing : null,
    } : undefined,
  };
}

export interface PostMealGlucoseReport {
  count: number;
  averageMgDl: number;
  count120: number;
  average120MgDl: number | null;
  spikes120: number;
  meals: { label: string; averageMgDl: number; count: number; aboveThreshold: boolean }[];
}

/** PMOS follow-up data added to the report (all optional). */
export interface PMOSReportExtra {
  cycleLengths: number[];
  /** Start date of each cycle in `cycleLengths`, same order. */
  cycleStarts?: string[];
  /** Likely window for the next period (ISO dates). */
  nextPeriod?: { earliest: string; latest: string } | null;
  daysSinceLastPeriod: number | null;
  ovulation: { start: string; length?: number; status: string }[];
  /** Bleeding intensity and pain per period (last 3), plus the heavy-bleeding flags. */
  bleeding?: { flags: string[]; periods: { start: string; days: { date: string; flow: string | null; clots: boolean; pain: number | null }[] }[] };
  medications: { name: string; dose: string | null; schedule: string; notes: string | null; adherencePct: number | null; taken?: number; total?: number; since: string | null; paused?: boolean }[];
  /** `first`: the only result she has logged for that test. */
  labs: { label: string; value: string; date: string; flag: 'low' | 'high' | 'ok' | null; range?: string | null; first?: boolean }[];
  /** Evolution of the markers with results on two or more dates. */
  labTrends?: LabTrend[];
  /** Fasting glucose is logged but insulin is not, so HOMA-IR cannot be calculated. */
  homaNeedsInsulin?: boolean;
  bloodPressure: { value: string; date: string; category: string } | null;
  /** Aggregated post-meal glucose for the report range. */
  postMealGlucose?: PostMealGlucoseReport | null;
  /** Latest mFG scores, oldest first (max 4), optionally with per-zone ratings (0-4). */
  hirsutism: { scores: { date: string; total: number; areas?: Partial<Record<FGArea, number>> }[] } | null;
  wellbeing: { date: string; phq2: number | null; gad2: number | null; sleepSigns: number } | null;
  questions: string[];
  /** Notes from earlier visits or patterns she chose to include; listed after her questions, never on the cover. */
  observations?: string[];
  /** Diagnosis card as the patient entered it, with ultrasounds and other events. */
  diagnosis?: { phenotype: string | null; diagnosedOn: string | null; criteria: string[]; notes: string | null; events: { date: string; kind: string; summary: string }[] };
  /** Dose changes she logged, for the cover. */
  doseChanges?: { medication: string; dose: string; date: string }[];
  /** Side effects logged per medication (most recent first). */
  sideEffects?: { medication: string; entries: { date: string; effect: string; severity: string }[] }[];
}

type JsPDFConstructor = new (...args: ConstructorParameters<typeof jsPDF>) => jsPDF;

/** Content and A4 layout of the report; the preview and the PDF both paint these pages. */
export function buildReportPages(input: ReportData, jsPDFClass: JsPDFConstructor): { doc: ReportDoc; pages: ReportPage[]; pdf: jsPDF } {
  const doc = buildReportDocument(selectReportData(input));
  const pdf = new jsPDFClass('p', 'mm', 'a4');
  const pages = layoutReport(doc, jsPdfMeasure(pdf));
  return { doc, pages, pdf };
}

/** The same PDF as a file, to hand it to another app. */
export function buildMedicalReportFile(input: ReportData, jsPDFClass: JsPDFConstructor): File {
  const { doc, pages, pdf } = buildReportPages(input, jsPDFClass);
  paintPdf(pdf, pages);
  return new File([pdf.output('blob')], doc.fileName, { type: 'application/pdf' });
}

export function generateMedicalReport(input: ReportData, jsPDFClass: JsPDFConstructor): void {
  const { doc, pages, pdf } = buildReportPages(input, jsPDFClass);
  paintPdf(pdf, pages);
  pdf.save(doc.fileName);
}
