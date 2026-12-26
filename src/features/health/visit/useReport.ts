'use client';

import { useEffect, useState } from 'react';
import { useCycleInfo } from '@/hooks/useCycleInfo';
import { useMedicalReport } from '@/features/export/useMedicalReport';
import { DEFAULT_REPORT_SECTIONS, effectiveReportSections, NUMERIC_REPORT_SECTIONS, type ReportRange, type ReportSection, type ReportSections } from '@/lib/reports/sections';
import { canShareReport, reportFingerprint, shareReport } from '@/lib/reports/shareReport';
import { formatObservationForReport } from '@/lib/pmos/visitObservations';
import { daysSinceLastVisit } from '@/lib/pmos/visitContinuity';
import type { Tone } from '@/features/skincare/ui';
import type { Visit } from './useVisit';
import { observationLines } from './ui';

/** Each part of the sheet turns on one or more sections of the PDF. */
export const REPORT_PARTS: { id: string; icon: string; tone: Tone; es: string; en: string; hintEs: string; hintEn: string; keys: ReportSection[] }[] = [
  { id: 'cycle', icon: 'sync', tone: 'rosa', es: 'Ciclos y estimaciones', en: 'Cycles and estimates', hintEs: 'Duración, regla y próxima fecha', hintEn: 'Length, period and next date', keys: ['cycle', 'pattern'] },
  { id: 'symptoms', icon: 'mood', tone: 'durazno', es: 'Síntomas', en: 'Symptoms', hintEs: 'Los que anotaste en ese periodo', hintEn: 'What you logged in that period', keys: ['symptoms', 'daily', 'hirsutism'] },
  { id: 'labs', icon: 'science', tone: 'agua', es: 'Análisis y medidas', en: 'Labs and measurements', hintEs: 'Resultados con su rango', hintEn: 'Results with their range', keys: ['labs'] },
  { id: 'meds', icon: 'medication', tone: 'lila', es: 'Medicación y adherencia', en: 'Medication and adherence', hintEs: 'Qué tomas y con qué constancia', hintEn: 'What you take and how regularly', keys: ['medications'] },
  { id: 'questions', icon: 'chat', tone: 'rosa', es: 'Preguntas y observaciones', en: 'Questions and observations', hintEs: '', hintEn: '', keys: ['questions'] },
  { id: 'history', icon: 'description', tone: 'verde', es: 'Historial médico', en: 'Medical history', hintEs: 'Antecedentes y diagnósticos', hintEn: 'Background and diagnoses', keys: ['history'] },
  { id: 'wellbeing', icon: 'bedtime', tone: 'lila', es: 'Bienestar', en: 'Wellbeing', hintEs: 'Ánimo, ansiedad y sueño', hintEn: 'Mood, anxiety and sleep', keys: ['wellbeing'] },
];

/** What goes in the PDF and the button that makes it. Kept above the tabs so every copy of the sheet agrees. */
export function useReport(visit: Visit) {
  const { lang, data, showPmos, hideNumbers, today, lastVisit } = visit;
  const es = lang === 'es';
  const { cycleInfo } = useCycleInfo();
  const [sections, setSections] = useState<ReportSections>({ ...DEFAULT_REPORT_SECTIONS, habits: false });
  const [chosen, setRange] = useState<ReportRange | 'last' | null>(null);
  const range = chosen === 'last' && !lastVisit ? 30 : chosen ?? (lastVisit ? 'last' : 30);
  const since = range === 'last' ? lastVisit!.date.slice(0, 10) : null;
  const report = useMedicalReport({ lang, defaultPatient: es ? 'Paciente' : 'Patient', overview: data, cycleInfo, focus: showPmos ? (es ? 'SOMP' : 'PMOS') : null, hideNumbers });

  const effective = effectiveReportSections(sections, showPmos, hideNumbers);
  const numeric = (k: ReportSection) => hideNumbers && NUMERIC_REPORT_SECTIONS.includes(k);
  const parts = REPORT_PARTS.map((part) => {
    const locked = part.keys.every(numeric);
    return { ...part, locked, on: !locked && part.keys.some((k) => effective[k]) };
  });
  const toggle = (id: string) => {
    const part = parts.find((p) => p.id === id);
    if (!part || part.locked) return;
    setSections((prev) => ({ ...prev, ...Object.fromEntries(part.keys.map((k) => [k, !part.on])) }));
  };
  const span = since ? daysSinceLastVisit(since, today) : (range as ReportRange);
  /** Her questions and the observations she included, as they go in the report. */
  const lines = [...visit.pending.map((q) => q.question), ...visit.observations.items.filter((o) => o.include_in_report).map((o) => observationLines(o, lang, hideNumbers).main)];

  // Sharing takes two taps: the PDF is made first, and she sees what is in it before it goes anywhere.
  const [canShare, setCanShare] = useState(false);
  useEffect(() => { setCanShare(canShareReport()); }, []);
  const [made, setMade] = useState<{ file: File; of: string } | null>(null);
  const [shareError, setShareError] = useState(false);
  const fingerprint = reportFingerprint({ parts: parts.filter((p) => p.on).map((p) => p.id), range: `${range}:${since ?? ''}`, hideNumbers, today, lang,
    lines: [...visit.pending.map((q) => q.question), ...visit.observations.items.filter((o) => o.include_in_report).map((o) => formatObservationForReport(o, lang))] });
  // Made before her last change: it no longer matches what she chose.
  const prepared = made?.of === fingerprint ? made.file : null;
  const prepare = async () => {
    setShareError(false);
    const file = await report.prepare(effective, span, since);
    setMade(file && { file, of: fingerprint });
  };
  const share = async () => {
    if (!prepared) return;
    setShareError(false);
    const result = await shareReport(prepared);
    if (result === 'shared') setMade(null);
    if (result === 'error') setShareError(true);
  };

  return {
    /** Name printed in the header; her email when the account has no name. */
    patient: report.data?.userName ?? null,
    lines, canShare, prepared, prepare, share, shareError, discard: () => { setMade(null); setShareError(false); },
    parts, toggle, range, setRange, since,
    count: parts.filter((p) => p.on).length,
    generating: report.generating, error: report.error,
    ready: !report.loading && !visit.observations.writing,
    generate: () => report.generate(effective, span, since),
  };
}
export type Report = ReturnType<typeof useReport>;
