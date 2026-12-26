import type { ReportData } from '@/services/medicalReportService';
import type { LabTrend } from './labTrends';
import { COVER_MAX, doseMismatch, selectCover, shorten } from './reportCover';
import { SYMPTOM_KEYS, scoresFromEntry, symptomLabel } from '@/lib/pmos/symptomCatalog';
import { SPIKE_THRESHOLD_MG_DL } from '@/lib/pmos/mealGlucose';
import { formatRange } from '@/lib/pmos/metrics';
import { FG_AREAS } from '@/lib/pmos/wellbeing';
import { REPORT_SECTION_KEYS, type ReportSection } from '@/lib/reports/sections';

/**
 * Renderer-agnostic description of the medical PDF. The same document feeds the on-screen
 * preview and the downloaded file, so both always show the same content.
 */

export type Fill = 'strong' | 'soft' | 'deep' | 'neutral' | 'empty';
export type Tone = 'default' | 'muted' | 'warn' | 'good' | 'alert';

export type ReportBlock =
  | { kind: 'tiles'; tiles: { label: string; value: string; sub?: string }[] }
  | { kind: 'bars'; bars: { value: number; label: string; fill: Fill }[] }
  | { kind: 'days'; days: { label: string; fill: Fill; mark?: boolean }[] }
  | { kind: 'legend'; items: { fill: Fill; label: string }[]; text?: string }
  | { kind: 'table'; columns: string[]; widths: number[]; rows: { cells: string[]; tones?: (Tone | undefined)[] }[] }
  | { kind: 'cards'; cards: { title: string; detail?: string; right?: string; rightTone?: Tone; notes?: string[] }[] }
  /** Small line chart with every value and date written; `at` is the day, for the horizontal scale. */
  | { kind: 'trend'; compact?: boolean; title: string; aside?: string; low: number | null; high: number | null; points: { at: number; value: number; text: string; date: string }[] }
  | { kind: 'progress'; rows: { label: string; pct: number; right: string }[] }
  /** `maxLines`: lines of text per item, the last one cut with an ellipsis. Keeps the cover on one page. */
  | { kind: 'list'; items: string[]; maxLines?: number }
  | { kind: 'pairs'; rows: { label: string; value: string }[] }
  | { kind: 'caption'; text: string }
  | { kind: 'text'; text: string; tone?: Tone };

export interface ReportDocSection { title: string; aside?: string; blocks: ReportBlock[]; /** What follows starts on a new page. */ pageBreakAfter?: boolean }

export interface ReportDoc {
  brand: string;
  tagline: string;
  patient: string;
  meta: string[];
  notice: { label: string; text: string };
  sections: ReportDocSection[];
  disclaimer: string;
  footer: string;
  pageLabel: (page: number, total: number) => string;
  fileName: string;
}

/** Light palette of the app, fixed: the paper is white in both themes. */
export const REPORT_COLORS = {
  accent: '#D4386B',
  ink: '#2A1A22',
  muted: '#6E5A64',
  surface: '#F7F2F3',
  line: '#F1E8EB',
  track: '#F1EBEE',
  band: '#EAF1E2',
  noticeBg: '#FDF4F7',
  noticeBorder: '#F7D9E3',
  noticeLabel: '#A3164F',
  petalPink: '#F28CAE',
  petalPeach: '#F5A36F',
  fill: { strong: '#E8517E', soft: '#F4B8CB', deep: '#A3164F', neutral: '#E6DCE0', empty: '#F7F2F3' } as Record<Fill, string>,
  tone: { default: '#2A1A22', muted: '#6E5A64', warn: '#C2501F', good: '#4F6B3A', alert: '#A3164F' } as Record<Tone, string>,
};

const S = {
  es: {
    tagline: 'Informe de salud para tu consulta',
    cover: 'Resumen para la consulta', coverChanges: 'Qué cambió', coverTrends: 'Evolución de análisis', coverMeds: 'Tratamiento actual', coverQuestions: 'Preguntas para hoy',
    firstLab: 'Primer resultado', paused: 'en pausa', started: 'Inicio de tratamiento', newDose: 'Cambio de dosis', newPeriod: 'Regla registrada', fromTo: (a: string, b: string) => `de ${a} a ${b}`, andMore: (n: number) => `y ${n} más`,
    reportDate: 'Fecha del informe', period: 'Período', focus: 'Enfoque',
    noticeLabel: 'Para la profesional de salud:',
    notice: 'Datos registrados por la paciente en la app. Las fases y fechas son estimaciones',
    noticeIrregular: '; los ciclos son irregulares, por lo que los rangos son amplios.',
    cycleSummary: 'Resumen del ciclo', phase: 'Fase estimada', cycleDay: 'Día del ciclo', lastPeriod: 'Última regla', nextPeriod: 'Próxima regla',
    cycleLength: 'Duración del ciclo', estimated: 'estimada', inDays: (n: number) => (n <= 0 ? 'hoy' : `en ${n} ${n === 1 ? 'día' : 'días'}`),
    ofMedian: (n: number) => `de ~${n} (mediana)`, of: (n: number) => `de ${n}`, days: (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`,
    phases: { Menstrual: 'Menstrual', Follicular: 'Folicular', Ovulation: 'Ovulación', Luteal: 'Lútea' } as Record<string, string>,
    over90: (n: number) => `Han pasado ${n} días desde la última regla (más de 90).`,
    cycleLengths: 'Duración de los últimos ciclos', medianRange: (m: number, lo: number, hi: number) => `Mediana: ${m} días · rango ${lo}–${hi}`,
    lenNormal: '35 días o menos', lenLong: '36 a 45 días', lenVeryLong: 'Más de 45 días',
    ovuNone: 'Ovulación: sin datos de temperatura ni progesterona',
    ovu: (c: number, p: number, n: number, total: number) => `Ovulación (señales): ${[c && `compatibles en ${c}`, p && `posible en ${p}`, n && `no detectada en ${n}`].filter(Boolean).join(', ')} de ${total} ciclos (la temperatura por sí sola no confirma ovulación)`,
    bleeding: 'Sangrado y dolor', periodOf: (d: string) => `Regla del ${d}`,
    flow: { light: 'Leve', medium: 'Moderado', heavy: 'Abundante', empty: 'Sin flujo registrado' },
    flowWord: { light: 'leve', medium: 'moderado', heavy: 'abundante', very_heavy: 'muy abundante' } as Record<string, string>,
    duration: 'Duración', pain: 'Dolor', painMax: (n: number) => `máx. ${n}/10`, notLogged: 'sin registrar', clots: 'Coágulos',
    prevPeriod: (d: string, n: number, flow: string | null, pain: number | null) => `Regla del ${d}: ${n} ${n === 1 ? 'día' : 'días'}${flow ? `, flujo máx. ${flow}` : ''}${pain != null ? `, dolor máx. ${pain}/10` : ''}`,
    heavyAfterGap: 'Regla abundante tras 90 o más días sin sangrado: conviene comentarlo en la consulta.',
    heavyBleeding: 'Dos o más días de sangrado muy abundante (o abundante con coágulos) en una regla reciente: conviene comentarlo y revisar el hierro.',
    daily: 'Energía, sueño y ánimo', lastRange: (d: number) => (d >= 60 ? `Últimos ${Math.round(d / 30)} meses` : `Últimos ${d} días`), entries: (n: number) => `${n} ${n === 1 ? 'registro' : 'registros'}`,
    avgEnergy: 'Energía media', avgSleep: 'Sueño medio', hours: 'horas', mood: 'Ánimo más frecuente', nOf: (a: number, b: number) => `${a} de ${b} días`,
    symptoms: 'Síntomas', topDaily: 'Más frecuentes en el registro diario',
    hormonal: (n: number) => `Síntomas hormonales (${n} ${n === 1 ? 'registro' : 'registros'}, media de 0 a 3)`,
    labs: 'Análisis recientes', labCols: ['Análisis', 'Valor', 'Rango típico', 'Respecto al rango', 'Fecha'],
    above: 'Por encima', below: 'Por debajo', within: 'Dentro', bp: 'Presión arterial',
    postMealTitle: 'Glucosa post-comida', postMealAvg: 'Promedio post-comida', postMealAvg2h: 'Promedio a las 2 h',
    postMealSpikes: (n: number) => `${n} > ${SPIKE_THRESHOLD_MG_DL} mg/dL`, postMealHigh2h: `2 h > ${SPIKE_THRESHOLD_MG_DL} mg/dL`,
    postMealMeals: 'Por comida registrada', postMealNote: 'Observaciones registradas tras las comidas; prevalece el rango del laboratorio.',
    readingsCount: (n: number) => `${n} ${n === 1 ? 'lectura' : 'lecturas'}`,
    trends: 'Evolución de análisis', labRange: 'Rango del laboratorio', typicalRange: 'Rango típico', latestOf: (n: number, all: number) => `últimos ${n} de ${all}`,
    trendsNote: 'La zona verde es el rango del resultado más reciente; cada laboratorio y método puede usar otro. Las fechas muy próximas se separan para poder leerlas.',
    labsNote: 'Rangos típicos para mujeres adultas; prevalece el rango del laboratorio.', homaNote: ' HOMA-IR: sin insulina registrada.',
    meds: 'Medicación', since: 'desde', taken: (a: number, b: number) => `Tomada ${a} de ${b} dosis`, takenPct: (p: number) => `${p}% de las dosis`,
    cardDose: (d: string) => `Dosis en la ficha: ${d}`, loggedDose: (date: string, d: string) => `Cambio de dosis registrado el ${date}: ${d}`,
    instructions: 'Indicaciones', sideEffects: 'Efectos secundarios (autoinformados)',
    habits: 'Hábitos', last7: 'Últimos 7 días', habitDays: (n: number) => `${n} de 7 días`, noHabits: 'Sin registros de hábitos esta semana.',
    hirsutism: 'Escala de vello (mFG)', hirsAside: 'Puntuación de 0 a 36', selfAssessed: 'autoevaluación',
    hirsByZone: 'Evolución por zona (0 a 4)', hirsZoneCol: 'Zona',
    wellbeing: 'Chequeo de bienestar', checkOf: (d: string) => `Chequeo del ${d}`,
    phq: 'PHQ-2 · ánimo', gad: 'GAD-2 · ansiedad', apnea: 'Signos de apnea',
    wellbeingNote: 'PHQ-2 y GAD-2 van de 0 a 6; 3 o más sugiere un cribado completo. Apnea: ronquidos, cansancio diurno, apnea observada.',
    history: 'Historial médico (según la paciente)', phenotype: 'Fenotipo', diagnosedOn: 'Diagnosticado el', criteria: 'Criterios marcados', notes: 'Notas', events: 'Eventos',
    questions: 'Preguntas de la paciente',
    disclaimer: 'Este informe se generó automáticamente con datos registrados por la paciente para apoyar la consulta. No constituye un diagnóstico ni consejo médico.',
    excluded: (list: string) => ` Excluidos por elección de la paciente: ${list}.`,
    sectionNames: {
      cycle: 'ciclo', pattern: 'patrón del ciclo', daily: 'energía, sueño y ánimo', symptoms: 'síntomas', habits: 'hábitos', medications: 'medicación',
      labs: 'análisis', hirsutism: 'escala de vello', history: 'historial médico', questions: 'preguntas', wellbeing: 'bienestar',
    } as Record<ReportSection, string>,
    footer: (d: string) => `Azela · Informe generado el ${d} a partir de datos registrados por la paciente`,
    page: (i: number, n: number) => `Página ${i} de ${n}`,
    file: 'Azela_Informe_Medico', locale: 'es-ES', and: 'y',
  },
  en: {
    tagline: 'Health report for your appointment',
    cover: 'Visit summary', coverChanges: 'What changed', coverTrends: 'Lab trends', coverMeds: 'Current treatment', coverQuestions: 'Questions for today',
    firstLab: 'First result', paused: 'paused', started: 'Treatment started', newDose: 'Dose change', newPeriod: 'Period logged', fromTo: (a: string, b: string) => `from ${a} to ${b}`, andMore: (n: number) => `and ${n} more`,
    reportDate: 'Report date', period: 'Period', focus: 'Focus',
    noticeLabel: 'For the clinician:',
    notice: 'Data logged by the patient in the app. Phases and dates are estimates',
    noticeIrregular: '; cycles are irregular, so ranges are wide.',
    cycleSummary: 'Cycle summary', phase: 'Estimated phase', cycleDay: 'Cycle day', lastPeriod: 'Last period', nextPeriod: 'Next period',
    cycleLength: 'Cycle length', estimated: 'estimated', inDays: (n: number) => (n <= 0 ? 'today' : `in ${n} ${n === 1 ? 'day' : 'days'}`),
    ofMedian: (n: number) => `of ~${n} (median)`, of: (n: number) => `of ${n}`, days: (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`,
    phases: { Menstrual: 'Menstrual', Follicular: 'Follicular', Ovulation: 'Ovulation', Luteal: 'Luteal' } as Record<string, string>,
    over90: (n: number) => `${n} days since the last period (over 90).`,
    cycleLengths: 'Length of recent cycles', medianRange: (m: number, lo: number, hi: number) => `Median: ${m} days · range ${lo}–${hi}`,
    lenNormal: '35 days or less', lenLong: '36 to 45 days', lenVeryLong: 'Over 45 days',
    ovuNone: 'Ovulation: no temperature or progesterone data',
    ovu: (c: number, p: number, n: number, total: number) => `Ovulation (signals): ${[c && `compatible in ${c}`, p && `possible in ${p}`, n && `not detected in ${n}`].filter(Boolean).join(', ')} of ${total} cycles (temperature alone does not confirm ovulation)`,
    bleeding: 'Bleeding and pain', periodOf: (d: string) => `Period of ${d}`,
    flow: { light: 'Light', medium: 'Medium', heavy: 'Heavy', empty: 'No flow logged' },
    flowWord: { light: 'light', medium: 'medium', heavy: 'heavy', very_heavy: 'very heavy' } as Record<string, string>,
    duration: 'Duration', pain: 'Pain', painMax: (n: number) => `max ${n}/10`, notLogged: 'not logged', clots: 'Clots',
    prevPeriod: (d: string, n: number, flow: string | null, pain: number | null) => `Period of ${d}: ${n} ${n === 1 ? 'day' : 'days'}${flow ? `, max flow ${flow}` : ''}${pain != null ? `, max pain ${pain}/10` : ''}`,
    heavyAfterGap: 'Heavy period after 90 or more days without bleeding: worth discussing at the appointment.',
    heavyBleeding: 'Two or more very heavy days (or heavy with clots) in a recent period: worth discussing, and checking iron.',
    daily: 'Energy, sleep and mood', lastRange: (d: number) => (d >= 60 ? `Last ${Math.round(d / 30)} months` : `Last ${d} days`), entries: (n: number) => `${n} ${n === 1 ? 'entry' : 'entries'}`,
    avgEnergy: 'Average energy', avgSleep: 'Average sleep', hours: 'hours', mood: 'Most frequent mood', nOf: (a: number, b: number) => `${a} of ${b} days`,
    symptoms: 'Symptoms', topDaily: 'Most frequent in the daily log',
    hormonal: (n: number) => `Hormonal symptoms (${n} ${n === 1 ? 'entry' : 'entries'}, average from 0 to 3)`,
    labs: 'Recent labs', labCols: ['Test', 'Value', 'Typical range', 'Against range', 'Date'],
    above: 'Above', below: 'Below', within: 'Within', bp: 'Blood pressure',
    postMealTitle: 'Post-meal glucose', postMealAvg: 'Post-meal average', postMealAvg2h: '2 h average',
    postMealSpikes: (n: number) => `${n} > ${SPIKE_THRESHOLD_MG_DL} mg/dL`, postMealHigh2h: `2 h > ${SPIKE_THRESHOLD_MG_DL} mg/dL`,
    postMealMeals: 'By logged meal', postMealNote: "Self-logged post-meal readings; the laboratory's reference range takes priority.",
    readingsCount: (n: number) => `${n} ${n === 1 ? 'reading' : 'readings'}`,
    trends: 'Lab results over time', labRange: "Laboratory's range", typicalRange: 'Typical range', latestOf: (n: number, all: number) => `latest ${n} of ${all}`,
    trendsNote: 'The green area is the range of the most recent result; each laboratory and method may use another. Dates very close together are spaced out so they can be read.',
    labsNote: "Typical adult-female ranges; the laboratory's own range takes priority.", homaNote: ' HOMA-IR: no insulin logged.',
    meds: 'Medication', since: 'since', taken: (a: number, b: number) => `Taken ${a} of ${b} doses`, takenPct: (p: number) => `${p}% of doses`,
    cardDose: (d: string) => `Dose on the medication card: ${d}`, loggedDose: (date: string, d: string) => `Dose change logged on ${date}: ${d}`,
    instructions: 'Instructions', sideEffects: 'Side effects (self-reported)',
    habits: 'Habits', last7: 'Last 7 days', habitDays: (n: number) => `${n} of 7 days`, noHabits: 'No habits logged this week.',
    hirsutism: 'Hair growth score (mFG)', hirsAside: 'Score from 0 to 36', selfAssessed: 'self-assessed',
    hirsByZone: 'Breakdown by area (0 to 4)', hirsZoneCol: 'Area',
    wellbeing: 'Wellbeing check-in', checkOf: (d: string) => `Check-in of ${d}`,
    phq: 'PHQ-2 · mood', gad: 'GAD-2 · anxiety', apnea: 'Sleep apnea signs',
    wellbeingNote: 'PHQ-2 and GAD-2 range from 0 to 6; 3 or more suggests full screening. Apnea: snoring, daytime tiredness, observed apnea.',
    history: 'Medical history (as reported)', phenotype: 'Phenotype', diagnosedOn: 'Diagnosed on', criteria: 'Criteria marked', notes: 'Notes', events: 'Events',
    questions: "Patient's questions",
    disclaimer: 'This report was generated automatically from data logged by the patient to support the appointment. It is not a diagnosis or medical advice.',
    excluded: (list: string) => ` Left out by the patient's choice: ${list}.`,
    sectionNames: {
      cycle: 'cycle', pattern: 'cycle pattern', daily: 'energy, sleep and mood', symptoms: 'symptoms', habits: 'habits', medications: 'medication',
      labs: 'labs', hirsutism: 'hair growth score', history: 'medical history', questions: 'questions', wellbeing: 'wellbeing',
    } as Record<ReportSection, string>,
    footer: (d: string) => `Azela · Report generated on ${d} from data logged by the patient`,
    page: (i: number, n: number) => `Page ${i} of ${n}`,
    file: 'Azela_Medical_Report', locale: 'en-US', and: 'and',
  },
};

const parse = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};
const capitalize = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const joinList = (items: string[], and: string) =>
  items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} ${and} ${items[items.length - 1]}`;

const FLOW_FILL: Record<string, Fill> = { light: 'soft', medium: 'strong', heavy: 'deep', very_heavy: 'deep' };
const FLOW_RANK = ['light', 'medium', 'heavy', 'very_heavy'];

export function buildReportDocument(data: ReportData): ReportDoc {
  const s = S[data.lang];
  const loc = s.locale;
  const dmy = (d: string) => parse(d).toLocaleDateString(loc, { day: '2-digit', month: '2-digit', year: 'numeric' });
  const dayMonth = (d: string) => parse(d).toLocaleDateString(loc, { day: 'numeric', month: 'short' }).replace('.', '');
  const monthShort = (d: string) => parse(d).toLocaleDateString(loc, { month: 'short' }).replace('.', '').replace(/^sept$/, 'sep');
  const monthLong = (d: string) => capitalize(parse(d).toLocaleDateString(loc, { month: 'long' }));
  const sel = (k: ReportSection) => !data.sections || data.sections[k];

  const today = data.today ?? iso(new Date());
  const rangeDays = data.rangeDays ?? 30;
  const from = data.sinceLastVisit ? parse(data.sinceLastVisit.slice(0, 10)) : parse(today);
  if (!data.sinceLastVisit) from.setDate(from.getDate() - (rangeDays - 1));
  const periodLabel = (() => {
    const a = from; const b = parse(today);
    const base = (() => {
      if (data.lang === 'es') {
        const month = (d: Date) => d.toLocaleDateString(loc, { month: 'long' });
        if (a.getFullYear() !== b.getFullYear()) return `${a.getDate()} de ${month(a)} de ${a.getFullYear()} al ${b.getDate()} de ${month(b)} de ${b.getFullYear()}`;
        if (a.getMonth() !== b.getMonth()) return `${a.getDate()} de ${month(a)} al ${b.getDate()} de ${month(b)} de ${b.getFullYear()}`;
        return `${a.getDate()} al ${b.getDate()} de ${month(b)} de ${b.getFullYear()}`;
      }
      const md = (d: Date) => d.toLocaleDateString(loc, { month: 'short', day: 'numeric' });
      return a.getFullYear() !== b.getFullYear() ? `${md(a)}, ${a.getFullYear()} – ${md(b)}, ${b.getFullYear()}` : `${md(a)} – ${md(b)}, ${b.getFullYear()}`;
    })();
    if (!data.sinceLastVisit) return base;
    return data.lang === 'es' ? `Desde última consulta (${dmy(data.sinceLastVisit.slice(0, 10))} – ${dmy(today)})` : `Since last visit (${dmy(data.sinceLastVisit.slice(0, 10))} – ${dmy(today)})`;
  })();

  const num = (v: number) => v.toLocaleString(loc, { maximumFractionDigits: 2 });
  const trendBlock = (t: LabTrend): ReportBlock => {
    const range = formatRange(t.low, t.high, t.unit, data.lang);
    const rangeText = range && `${t.fromLab ? s.labRange : s.typicalRange}: ${data.lang === 'es' ? range.replace(/\./g, ',') : range}`;
    return {
      kind: 'trend', title: t.unit ? `${t.label} (${t.unit})` : t.label, low: t.low, high: t.high,
      aside: [rangeText, t.total > t.points.length && s.latestOf(t.points.length, t.total)].filter(Boolean).join(' · ') || undefined,
      points: t.points.map((x) => ({ at: parse(x.date).getTime() / 86_400_000, value: x.value, text: num(x.value), date: dmy(x.date) })),
    };
  };

  const p = data.pmos;
  const cycleLengths = p?.cycleLengths ?? [];
  const irregular = !!data.cycleInfo?.irregular || (cycleLengths.length >= 2 && Math.max(...cycleLengths) - Math.min(...cycleLengths) > 7);
  const sections: ReportDocSection[] = [];

  // Cycle summary
  if (sel('cycle')) {
    const tiles: { label: string; value: string; sub?: string }[] = [];
    const ci = data.cycleInfo && !data.cycleInfo.paused ? data.cycleInfo : null;
    if (ci) {
      tiles.push({ label: s.phase, value: s.phases[ci.phase] ?? ci.phase });
      tiles.push({ label: s.cycleDay, value: String(ci.cycleDay), sub: cycleLengths.length >= 2 ? s.ofMedian(median(cycleLengths)) : s.of(ci.cycleLength) });
    } else {
      tiles.push({ label: s.cycleLength, value: s.days(data.cycleLength) });
    }
    if (data.lastPeriodStart) tiles.push({ label: s.lastPeriod, value: dmy(data.lastPeriodStart) });
    if (p?.nextPeriod) {
      const { earliest, latest } = p.nextPeriod;
      tiles.push({ label: s.nextPeriod, value: earliest === latest ? dayMonth(earliest) : `${dayMonth(earliest)} – ${dayMonth(latest)}`, sub: s.estimated });
    } else if (ci) {
      tiles.push({ label: s.nextPeriod, value: s.inDays(ci.daysUntilNextPeriod), sub: s.estimated });
    }
    const blocks: ReportBlock[] = [{ kind: 'tiles', tiles }];
    if (p?.daysSinceLastPeriod != null && p.daysSinceLastPeriod > 90) blocks.push({ kind: 'text', text: s.over90(p.daysSinceLastPeriod), tone: 'alert' });
    sections.push({ title: s.cycleSummary, blocks });
  }

  // Recent cycle lengths
  if (sel('pattern') && p && cycleLengths.length) {
    const fillFor = (v: number): Fill => (v > 45 ? 'strong' : v > 35 ? 'soft' : 'neutral');
    const bars = cycleLengths.map((v, i) => ({ value: v, fill: fillFor(v), label: p.cycleStarts?.[i] ? monthShort(p.cycleStarts[i]) : `C${i + 1}` }));
    const legendAll: { fill: Fill; label: string }[] = [
      { fill: 'neutral', label: s.lenNormal }, { fill: 'soft', label: s.lenLong }, { fill: 'strong', label: s.lenVeryLong },
    ];
    const known = p.ovulation.filter((o) => o.status !== 'in_progress');
    const count = (st: string) => known.filter((o) => o.status === st).length;
    const c = count('confirmed'); const ps = count('possible'); const nd = count('not_detected');
    const ovuText = p.ovulation.length === 0 ? undefined : c + ps + nd === 0 ? s.ovuNone : s.ovu(c, ps, nd, known.length);
    sections.push({
      title: s.cycleLengths,
      aside: s.medianRange(median(cycleLengths), Math.min(...cycleLengths), Math.max(...cycleLengths)),
      blocks: [
        { kind: 'bars', bars },
        { kind: 'legend', items: legendAll.filter((l) => bars.some((b) => b.fill === l.fill)), text: ovuText },
      ],
    });
  }

  // Bleeding and pain
  if (p?.bleeding?.periods.length) {
    const periods = [...p.bleeding.periods].sort((a, b) => a.start.localeCompare(b.start));
    const latest = periods[periods.length - 1];
    const blocks: ReportBlock[] = [];
    for (const f of p.bleeding.flags) blocks.push({ kind: 'text', text: f === 'heavyAfterGap' ? s.heavyAfterGap : s.heavyBleeding, tone: 'alert' });
    if (latest.days.length) {
      const days = latest.days.map((d) => ({ label: d.date.slice(8, 10), fill: d.flow ? FLOW_FILL[d.flow] ?? 'soft' : 'empty' as Fill, mark: d.clots }));
      const pains = latest.days.flatMap((d) => (d.pain != null ? [d.pain] : []));
      const clotDays = latest.days.filter((d) => d.clots).length;
      const legend: { fill: Fill; label: string }[] = [
        { fill: 'soft', label: s.flow.light }, { fill: 'strong', label: s.flow.medium }, { fill: 'deep', label: s.flow.heavy }, { fill: 'empty', label: s.flow.empty },
      ];
      const text = [
        `${s.duration}: ${s.days(latest.days.length)}`,
        `${s.pain}: ${pains.length ? s.painMax(Math.max(...pains)) : s.notLogged}`,
        ...(clotDays ? [`${s.clots}: ${s.days(clotDays)}`] : []),
      ].join(' · ');
      blocks.push({ kind: 'days', days }, { kind: 'legend', items: legend.filter((l) => days.some((d) => d.fill === l.fill)), text });
    }
    for (const per of periods.slice(0, -1).reverse()) {
      if (!per.days.length) continue;
      const top = per.days.reduce<string | null>((m, d) => (d.flow && FLOW_RANK.indexOf(d.flow) > FLOW_RANK.indexOf(m ?? '') ? d.flow : m), null);
      const pains = per.days.flatMap((d) => (d.pain != null ? [d.pain] : []));
      blocks.push({ kind: 'text', tone: 'muted', text: s.prevPeriod(dmy(per.start), per.days.length, top ? s.flowWord[top] : null, pains.length ? Math.max(...pains) : null) });
    }
    if (blocks.length) sections.push({ title: s.bleeding, aside: s.periodOf(dmy(latest.start)), blocks });
  }

  // Energy, sleep and mood
  if (sel('daily') && data.dailyLogs.length) {
    const finite = (v: number | null | undefined): v is number => v != null && Number.isFinite(v);
    const energies = data.dailyLogs.map((l) => l.energy_level).filter(finite);
    const sleeps = data.dailyLogs.map((l) => l.sleep_hours).filter(finite);
    const avg = (xs: number[]) => (xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1);
    const moods: Record<string, number> = {};
    data.dailyLogs.forEach((l) => { if (l.mood) moods[l.mood] = (moods[l.mood] || 0) + 1; });
    const topMood = Object.entries(moods).sort((a, b) => b[1] - a[1])[0];
    const tiles: { label: string; value: string; sub?: string }[] = [];
    if (energies.length) tiles.push({ label: s.avgEnergy, value: `${avg(energies)} / 10`, sub: `n=${energies.length}` });
    if (sleeps.length) tiles.push({ label: s.avgSleep, value: `${avg(sleeps)} ${s.hours}`, sub: `n=${sleeps.length}` });
    if (topMood) tiles.push({ label: s.mood, value: topMood[0], sub: s.nOf(topMood[1], data.dailyLogs.length) });
    if (tiles.length) sections.push({ title: s.daily, aside: `${s.lastRange(rangeDays)} · ${s.entries(data.dailyLogs.length)}`, blocks: [{ kind: 'tiles', tiles }] });
  }

  // Symptoms
  if (sel('symptoms')) {
    const blocks: ReportBlock[] = [];
    const counts: Record<string, number> = {};
    const symptomLogs = data.dailyLogs.filter((log) => !log.health_sleep_only);
    symptomLogs.forEach((l) => new Set(l.symptoms ?? []).forEach((x) => { counts[x] = (counts[x] || 0) + 1; }));
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
    if (top.length) {
      blocks.push({ kind: 'caption', text: s.topDaily });
      blocks.push({ kind: 'progress', rows: top.map(([name, n]) => ({ label: name, pct: n / symptomLogs.length, right: s.nOf(n, symptomLogs.length) })) });
    }
    // Only explicitly recorded symptoms contribute to the average or denominator. Skin notes and areas stay private.
    const rows = SYMPTOM_KEYS.flatMap((key) => {
      const values = data.pmosEntries.flatMap((entry) => { const v = scoresFromEntry(entry)[key]; return v == null ? [] : [v]; });
      const present = values.filter((v) => v > 0).length;
      return values.length ? [{ key, present, n: values.length, average: values.reduce<number>((a, b) => a + b, 0) / values.length }] : [];
    });
    if (rows.length) {
      blocks.push({ kind: 'caption', text: s.hormonal(data.pmosEntries.length) });
      blocks.push({
        kind: 'progress',
        rows: rows.map((r) => ({
          label: symptomLabel(r.key, data.lang),
          pct: r.average / 3,
          right: `${s.nOf(r.present, r.n)} · ${r.average.toFixed(1)} / 3 (n=${r.n})`,
        })),
      });
    }
    if (blocks.length) sections.push({ title: s.symptoms, aside: s.lastRange(rangeDays), blocks });
  }

  // Labs, blood pressure and post-meal glucose
  if (p && (p.labs.length || p.bloodPressure || p.postMealGlucose?.count)) {
    const blocks: ReportBlock[] = [];
    if (p.labs.length || p.bloodPressure) {
      const status = (f: 'low' | 'high' | 'ok' | null): [string, Tone] =>
        f === 'high' ? [s.above, 'warn'] : f === 'low' ? [s.below, 'warn'] : f === 'ok' ? [s.within, 'muted'] : ['—', 'muted'];
      const rows = p.labs.map((l) => {
        const [label, tone] = status(l.flag);
        return { cells: [l.label, l.value, l.range ?? '—', label, dmy(l.date)], tones: [undefined, undefined, 'muted', tone, 'muted'] as (Tone | undefined)[] };
      });
      if (p.bloodPressure) {
        const bp = p.bloodPressure;
        rows.push({ cells: [s.bp, `${bp.value} mmHg`, '< 120/80', capitalize(bp.category), dmy(bp.date)], tones: [undefined, undefined, 'muted', bp.category === 'normal' ? 'muted' : 'warn', 'muted'] });
      }
      blocks.push(
        { kind: 'table', columns: s.labCols, widths: [0.31, 0.15, 0.16, 0.22, 0.16], rows },
        { kind: 'text', tone: 'muted', text: s.labsNote + (p.homaNeedsInsulin ? s.homaNote : '') },
      );
    }
    if (p.postMealGlucose?.count) {
      const pm = p.postMealGlucose;
      blocks.push({ kind: 'caption', text: s.postMealTitle });
      const pmTiles: { label: string; value: string; sub?: string }[] = [
        { label: s.postMealAvg, value: `${Math.round(pm.averageMgDl)} mg/dL`, sub: s.readingsCount(pm.count) },
      ];
      if (pm.count120 > 0 && pm.average120MgDl != null) {
        pmTiles.push({
          label: s.postMealAvg2h,
          value: `${Math.round(pm.average120MgDl)} mg/dL`,
          sub: pm.spikes120 > 0 ? `${s.readingsCount(pm.count120)} · ${s.postMealSpikes(pm.spikes120)}` : s.readingsCount(pm.count120),
        });
      }
      blocks.push({ kind: 'tiles', tiles: pmTiles });
      if (pm.meals.length > 0) {
        blocks.push({ kind: 'caption', text: s.postMealMeals });
        blocks.push({
          kind: 'pairs',
          rows: pm.meals.map((m) => ({
            label: m.label,
            value: `${Math.round(m.averageMgDl)} mg/dL (${s.readingsCount(m.count)})${m.aboveThreshold ? ` · ${s.postMealHigh2h}` : ''}`,
          })),
        });
      }
      if (!p.labs.length && !p.bloodPressure) {
        blocks.push({ kind: 'text', tone: 'muted', text: s.postMealNote });
      }
    }
    sections.push({ title: s.labs, blocks });
  }

  // Evolution of each marker with two or more results
  if (p?.labTrends?.length) {
    sections.push({ title: s.trends, blocks: [...p.labTrends.map(trendBlock), { kind: 'text', tone: 'muted', text: s.trendsNote }] });
  }

  // Medication
  if (p && (p.medications.length || p.sideEffects?.length)) {
    const blocks: ReportBlock[] = [];
    if (p.medications.length) {
      const cards = p.medications.map((m) => {
        const pct = m.adherencePct;
        const right = data.hideNumbers
          ? undefined
          : m.total && m.total >= 3 && m.taken != null ? s.taken(m.taken, m.total) : pct != null ? s.takenPct(pct) : undefined;
        const logged = doseMismatch(data, m);
        const notes = [
          ...(logged && m.dose ? [s.cardDose(m.dose)] : []),
          ...(logged ? [s.loggedDose(dmy(logged.date), logged.dose)] : []),
          ...(m.notes ? [`${s.instructions}: ${m.notes}`] : []),
        ];
        return {
          title: `${m.name}${m.dose && !logged ? ` ${m.dose}` : ''}`,
          detail: `${m.schedule}${m.since ? ` · ${s.since} ${dmy(m.since)}` : ''}`,
          right, rightTone: (pct != null && pct < 80 ? 'warn' : 'good') as Tone,
          notes: notes.length ? notes : undefined,
        };
      });
      blocks.push({ kind: 'cards', cards });
    }
    if (p.sideEffects?.length) {
      blocks.push({ kind: 'caption', text: s.sideEffects });
      blocks.push({
        kind: 'pairs',
        rows: p.sideEffects.map((m) => ({
          label: m.medication,
          value: m.entries.map((e) => `${dmy(e.date)}: ${e.effect}${e.severity ? ` (${e.severity})` : ''}`).join(' · '),
        })),
      });
    }
    sections.push({ title: s.meds, aside: s.lastRange(rangeDays), blocks });
  }

  // Habits
  if (sel('habits') && data.habits.length) {
    const rows = data.habits.map((h) => {
      const done = Math.min(7, new Set(data.habitLogs.filter((l) => l.habit_id === h.id && l.completed).map((l) => l.date)).size);
      return { label: h.name, pct: done / 7, right: s.habitDays(done) };
    });
    const blocks: ReportBlock[] = [{ kind: 'progress', rows }];
    if (rows.every((r) => r.pct === 0)) blocks.push({ kind: 'text', tone: 'muted', text: s.noHabits });
    sections.push({ title: s.habits, aside: s.last7, blocks });
  }

  // Hirsutism
  if (p?.hirsutism?.scores.length) {
    const scores = p.hirsutism.scores.slice(-4);
    const months = scores.map((x) => x.date.slice(0, 7));
    const tiles = scores.map((x, i) => ({
      label: months.filter((m) => m === months[i]).length > 1 ? dmy(x.date) : monthLong(x.date),
      value: String(x.total),
      sub: i === scores.length - 1 ? s.selfAssessed : undefined,
    }));
    const blocks: ReportBlock[] = [{ kind: 'tiles', tiles }];
    const hasAreas = scores.some((x) => x.areas && FG_AREAS.some((a) => x.areas?.[a.key] != null));
    if (hasAreas) {
      const dateW = 0.14;
      const widths = [1 - scores.length * dateW, ...scores.map(() => dateW)];
      blocks.push({ kind: 'caption', text: s.hirsByZone });
      blocks.push({
        kind: 'table',
        columns: [s.hirsZoneCol, ...scores.map((x) => dmy(x.date))],
        widths,
        rows: FG_AREAS.map((area) => ({
          cells: [
            area[data.lang],
            ...scores.map((x) => {
              const v = x.areas?.[area.key];
              return v != null ? `${v}/4` : '—';
            }),
          ],
          tones: [
            undefined,
            ...scores.map((x): Tone | undefined => {
              const v = x.areas?.[area.key];
              return v == null ? 'muted' : v >= 3 ? 'warn' : undefined;
            }),
          ],
        })),
      });
    }
    sections.push({ title: s.hirsutism, aside: s.hirsAside, blocks });
  }

  // Wellbeing
  if (p?.wellbeing) {
    const w = p.wellbeing;
    sections.push({
      title: s.wellbeing, aside: s.checkOf(dmy(w.date)),
      blocks: [
        { kind: 'tiles', tiles: [
          { label: s.phq, value: `${w.phq2 ?? '—'} / 6` },
          { label: s.gad, value: `${w.gad2 ?? '—'} / 6` },
          { label: s.apnea, value: `${w.sleepSigns} / 3` },
        ] },
        { kind: 'text', tone: 'muted', text: s.wellbeingNote },
      ],
    });
  }

  // Medical history
  if (p?.diagnosis) {
    const d = p.diagnosis;
    const rows = [
      ...(d.phenotype ? [{ label: s.phenotype, value: d.phenotype }] : []),
      ...(d.diagnosedOn ? [{ label: s.diagnosedOn, value: dmy(d.diagnosedOn) }] : []),
      ...(d.criteria.length ? [{ label: s.criteria, value: d.criteria.join('; ') }] : []),
      ...(d.notes ? [{ label: s.notes, value: d.notes }] : []),
      ...d.events.map((e) => ({ label: dmy(e.date), value: `${e.kind}: ${e.summary}` })),
    ];
    if (rows.length) sections.push({ title: s.history, blocks: [{ kind: 'pairs', rows }] });
  }

  // Questions
  const asked = [...(p?.questions ?? []), ...(p?.observations ?? [])];
  if (asked.length) sections.push({ title: s.questions, blocks: [{ kind: 'list', items: asked }] });

  // Cover: one page to read first. With a single section it would only repeat it.
  const cover = sections.length > 1 ? selectCover(data, iso(from)) : null;
  if (cover) {
    const heading = (text: string, more = 0): ReportBlock => ({ kind: 'caption', text: more ? `${text} (${s.andMore(more)})` : text });
    const dosed = (m: { name: string; dose: string | null }) => shorten(`${m.name}${m.dose ? ` ${m.dose}` : ''}`, COVER_MAX.nameChars);
    const blocks: ReportBlock[] = [];
    if (cover.changes.length) {
      blocks.push(heading(s.coverChanges, cover.moreChanges), {
        kind: 'pairs',
        rows: cover.changes.map((c) => ({
          label: dmy(c.date),
          value: c.kind === 'medication' ? `${s.started}: ${dosed(c)}`
            : c.kind === 'dose' ? `${s.newDose}: ${dosed(c)}`
            : c.kind === 'lab' ? `${c.label}: ${s.fromTo(num(c.before), num(c.after))} ${c.unit}`.trim()
            : c.kind === 'first_lab' ? `${s.firstLab}: ${c.label}, ${c.value}`
            : s.newPeriod,
        })),
      });
    }
    if (cover.trends.length) blocks.push(heading(s.coverTrends), ...cover.trends.map((t) => ({ ...trendBlock(t), compact: true })));
    if (cover.medications.length) {
      blocks.push(heading(s.coverMeds, cover.moreMedications), { kind: 'text', tone: 'default', text: cover.medications.map((m) => `${dosed(m)}${m.paused ? ` (${s.paused})` : ''}`).join(' · ') });
    }
    if (cover.questions.length) blocks.push(heading(s.coverQuestions, cover.moreQuestions), { kind: 'list', items: cover.questions, maxLines: 2 });
    sections.unshift({ title: s.cover, aside: periodLabel, blocks, pageBreakAfter: true });
  }

  const excluded = data.sections ? REPORT_SECTION_KEYS.filter((k) => !data.sections![k]).map((k) => s.sectionNames[k]) : [];

  return {
    brand: 'Azela',
    tagline: s.tagline,
    patient: data.userName,
    meta: [
      `${s.reportDate}: ${dmy(today)}`,
      `${s.period}: ${periodLabel}`,
      ...(data.focus ? [`${s.focus}: ${data.focus}`] : []),
    ],
    notice: { label: s.noticeLabel, text: s.notice + (irregular ? s.noticeIrregular : '.') },
    sections,
    disclaimer: s.disclaimer + (excluded.length ? s.excluded(joinList(excluded, s.and)) : ''),
    footer: s.footer(data.generatedAt),
    pageLabel: s.page,
    fileName: `${s.file}_${today}.pdf`,
  };
}
