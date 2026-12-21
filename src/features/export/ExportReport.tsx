'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useCycleInfo } from '@/hooks/useCycleInfo';
import { useLanguage } from '@/i18n/LanguageContext';
import { usePMOSOverview } from '@/hooks/usePMOSOverview';
import { usePmosToolsVisible } from '@/hooks/useOnboardingAnswers';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { useAppointments } from '@/hooks/useAppointments';
import { lastPastAppointment } from '@/lib/pmos/appointments';
import { daysSinceLastVisit } from '@/lib/pmos/visitContinuity';
import { toLocalISO } from '@/lib/medications/schedule';
import { sliceToRange, useMedicalReport } from './useMedicalReport';
import { DEFAULT_REPORT_SECTIONS, effectiveReportSections, NUMERIC_REPORT_SECTIONS, REPORT_RANGES, type ReportRange, type ReportSection, type ReportSections } from '@/lib/reports/sections';
import { Icon } from '@/components/ui/Icon';
import { Switch } from '@/features/health/pmos/ui';
import type { ReportPage } from '@/lib/reports/reportLayout';
import { ReportPreview } from './ReportPreview';
import { useAppStore } from '@/stores/appStore';
import { recordExportEntry } from '@/lib/privacy/exportHistory';

type Lang = 'es' | 'en';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const TEXT = {
  es: {
    title: 'Informe médico',
    subtitle: 'Elige qué incluir en el PDF para tu próxima consulta',
    stats: { cycles: 'Ciclos registrados', daily: 'Registros diarios', symptoms: 'Síntomas registrados', habits: 'Hábitos activos' },
    include: 'Qué incluir',
    includeHelp: 'Solo se incluyen las secciones activas que tienen datos.',
    rangeLabel: 'Período del informe',
    ranges: { 30: '30 días', 90: '3 meses', 180: '6 meses' } as Record<ReportRange, string>,
    sinceLastVisit: 'Desde mi última consulta',
    groups: { cycle: 'Ciclo', wellbeing: 'Síntomas y bienestar', treatment: 'Tratamiento y análisis', habits: 'Hábitos y consulta' },
    sections: {
      cycle: { label: 'Historial de ciclos, sangrado y estimaciones', short: 'Historial de ciclos' },
      pattern: { label: 'Patrón del ciclo y ovulación', short: 'Patrón del ciclo y ovulación' },
      daily: { label: 'Energía, sueño y ánimo', short: 'Energía, sueño y ánimo' },
      symptoms: { label: 'Frecuencia e intensidad de síntomas', short: 'Síntomas' },
      wellbeing: { label: 'Chequeo de bienestar (ánimo, ansiedad y sueño)', short: 'Chequeo de bienestar' },
      medications: { label: 'Medicación, indicaciones y adherencia', short: 'Medicación' },
      labs: { label: 'Análisis, HOMA-IR, andrógenos libres y presión', short: 'Análisis' },
      hirsutism: { label: 'Escala de vello (mFG)', short: 'Escala de vello (mFG)' },
      habits: { label: 'Cumplimiento de hábitos', short: 'Cumplimiento de hábitos' },
      questions: { label: 'Preguntas y observaciones seleccionadas', short: 'Preguntas y observaciones seleccionadas' },
      history: { label: 'Historial médico', short: 'Historial médico' },
    } as Record<ReportSection, { label: string; short: string }>,
    count: {
      cycles: (n: number) => plural(n, 'ciclo', 'ciclos'),
      logs: (n: number) => plural(n, 'registro', 'registros'),
      checks: (n: number) => plural(n, 'chequeo', 'chequeos'),
      meds: (n: number) => plural(n, 'medicamento', 'medicamentos'),
      results: (n: number) => plural(n, 'resultado', 'resultados'),
      scores: (n: number) => plural(n, 'puntuación', 'puntuaciones'),
      habits: (n: number) => plural(n, 'hábito', 'hábitos'),
      questions: (n: number) => plural(n, 'elemento', 'elementos'),
    },
    historyDetail: 'Diagnóstico y eventos',
    noData: 'Sin datos: no se incluirá',
    hiddenByNoNumbers: 'Excluida por modo sin números',
    noNumbersBanner: 'Modo sin números activo: las secciones con valores numéricos se excluyen del PDF.',
    privacyNote: 'El historial médico y el bienestar empiezan apagados. Tus fotos privadas y los datos de actividad sexual nunca se incluyen.',
    preview: 'Vista previa',
    previewMeta: (n: number, pages: number) => `${plural(n, 'sección', 'secciones')} · ~${plural(pages, 'página', 'páginas')}`,
    reportKicker: 'Informe de salud',
    emptyPreview: 'Activa al menos una sección con datos.',
    selectOne: 'Selecciona al menos una sección para descargar el informe.',
    generationError: 'No pudimos generar el PDF. Vuelve a intentarlo.',
    generating: 'Generando…',
    downloadPdf: 'Descargar PDF',
    fullPreview: 'Ver vista previa completa',
    previewTitle: 'Vista previa del PDF',
    previewSubtitle: 'Así se verá el informe en tamaño A4',
    changeSections: 'Cambiar secciones',
    previewLoading: 'Preparando la vista previa…',
    previewError: 'No pudimos preparar la vista previa. Vuelve a intentarlo.',
    pageLabel: (i: number, n: number) => `Página ${i} de ${n}`,
    notes: [
      'Tu nombre y la fecha del informe siempre aparecen.',
      'El PDF se descarga en tu dispositivo y nunca se envía automáticamente. Tú decides a quién dárselo.',
      'Se basa en lo que registras. No es un diagnóstico ni reemplaza el criterio de tu médica.',
    ],
    locale: 'es-MX',
    defaultPatient: 'Paciente',
  },
  en: {
    title: 'Medical report',
    subtitle: 'Choose what to include in the PDF for your next appointment',
    stats: { cycles: 'Cycles logged', daily: 'Daily logs', symptoms: 'Symptoms logged', habits: 'Active habits' },
    include: 'What to include',
    includeHelp: 'Only active sections that have data are included.',
    rangeLabel: 'Report period',
    ranges: { 30: '30 days', 90: '3 months', 180: '6 months' } as Record<ReportRange, string>,
    sinceLastVisit: 'Since my last visit',
    groups: { cycle: 'Cycle', wellbeing: 'Symptoms & wellbeing', treatment: 'Treatment & labs', habits: 'Habits & appointment' },
    sections: {
      cycle: { label: 'Cycle history, bleeding and estimates', short: 'Cycle history' },
      pattern: { label: 'Cycle pattern and ovulation', short: 'Cycle pattern and ovulation' },
      daily: { label: 'Energy, sleep and mood', short: 'Energy, sleep and mood' },
      symptoms: { label: 'Symptom frequency and intensity', short: 'Symptoms' },
      wellbeing: { label: 'Wellbeing check-in (mood, anxiety and sleep)', short: 'Wellbeing check-in' },
      medications: { label: 'Medication, instructions and adherence', short: 'Medication' },
      labs: { label: 'Labs, HOMA-IR, free androgens and blood pressure', short: 'Labs' },
      hirsutism: { label: 'Hair growth score (mFG)', short: 'Hair growth score (mFG)' },
      habits: { label: 'Habit completion', short: 'Habit completion' },
      questions: { label: 'Questions and selected observations', short: 'Questions and selected observations' },
      history: { label: 'Medical history', short: 'Medical history' },
    } as Record<ReportSection, { label: string; short: string }>,
    count: {
      cycles: (n: number) => plural(n, 'cycle', 'cycles'),
      logs: (n: number) => plural(n, 'entry', 'entries'),
      checks: (n: number) => plural(n, 'check-in', 'check-ins'),
      meds: (n: number) => plural(n, 'medication', 'medications'),
      results: (n: number) => plural(n, 'result', 'results'),
      scores: (n: number) => plural(n, 'score', 'scores'),
      habits: (n: number) => plural(n, 'habit', 'habits'),
      questions: (n: number) => plural(n, 'item', 'items'),
    },
    historyDetail: 'Diagnosis and events',
    noData: 'No data: will not be included',
    hiddenByNoNumbers: 'Excluded by no-numbers mode',
    noNumbersBanner: 'No-numbers mode is on: sections with numeric values are excluded from the PDF.',
    privacyNote: 'Medical history and wellbeing start off. Your private photos and sexual-activity data are never included.',
    preview: 'Preview',
    previewMeta: (n: number, pages: number) => `${plural(n, 'section', 'sections')} · ~${plural(pages, 'page', 'pages')}`,
    reportKicker: 'Health report',
    emptyPreview: 'Turn on at least one section with data.',
    selectOne: 'Select at least one section to download the report.',
    generationError: 'We could not generate the PDF. Please try again.',
    generating: 'Generating…',
    downloadPdf: 'Download PDF',
    fullPreview: 'See full preview',
    previewTitle: 'PDF preview',
    previewSubtitle: 'This is how the report will look on A4',
    changeSections: 'Change sections',
    previewLoading: 'Preparing the preview…',
    previewError: 'We could not prepare the preview. Please try again.',
    pageLabel: (i: number, n: number) => `Page ${i} of ${n}`,
    notes: [
      'Your name and the report date always appear.',
      'The PDF downloads to your device and is never sent automatically. You decide who gets it.',
      'It is based on what you log. It is not a diagnosis and does not replace your doctor’s judgement.',
    ],
    locale: 'en-US',
    defaultPatient: 'Patient',
  },
} satisfies Record<Lang, unknown>;

const SECTION_ICONS: Record<ReportSection, string> = {
  cycle: 'water_drop', pattern: 'calendar', daily: 'monitor_heart', symptoms: 'medical_services', wellbeing: 'favorite',
  medications: 'medication', labs: 'science', hirsutism: 'spa', habits: 'check_circle',
  questions: 'help', history: 'history',
};

const GROUPS: { key: 'cycle' | 'wellbeing' | 'treatment' | 'habits'; sections: ReportSection[] }[] = [
  { key: 'cycle', sections: ['cycle', 'pattern'] },
  { key: 'wellbeing', sections: ['daily', 'symptoms', 'wellbeing'] },
  { key: 'treatment', sections: ['medications', 'labs', 'hirsutism'] },
  { key: 'habits', sections: ['habits', 'questions', 'history'] },
];

/** Head-only counts for sections whose rows are not loaded elsewhere on this page. */
function useExtraCounts() {
  const [counts, setCounts] = useState<{ questions: number; wellbeing: number } | null>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { if (live) setCounts({ questions: 0, wellbeing: 0 }); return; }
      const [q, w, observations] = await Promise.all([
        supabase.from('doctor_questions').select('id', { count: 'exact', head: true }).eq('user_id', user.id).eq('done', false),
        supabase.from('wellbeing_checks').select('id', { count: 'exact', head: true }).eq('user_id', user.id),
        supabase.from('visit_observations').select('id', { count: 'exact', head: true }).eq('user_id', user.id).eq('include_in_report', true),
      ]);
      if (live) setCounts({ questions: (q.count ?? 0) + (observations.count ?? 0), wellbeing: w.error ? 0 : w.count ?? 0 });
    })();
    return () => { live = false; };
  }, []);
  return counts;
}

export default function ExportReport() {
  const { language } = useLanguage();
  const userId = useAppStore((s) => s.user?.id ?? null);
  const lang: Lang = language === 'es' ? 'es' : 'en';
  const tx = TEXT[lang];
  const { cycleInfo, loading: cycleLoading } = useCycleInfo();
  const { data: overview, loading: overviewLoading } = usePMOSOverview();
  const showPmos = usePmosToolsVisible();
  const { hideNumbers } = useDisplayPrefs();
  const appts = useAppointments();
  const todayIso = overview?.today ?? toLocalISO(new Date());
  const lastVisit = appts.available ? lastPastAppointment(appts.items, todayIso) : null;
  const extra = useExtraCounts();
  const [sections, setSections] = useState<ReportSections>({ ...DEFAULT_REPORT_SECTIONS });
  const selected = useMemo(() => effectiveReportSections(sections, showPmos, hideNumbers), [sections, showPmos, hideNumbers]);
  const { data: reportData, loading, generating, error: generationError, generate, preview } = useMedicalReport({
    lang, defaultPatient: tx.defaultPatient, overview, cycleInfo, focus: showPmos ? (lang === 'es' ? 'SOMP' : 'PMOS') : null, hideNumbers,
  });
  const [range, setRange] = useState<ReportRange>(30);
  const [useLastVisit, setUseLastVisit] = useState(false);
  const effectiveSince = useLastVisit && lastVisit ? lastVisit.date : null;
  const effectiveRangeDays = effectiveSince ? daysSinceLastVisit(effectiveSince, todayIso) : range;
  const ranged = reportData ? sliceToRange(reportData, effectiveRangeDays, effectiveSince) : null;
  const [view, setView] = useState<'choose' | 'preview'>('choose');
  const [previewPages, setPreviewPages] = useState<ReportPage[] | null>(null);
  const [previewState, setPreviewState] = useState<'idle' | 'loading' | 'error'>('idle');

  const isLoading = loading || cycleLoading || overviewLoading || !extra;

  const rangeStart = new Date();
  rangeStart.setDate(rangeStart.getDate() - (effectiveRangeDays - 1));
  const rangeStartIso = effectiveSince ?? `${rangeStart.getFullYear()}-${String(rangeStart.getMonth() + 1).padStart(2, '0')}-${String(rangeStart.getDate()).padStart(2, '0')}`;
  const postMealCount = overview?.mealReadings.filter((m) => !!m.date && m.date >= rangeStartIso).length ?? 0;

  const n = {
    cycles: overview?.periodStarts.length ?? 0,
    daily: ranged?.dailyLogs.length ?? 0,
    symptoms: ranged?.pmosEntries.length ?? 0,
    habits: reportData?.habits.length ?? 0,
    meds: overview?.medications.filter((m) => m.active !== false).length ?? 0,
    labs: (overview?.labs.length ?? 0) + (overview?.latestBloodPressure ? 1 : 0) + postMealCount,
    hirsutism: overview?.hirsutism.length ?? 0,
    questions: extra?.questions ?? 0,
    wellbeing: extra?.wellbeing ?? 0,
  };

  /** Detail line under each row; null count means the section has nothing to show. */
  const detail: Record<ReportSection, string | null> = {
    cycle: n.cycles || reportData?.lastPeriodStart ? tx.count.cycles(n.cycles) : null,
    pattern: overview && n.cycles >= 2 ? tx.count.cycles(n.cycles) : null,
    daily: n.daily ? tx.count.logs(n.daily) : null,
    symptoms: n.symptoms ? tx.count.logs(n.symptoms) : null,
    wellbeing: n.wellbeing ? tx.count.checks(n.wellbeing) : null,
    medications: n.meds ? tx.count.meds(n.meds) : null,
    labs: n.labs ? tx.count.results(n.labs) : null,
    hirsutism: n.hirsutism ? tx.count.scores(n.hirsutism) : null,
    habits: n.habits ? tx.count.habits(n.habits) : null,
    questions: n.questions ? tx.count.questions(n.questions) : null,
    history: tx.historyDetail,
  };

  const groups = GROUPS
    .map((g) => ({ ...g, sections: g.sections.filter((s) => showPmos || s !== 'hirsutism') }))
    .filter((g) => g.sections.length);
  const ordered = groups.flatMap((g) => g.sections);
  const included = ordered.filter((s) => selected[s] && detail[s] !== null);
  const hasSelection = Object.values(selected).some(Boolean);
  const pages = Math.max(1, Math.ceil(included.length / 4));

  const today = new Date().toLocaleDateString(tx.locale, { day: 'numeric', month: 'short', year: 'numeric' }).replace('.', '');
  const patient = reportData?.userName ?? tx.defaultPatient;

  const handleGenerate = async () => {
    if (!reportData || !hasSelection) return;
    const ok = await generate(selected, effectiveRangeDays, effectiveSince);
    if (ok) {
      recordExportEntry(userId, {
        format: 'pdf',
        source: 'report',
        rangeDays: effectiveRangeDays,
        itemCount: included.length,
      });
    }
  };

  useEffect(() => {
    if (view !== 'preview') return;
    let current = true;
    setPreviewPages(null);
    setPreviewState('loading');
    if (!isLoading) {
      void preview(selected, effectiveRangeDays, effectiveSince).then((result) => {
        if (!current) return;
        setPreviewPages(result);
        setPreviewState(result ? 'idle' : 'error');
      }).catch(() => { if (current) setPreviewState('error'); });
    }
    return () => { current = false; };
  }, [view, isLoading, preview, selected, effectiveRangeDays, effectiveSince]);

  const openPreview = () => setView('preview');

  const canDownload = !isLoading && !generating && !!reportData && hasSelection;
  const downloadButton = (className: string) => (
    <button
      type="button"
      onClick={handleGenerate}
      disabled={!canDownload}
      className={`flex items-center justify-center gap-2 bg-primary text-primary-foreground rounded-full font-semibold hover:bg-primary-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${className}`}
    >
      <Icon name={generating ? 'progress_activity' : 'download'} size={20} className={generating ? 'animate-spin' : ''} />
      {generating ? tx.generating : tx.downloadPdf}
    </button>
  );

  if (view === 'preview') {
    return (
      <div className="flex-1 overflow-y-auto h-full relative scrollbar-hide">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex flex-col gap-6 pb-32">
          <header className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h1 className="text-foreground text-2xl sm:text-[32px] font-semibold leading-tight tracking-[-0.025em] text-balance">{tx.previewTitle}</h1>
              <p className="text-muted-foreground text-base">{tx.previewSubtitle}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => setView('choose')}
                className="min-h-12 flex items-center gap-2 rounded-full bg-card px-5 font-semibold text-foreground border border-border hover:bg-muted transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                <Icon name="tune" size={18} />
                {tx.changeSections}
              </button>
              {downloadButton('min-h-12 px-6 text-base')}
            </div>
          </header>
          {generationError && <p role="alert" className="text-sm text-destructive">{tx.generationError}</p>}
          <div className="rounded-3xl bg-muted px-3 sm:px-8 lg:px-16 py-6 sm:py-10" aria-busy={previewState === 'loading'}>
            {previewState === 'loading' && (
              <p role="status" className="flex items-center justify-center gap-2 py-24 text-muted-foreground">
                <Icon name="progress_activity" size={20} className="animate-spin text-primary" />
                {tx.previewLoading}
              </p>
            )}
            {previewState === 'error' && <p role="alert" className="py-24 text-center text-destructive">{tx.previewError}</p>}
            {previewPages && <ReportPreview pages={previewPages} pageLabel={tx.pageLabel} />}
          </div>
        </div>
      </div>
    );
  }

  const statCards = [
    { label: tx.stats.cycles, value: n.cycles },
    { label: tx.stats.daily, value: n.daily },
    { label: tx.stats.symptoms, value: n.symptoms },
    { label: tx.stats.habits, value: n.habits },
  ];

  return (
    <div className="flex-1 overflow-y-auto h-full relative scrollbar-hide">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex flex-col gap-6 pb-32">
        <header className="flex flex-col gap-1">
          <h1 className="text-foreground text-2xl sm:text-[32px] font-semibold leading-tight tracking-[-0.025em] text-balance">{tx.title}</h1>
          <p className="text-muted-foreground text-base">{tx.subtitle}</p>
        </header>

        {!hideNumbers && (
          <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {statCards.map((s) => (
              <div key={s.label} className="bg-card rounded-3xl px-5 sm:px-6 py-5 flex flex-col gap-1 min-w-0">
                <dt className="text-muted-foreground text-sm leading-snug">{s.label}</dt>
                <dd className="text-foreground text-[28px] sm:text-[32px] font-semibold tracking-[-0.025em] tabular-nums leading-tight">{isLoading ? '–' : s.value}</dd>
              </div>
            ))}
          </dl>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
          {/* Section choices */}
          <section className="lg:col-span-7 bg-card rounded-3xl p-5 sm:p-7 flex flex-col gap-5" aria-labelledby="report-include">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex flex-col gap-0.5">
                <h2 id="report-include" className="text-foreground text-xl font-semibold">{tx.include}</h2>
                <p className="text-muted-foreground text-sm">{tx.includeHelp}</p>
              </div>
              <div role="radiogroup" aria-label={tx.rangeLabel} className="flex flex-wrap rounded-full bg-muted p-1">
                {lastVisit && (
                  <button type="button" role="radio" aria-checked={useLastVisit} disabled={generating} onClick={() => setUseLastVisit(true)}
                    className={`min-h-10 rounded-full px-4 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${useLastVisit ? 'bg-foreground text-background font-semibold' : 'text-muted-foreground hover:text-foreground'}`}>
                    {tx.sinceLastVisit}
                  </button>
                )}
                {REPORT_RANGES.map((r) => (
                  <button key={r} type="button" role="radio" aria-checked={!useLastVisit && range === r} disabled={generating} onClick={() => { setUseLastVisit(false); setRange(r); }}
                    className={`min-h-10 rounded-full px-4 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${!useLastVisit && range === r ? 'bg-foreground text-background font-semibold' : 'text-muted-foreground hover:text-foreground'}`}>
                    {tx.ranges[r]}
                  </button>
                ))}
              </div>
            </div>

            {hideNumbers && (
              <p role="note" className="flex items-start gap-3 rounded-2xl bg-secondary px-4 py-3 text-sm text-muted-foreground">
                <Icon name="visibility_off" size={18} className="mt-0.5 shrink-0" />
                <span>{tx.noNumbersBanner}</span>
              </p>
            )}

            {groups.map((group) => (
              <div key={group.key} className="flex flex-col gap-2">
                <h3 className="px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{tx.groups[group.key]}</h3>
                {group.sections.map((key) => {
                  const lockedByNoNumbers = hideNumbers && NUMERIC_REPORT_SECTIONS.includes(key);
                  const on = selected[key];
                  const info = detail[key];
                  const label = tx.sections[key].label;
                  return (
                    <div key={key}
                      className={`flex items-center gap-4 rounded-2xl px-3 sm:px-4 py-3 border transition-colors ${on ? 'bg-muted border-transparent' : 'bg-card border-border'}`}>
                      <span className={`size-11 shrink-0 rounded-xl flex items-center justify-center ${on ? 'bg-rosa-soft text-primary' : 'bg-muted text-muted-foreground'}`} aria-hidden>
                        <Icon name={SECTION_ICONS[key]} size={20} />
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-foreground font-semibold leading-snug">{label}</p>
                        <p className={`text-sm leading-snug ${!lockedByNoNumbers && info === null ? 'text-durazno-ink' : 'text-muted-foreground'}`}>
                          {lockedByNoNumbers ? tx.hiddenByNoNumbers : isLoading ? '…' : info ?? tx.noData}
                        </p>
                      </div>
                      <Switch checked={on} label={label} disabled={generating || lockedByNoNumbers}
                        onChange={(v) => setSections((prev) => ({ ...prev, [key]: v }))} />
                    </div>
                  );
                })}
              </div>
            ))}

            <p className="flex items-start gap-3 rounded-2xl bg-verde-soft px-4 py-3 text-sm text-foreground">
              <Icon name="lock" size={18} className="mt-0.5 text-verde-ink" />
              <span>{tx.privacyNote}</span>
            </p>
          </section>

          {/* Preview + download */}
          <aside className="lg:col-span-5 lg:sticky lg:top-6 bg-card rounded-3xl p-5 sm:p-7 flex flex-col gap-5" aria-labelledby="report-preview">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="report-preview" className="text-foreground text-xl font-semibold">{tx.preview}</h2>
              <p className="text-muted-foreground text-sm tabular-nums">{tx.previewMeta(included.length, pages)}</p>
            </div>

            <div className="rounded-3xl bg-muted px-6 sm:px-10 pt-5" aria-hidden>
              <div className="mx-auto max-w-sm min-h-[26rem] bg-[light-dark(#FFFFFF,#352C3C)] rounded-t-md shadow-md dark:shadow-black/40 border-t-4 border-primary overflow-hidden">
                <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-border text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-foreground">Azela</p>
                    <p className="text-muted-foreground">{tx.reportKicker}</p>
                  </div>
                  <div className="text-right min-w-0">
                    <p className="truncate text-foreground">{patient}</p>
                    <p className="text-muted-foreground">{today}</p>
                  </div>
                </div>
                <ul className="px-5 py-4 flex flex-col gap-4">
                  {included.length === 0 && <li className="text-xs text-muted-foreground">{tx.emptyPreview}</li>}
                  {included.map((key) => (
                    <li key={key} className="flex flex-col gap-1.5">
                      <p className="border-l-[3px] border-primary pl-2 text-xs font-semibold leading-tight text-foreground">{tx.sections[key].short}</p>
                      <span className="h-1 w-11/12 rounded-full bg-[light-dark(#F1EBEE,#4A3F52)]" />
                      <span className="h-1 w-2/3 rounded-full bg-[light-dark(#F1EBEE,#4A3F52)]" />
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {!hasSelection && <p role="status" className="text-sm text-muted-foreground">{tx.selectOne}</p>}
            {generationError && <p role="alert" className="text-sm text-destructive">{tx.generationError}</p>}

            <button
              type="button"
              onClick={openPreview}
              disabled={isLoading || !reportData || !hasSelection}
              className="w-full min-h-12 flex items-center justify-center gap-2 rounded-full bg-muted px-4 font-semibold text-foreground hover:bg-rosa-soft transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Icon name="visibility" size={20} />
              {tx.fullPreview}
            </button>
            {downloadButton('w-full min-h-14 px-4 text-lg')}

            <ul className="flex flex-col gap-2.5">
              {tx.notes.map((note) => (
                <li key={note} className="flex items-start gap-2.5 text-sm text-muted-foreground leading-relaxed">
                  <Icon name="check" size={16} className="mt-0.5 text-verde-ink" />
                  <span>{note}</span>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </div>
    </div>
  );
}
