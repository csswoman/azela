'use client';
import React, { useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { useCycleInfo } from '@/hooks/useCycleInfo';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import type { PMOSOverviewData } from '@/hooks/usePMOSOverview';
import { useMedicalReport } from '@/features/export/useMedicalReport';
import { DEFAULT_REPORT_SECTIONS, effectiveReportSections, NUMERIC_REPORT_SECTIONS, REPORT_RANGES, type ReportRange, type ReportSection, type ReportSections } from '@/lib/reports/sections';
import { daysSinceLastVisit } from '@/lib/pmos/visitContinuity';
import { parseLocalDate, toLocalISO } from '@/lib/medications/schedule';
import { Panel, Switch, primaryBtn, type Lang } from './ui';

/** Each switch turns on one or more report sections. */
const GROUPS: { id: string; es: string; en: string; keys: ReportSection[] }[] = [
  { id: 'cycle', es: 'Ciclos y estimaciones', en: 'Cycles and estimates', keys: ['cycle', 'pattern'] },
  { id: 'symptoms', es: 'Síntomas del último mes', en: "Last month's symptoms", keys: ['symptoms', 'daily', 'hirsutism'] },
  { id: 'labs', es: 'Análisis y medidas', en: 'Labs and measurements', keys: ['labs'] },
  { id: 'meds', es: 'Medicación y adherencia', en: 'Medication and adherence', keys: ['medications'] },
  { id: 'questions', es: 'Preguntas y observaciones seleccionadas', en: 'Questions and selected observations', keys: ['questions'] },
  { id: 'history', es: 'Historial médico', en: 'Medical history', keys: ['history'] },
  { id: 'wellbeing', es: 'Bienestar (ánimo, ansiedad y sueño)', en: 'Wellbeing (mood, anxiety and sleep)', keys: ['wellbeing'] },
];

/** PDF for the doctor, generated on the device with the sections the user switches on. */
export const DoctorReportCard: React.FC<{
  lang: Lang;
  data: PMOSOverviewData | null;
  showPmos?: boolean;
  pendingObservation?: boolean;
  lastVisitDate?: string | null;
}> = ({ lang, data, showPmos = true, pendingObservation = false, lastVisitDate = null }) => {
  const es = lang === 'es';
  const { cycleInfo } = useCycleInfo();
  const { hideNumbers } = useDisplayPrefs();
  const [sections, setSections] = useState<ReportSections>({ ...DEFAULT_REPORT_SECTIONS, habits: false });
  const [range, setRange] = useState<ReportRange>(30);
  const [useLastVisit, setUseLastVisit] = useState(Boolean(lastVisitDate));
  const todayIso = data?.today ?? toLocalISO(new Date());
  const effectiveSince = useLastVisit && lastVisitDate ? lastVisitDate : null;
  const effectiveRangeDays = effectiveSince ? daysSinceLastVisit(effectiveSince, todayIso) : range;
  const { loading, generating, error, generate } = useMedicalReport({ lang, defaultPatient: es ? 'Paciente' : 'Patient', overview: data, cycleInfo, focus: showPmos ? (es ? 'SOMP' : 'PMOS') : null, hideNumbers });
  const effective = effectiveReportSections(sections, showPmos, hideNumbers);
  const isGroupLocked = (keys: ReportSection[]) => hideNumbers && keys.every((k) => NUMERIC_REPORT_SECTIONS.includes(k));
  const on = (keys: ReportSection[]) => !isGroupLocked(keys) && keys.every((k) => effective[k] || (hideNumbers && NUMERIC_REPORT_SECTIONS.includes(k)));
  const toggle = (keys: ReportSection[], v: boolean) => setSections((prev) => ({ ...prev, ...Object.fromEntries(keys.map((k) => [k, v])) }));
  const any = Object.values(effective).some(Boolean);
  const fmtLast = lastVisitDate
    ? parseLocalDate(lastVisitDate.slice(0, 10)).toLocaleDateString(es ? 'es-MX' : 'en-US', { day: 'numeric', month: 'short' }).replace('.', '')
    : null;

  return (
    <Panel icon="description" title={es ? 'Informe para tu médica' : 'Report for your doctor'}
      subtitle={es ? 'Elige qué incluir. Tu nombre y la fecha siempre van.' : 'Choose what to include. Your name and the date are always there.'}>
      <div role="radiogroup" aria-label={es ? 'Período del informe' : 'Report period'} className="flex flex-wrap gap-1.5 rounded-2xl bg-secondary p-1.5">
        {lastVisitDate && (
          <button type="button" role="radio" aria-checked={useLastVisit} disabled={generating} onClick={() => setUseLastVisit(true)}
            className={`min-h-10 rounded-full px-3.5 text-sm transition-colors ${useLastVisit ? 'bg-foreground text-background font-semibold' : 'text-muted-foreground hover:text-foreground'}`}>
            {es ? `Desde mi última consulta${fmtLast ? ` (${fmtLast})` : ''}` : `Since last visit${fmtLast ? ` (${fmtLast})` : ''}`}
          </button>
        )}
        {REPORT_RANGES.map((r) => (
          <button key={r} type="button" role="radio" aria-checked={!useLastVisit && range === r} disabled={generating} onClick={() => { setUseLastVisit(false); setRange(r); }}
            className={`min-h-10 rounded-full px-3.5 text-sm transition-colors ${!useLastVisit && range === r ? 'bg-foreground text-background font-semibold' : 'text-muted-foreground hover:text-foreground'}`}>
            {es ? (r === 30 ? '30 días' : r === 90 ? '3 meses' : '6 meses') : (r === 30 ? '30 days' : r === 90 ? '3 months' : '6 months')}
          </button>
        ))}
      </div>
      {hideNumbers && (
        <p role="note" className="rounded-2xl bg-secondary px-4 py-3 text-sm text-muted-foreground">
          {es
            ? 'Modo sin números activo: las secciones con valores numéricos se excluyen del PDF.'
            : 'No-numbers mode is on: sections with numeric values are excluded from the PDF.'}
        </p>
      )}
      <ul className="rounded-2xl bg-secondary px-4 divide-y divide-border">
        {GROUPS.map((g) => {
          const locked = isGroupLocked(g.keys);
          return (
            <li key={g.id} className="flex items-center justify-between gap-3 min-h-14 py-2">
              <span id={`report-${g.id}`} className={`text-base ${locked ? 'text-muted-foreground' : 'text-foreground'}`}>{g[lang]}</span>
              <Switch checked={on(g.keys)} onChange={(v) => toggle(g.keys, v)} label={g[lang]} disabled={generating || locked} />
            </li>
          );
        })}
      </ul>
      {!any && <p role="status" className="text-sm text-muted-foreground">{es ? 'Activa al menos una sección.' : 'Turn on at least one section.'}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{es ? 'No pudimos generar el PDF. Vuelve a intentarlo.' : 'We could not generate the PDF. Please try again.'}</p>}
      <button type="button" onClick={() => generate(effective, effectiveRangeDays, effectiveSince)} disabled={loading || generating || pendingObservation || !any} className={`${primaryBtn} w-full min-h-14 text-base`}>
        <Icon name={generating ? 'progress_activity' : 'download'} size={20} className={generating ? 'animate-spin' : ''} />
        {generating ? (es ? 'Generando…' : 'Generating…') : (es ? 'Generar PDF' : 'Generate PDF')}
      </button>
      <p className="text-sm text-muted-foreground text-pretty">
        {es ? 'El PDF se descarga en tu dispositivo. Nunca se envía automáticamente; tú decides con quién compartirlo. ' : 'The PDF downloads to your device. It is never sent automatically; you decide who to share it with. '}
        {!pendingObservation && <Link href="/export" className="font-semibold text-vino hover:underline">{es ? 'Más opciones' : 'More options'}</Link>}
      </p>
    </Panel>
  );
};

export default DoctorReportCard;
