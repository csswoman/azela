'use client';

import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { useCycleInfo } from '@/hooks/useCycleInfo';
import { useLanguage } from '@/i18n/LanguageContext';
import type { DailyLog, PMOSSymptomEntry, Habit, HabitLog } from '@/types';
import { toISODate } from '@/lib/cycle/cycleEngine';
import { usePMOSOverview } from '@/hooks/usePMOSOverview';
import { usePmosToolsVisible } from '@/hooks/useOnboardingAnswers';
import { buildPMOSReport } from './buildPMOSReport';
import { DEFAULT_REPORT_SECTIONS, effectiveReportSections, type ReportSection, type ReportSections } from '@/lib/reports/sections';
import { GardenCorner, PetalDrift, TitleSprig } from '@/components/ui/Botanical';

const TEXT = {
  es: {
    title: 'Reporte Médico',
    subtitle: 'Elige qué información incluir en el PDF para tu próxima consulta.',
    chooseSections: 'Elige qué compartir',
    sectionHelp: 'Solo se incluyen las secciones marcadas que tengan datos. Tu nombre y la fecha del reporte siempre aparecen. El PDF se descarga en tu dispositivo; tú decides a quién enviarlo.',
    selectOne: 'Selecciona al menos una sección para descargar el reporte.',
    generationError: 'No pudimos generar el PDF. Vuelve a intentarlo.',
    history: 'Diagnóstico registrado, notas y eventos médicos',
    cardTitle: 'Reporte de salud CycleSync',
    cardSubtitle: 'Datos integrales de ciclo y bienestar',
    reportContents: 'Contenido del reporte',
    dailyLogs: 'Registros diarios',
    pmosEntries: 'Registros de síntomas hormonales',
    activeHabits: 'Hábitos activos',
    sections: [
      { key: 'cycle', icon: 'water_drop', label: 'Historial del ciclo, sangrado y estimaciones de fase', color: 'text-primary' },
      { key: 'daily', icon: 'monitoring', label: 'Energía, sueño y estado de ánimo (30 días)', color: 'text-moss' },
      { key: 'symptoms', icon: 'medical_services', label: 'Frecuencia y severidad de síntomas registrados', color: 'text-destructive' },
      { key: 'habits', icon: 'check_circle', label: 'Tasas de cumplimiento de hábitos (7 días)', color: 'text-leaf' },
      { key: 'medications', icon: 'medication', label: 'Medicamentos, indicaciones médicas y adherencia (30 días)', color: 'text-primary' },
      { key: 'labs', icon: 'biotech', label: 'Últimos análisis de laboratorio, HOMA-IR, índice de andrógenos libres y presión arterial', color: 'text-primary' },
      { key: 'hirsutism', icon: 'spa', label: 'Tendencia de puntuación de hirsutismo (mFG)', color: 'text-primary' },
      { key: 'questions', icon: 'chat', label: 'Tus preguntas pendientes para la consulta médica', color: 'text-primary' },
    ],
    includeWellbeing: 'Incluir mi último chequeo de ánimo, ansiedad y sueño (PHQ-2 / GAD-2)',
    includeWellbeingSubtext: 'El chequeo de salud mental y el historial médico empiezan desactivados. Las fotos y los campos de actividad sexual quedan fuera. Revisa las notas y preguntas que hayas escrito antes de compartir.',
    generating: 'Generando...',
    downloadPdf: 'Descargar Reporte PDF',
    disclaimer: 'Este reporte se genera a partir de tus datos autorregistrados y tiene como fin orientar a profesionales de la salud durante las consultas. No constituye asesoramiento ni diagnóstico médico. Consulta siempre a un profesional sanitario cualificado para decisiones médicas.',
    locale: 'es-ES',
    defaultPatient: 'Paciente',
  },
  en: {
    title: 'Medical Report',
    subtitle: 'Choose what to include in the PDF for your next appointment.',
    chooseSections: 'Choose what to share',
    sectionHelp: 'Only checked sections with available data are included. Your name and the report date always appear. The PDF downloads to your device; you decide who receives it.',
    selectOne: 'Select at least one section to download the report.',
    generationError: 'We could not generate the PDF. Please try again.',
    history: 'Recorded diagnosis, notes and medical events',
    cardTitle: 'CycleSync Health Report',
    cardSubtitle: 'Comprehensive cycle & wellness data',
    reportContents: 'Report Contents',
    dailyLogs: 'Daily Logs',
    pmosEntries: 'Hormonal symptom entries',
    activeHabits: 'Active Habits',
    sections: [
      { key: 'cycle', icon: 'water_drop', label: 'Cycle history, bleeding and phase estimates', color: 'text-primary' },
      { key: 'daily', icon: 'monitoring', label: 'Energy, sleep, and mood trends (30 days)', color: 'text-moss' },
      { key: 'symptoms', icon: 'medical_services', label: 'Frequency and severity of recorded symptoms', color: 'text-destructive' },
      { key: 'habits', icon: 'check_circle', label: 'Habit completion rates (7 days)', color: 'text-leaf' },
      { key: 'medications', icon: 'medication', label: "Medications, doctor's instructions and adherence (30 days)", color: 'text-primary' },
      { key: 'labs', icon: 'biotech', label: 'Latest labs, HOMA-IR, free androgen index and blood pressure', color: 'text-primary' },
      { key: 'hirsutism', icon: 'spa', label: 'Hirsutism score (mFG) trend', color: 'text-primary' },
      { key: 'questions', icon: 'chat', label: 'Your pending questions for the doctor', color: 'text-primary' },
    ],
    includeWellbeing: 'Include my latest mood, anxiety and sleep check-in (PHQ-2 / GAD-2)',
    includeWellbeingSubtext: 'Mental-health screening and medical history start unchecked. Photos and sexual-activity fields are excluded. Review any notes and questions you have written before sharing.',
    generating: 'Generating...',
    downloadPdf: 'Download PDF Report',
    disclaimer: 'This report is generated from your self-reported data and is intended to assist healthcare providers during consultations. It does not constitute medical advice or diagnosis. Always consult a qualified healthcare professional for medical decisions.',
    locale: 'en-US',
    defaultPatient: 'Patient',
  },
};

export default function ExportReport() {
  const { language } = useLanguage();
  const isEs = language === 'es';
  const tx = TEXT[isEs ? 'es' : 'en'];
  const { cycleInfo, loading: cycleLoading } = useCycleInfo();
  const { data: overview, loading: overviewLoading } = usePMOSOverview();
  const showPmos = usePmosToolsVisible();
  const [sections, setSections] = useState<ReportSections>({ ...DEFAULT_REPORT_SECTIONS });
  const selected = effectiveReportSections(sections, showPmos);
  const hasSelection = Object.values(selected).some(Boolean);
  const [generationError, setGenerationError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [stats, setStats] = useState({
    dailyLogCount: 0,
    pmosEntryCount: 0,
    habitCount: 0,
  });

  const [reportData, setReportData] = useState<{
    userName: string;
    cycleLength: number;
    lastPeriodStart: string | null;
    dailyLogs: DailyLog[];
    pmosEntries: PMOSSymptomEntry[];
    habits: Habit[];
    habitLogs: HabitLog[];
  } | null>(null);

  useEffect(() => {
    async function loadData() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setLoading(false); return; }

      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      const dateStr = toISODate(thirtyDaysAgo);

      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      const weekStr = toISODate(sevenDaysAgo);

      const [configRes, logsRes, pmosRes, habitsRes, habitLogsRes] = await Promise.all([
        supabase.from('cycle_config').select('*').eq('user_id', user.id).single(),
        supabase.from('daily_logs').select('*').eq('user_id', user.id).gte('date', dateStr).order('date'),
        supabase.from('pcos_symptoms').select('*').eq('user_id', user.id).gte('date', dateStr).order('date'),
        supabase.from('habits').select('*').eq('user_id', user.id).eq('active', true),
        supabase.from('habit_logs').select('*').eq('user_id', user.id).gte('date', weekStr),
      ]);

      const dailyLogs = (logsRes.data as DailyLog[]) ?? [];
      const pmosEntries = (pmosRes.data as PMOSSymptomEntry[]) ?? [];
      const habits = (habitsRes.data as Habit[]) ?? [];
      const habitLogs = (habitLogsRes.data as HabitLog[]) ?? [];

      setStats({
        dailyLogCount: dailyLogs.length,
        pmosEntryCount: pmosEntries.length,
        habitCount: habits.length,
      });

      setReportData({
        userName: user.user_metadata?.full_name || user.email || tx.defaultPatient,
        cycleLength: configRes.data?.cycle_length ?? 28,
        lastPeriodStart: configRes.data?.last_period_start ?? null,
        dailyLogs,
        pmosEntries,
        habits,
        habitLogs,
      });

      setLoading(false);
    }
    loadData();
  }, [tx.defaultPatient]);

  const handleGenerate = async () => {
    if (!reportData || !hasSelection) return;
    setGenerationError(false);
    setGenerating(true);
    try {
      const [{ generateMedicalReport }, { default: jsPDF }] = await Promise.all([
        import('@/services/medicalReportService'),
        import('jspdf'),
      ]);
      const pmos = overview ? await buildPMOSReport(overview, selected.wellbeing, isEs ? 'es' : 'en') : undefined;
      generateMedicalReport(
        {
          ...reportData,
          sections: selected,
          lang: isEs ? 'es' : 'en',
          pmos,
          cycleInfo: cycleInfo ?? null,
          generatedAt: new Date().toLocaleDateString(tx.locale, {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
          }),
        },
        jsPDF,
      );
    } catch {
      setGenerationError(true);
    } finally {
      setGenerating(false);
    }
  };

  const isLoading = loading || cycleLoading || overviewLoading;

  return (
    <div className="flex-1 overflow-y-auto h-full relative scrollbar-hide">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-10 flex flex-col gap-10 pb-32">
        {/* Header */}
        <section className="relative overflow-hidden rounded-3xl garden-wash border border-border/80 shadow-sm p-6 sm:p-8">
          <GardenCorner variant="blossom" className="size-32 sm:size-44 opacity-80" />
          <PetalDrift className="absolute top-4 right-[38%] w-24 opacity-60 hidden sm:block" />
          <div className="relative flex flex-col gap-2 pr-24 sm:pr-44">
            <h1 className="text-foreground text-3xl md:text-4xl font-semibold leading-tight tracking-tight">
              <TitleSprig />{tx.title}
            </h1>
            <p className="text-muted-foreground text-base">
              {tx.subtitle}
            </p>
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Contents */}
          <div className="lg:col-span-8 bg-card rounded-2xl border border-border shadow-sm divide-y divide-border">
            <section className="p-6 sm:p-8 flex flex-col gap-5">
              <h2 className="text-foreground font-semibold text-base">{tx.reportContents}</h2>
              <dl className="grid grid-cols-1 sm:grid-cols-3 gap-5 sm:gap-6">
                {[
                  { icon: 'calendar_today', color: 'text-moss', value: stats.dailyLogCount, label: tx.dailyLogs },
                  { icon: 'medical_services', color: 'text-blossom', value: stats.pmosEntryCount, label: tx.pmosEntries },
                  { icon: 'check_circle', color: 'text-leaf', value: stats.habitCount, label: tx.activeHabits },
                ].map((s) => (
                  <div key={s.label} className="flex items-start gap-3 min-w-0">
                    <span className="size-10 shrink-0 rounded-full bg-muted flex items-center justify-center" aria-hidden>
                      <span className={`material-symbols-outlined text-[22px] ${s.color}`}>{s.icon}</span>
                    </span>
                    <div className="flex flex-col min-w-0">
                      <dd className="text-foreground font-semibold text-2xl tabular-nums leading-tight order-first">{isLoading ? '...' : s.value}</dd>
                      <dt className="text-muted-foreground text-sm leading-snug">{s.label}</dt>
                    </div>
                  </div>
                ))}
              </dl>
            </section>

            <section className="p-6 sm:p-8">
              <fieldset className="flex flex-col gap-4" disabled={generating} aria-describedby="report-section-help">
                <legend className="text-foreground font-semibold text-base mb-3">{tx.chooseSections}</legend>
                <p id="report-section-help" className="text-muted-foreground text-sm leading-relaxed">{tx.sectionHelp}</p>
                {[
                  ...tx.sections.filter((item) => showPmos || item.key !== 'hirsutism'),
                  { key: 'history', icon: 'history', label: tx.history, color: 'text-primary' },
                  { key: 'wellbeing', icon: 'psychology', label: tx.includeWellbeing, color: 'text-primary' },
                ].map((item) => {
                  const key = item.key as ReportSection;
                  return (
                    <label key={key} className="flex items-start gap-3 min-h-12 py-2 cursor-pointer text-foreground">
                      <input type="checkbox" name={`report-${key}`} checked={selected[key]}
                        onChange={(e) => setSections((previous) => ({ ...previous, [key]: e.target.checked }))}
                        className="size-5 mt-0.5 shrink-0 accent-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" />
                      <span className={`material-symbols-outlined text-[20px] shrink-0 ${item.color}`} aria-hidden>{item.icon}</span>
                      <span className="text-sm leading-snug">{item.label}</span>
                    </label>
                  );
                })}
                <p className="text-sm text-muted-foreground">{tx.includeWellbeingSubtext}</p>
              </fieldset>
            </section>
          </div>

          {/* Action panel */}
          <aside className="lg:col-span-4 lg:sticky lg:top-6 bg-card rounded-2xl border border-border shadow-sm divide-y divide-border">
            <div className="p-6 sm:p-8 flex flex-col gap-5">
              <div>
                <h2 className="text-foreground font-semibold text-base">{tx.cardTitle}</h2>
                <p className="text-muted-foreground text-sm">{tx.cardSubtitle}</p>
              </div>
              {!hasSelection && <p role="status" className="text-sm text-muted-foreground">{tx.selectOne}</p>}
              {generationError && <p role="alert" className="text-sm text-destructive">{tx.generationError}</p>}
              <button
                onClick={handleGenerate}
                disabled={isLoading || generating || !reportData || !hasSelection}
                className="w-full min-h-12 flex items-center justify-center gap-2 bg-primary text-primary-foreground rounded-full px-4 font-semibold text-base hover:bg-primary-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {generating ? (
                  <>
                    <span className="material-symbols-outlined animate-spin" aria-hidden>progress_activity</span>
                    {tx.generating}
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined" aria-hidden>download</span>
                    {tx.downloadPdf}
                  </>
                )}
              </button>
            </div>
            <p className="p-6 sm:p-8 text-muted-foreground text-sm leading-relaxed flex items-start gap-3">
              <span className="material-symbols-outlined text-[20px] shrink-0" aria-hidden>info</span>
              <span>{tx.disclaimer}</span>
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}
