'use client';
import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { AccountScope } from '@/components/AccountScope';
import { Icon } from '@/components/ui/Icon';
import { TreatmentComparisonPanel } from '@/features/health/pmos/TreatmentComparison';
import { useTreatmentAnchors } from '@/hooks/useTreatmentAnchors';
import { useTreatmentHistory } from '@/hooks/useTreatmentHistory';
import type { Medication } from '@/hooks/useMedications';
import { daysOfStockLeft, medicationStart, parseLocalDate, toLocalISO } from '@/lib/medications/schedule';
import {
  activePauseDate,
  buildTreatmentTimeline,
  FEELING_OPTIONS,
  treatmentDuration,
  type FeelingKey,
  type TimelineItemKind,
} from '@/lib/medications/treatment';
import { effectLabel, effectOptions, SEVERITY_LABELS } from '@/lib/pmos/sideEffects';
import { LAB_MARKERS } from '@/lib/pmos/metrics';

type Lang = 'es' | 'en';
type ActionForm = 'feeling' | 'dose' | 'pause' | 'effect' | null;
type TimelineFilter = 'all' | 'dose_change' | 'feeling' | 'pause' | 'side_effect' | 'lab';

const T = {
  es: {
    back: 'Volver a medicación',
    title: 'Mi tratamiento',
    edit: 'Editar datos',
    statusActive: 'Activo',
    statusPaused: (d: string) => `En pausa desde ${d}`,
    summaryStart: 'Fecha de inicio',
    summaryDuration: 'Tiempo registrado',
    summaryReason: 'Motivo',
    summaryChanges: 'Cambios de dosis',
    summaryEffects: 'Efectos secundarios',
    summaryReview: 'Próxima revisión',
    summaryStock: 'Unidades restantes',
    notSet: 'Sin registrar',
    changesCount: (n: number) => `${n} ${n === 1 ? 'registrado' : 'registrados'}`,
    effectsCount: (n: number) => `${n} ${n === 1 ? 'registrado' : 'registrados'}`,
    stockValue: (u: number, d: number | null) =>
      `${u}${d != null ? ` · para ${d} ${d === 1 ? 'día' : 'días'}` : ''}`,
    refillLow: 'Reposición próxima',
    refillBtn: 'Ya compré',
    refillPh: 'Unidades nuevas',
    refillSave: 'Sumar',
    actFeeling: 'Cómo me siento',
    actDose: 'Cambio de dosis',
    actPause: 'Pausar',
    actResume: 'Reanudar',
    actEffect: 'Registrar molestia',
    feelingTitle: '¿Cómo te sientes con este tratamiento?',
    feelingNotePh: 'Ej.: energía estable, menos hinchazón, molestias leves…',
    doseTitle: 'Registrar cambio de dosis',
    newDose: 'Nueva dosis',
    dosePh: 'Ej.: 850 mg',
    dateLabel: 'Fecha',
    watchWeeks: 'Semanas a observar',
    pauseTitle: 'Pausar tratamiento',
    resumeTitle: 'Reanudar tratamiento',
    pauseNotePh: 'Motivo o nota (opcional, ej.: viaje, indicación médica)',
    resumeNotePh: 'Nota al reanudar (opcional)',
    effectTitle: 'Registrar efecto secundario o molestia',
    severity: 'Intensidad',
    save: 'Guardar',
    cancel: 'Cancelar',
    saveError: 'No se pudo guardar. Revisa tu conexión o los datos ingresados.',
    migrationWarn: 'Algunas funciones requieren aplicar la última migración de base de datos.',
    timelineTitle: 'Línea temporal',
    timelineEmpty: 'Aún no hay eventos registrados para este tratamiento.',
    filters: {
      all: 'Todo',
      dose_change: 'Dosis',
      feeling: 'Bienestar',
      pause: 'Pausas',
      side_effect: 'Efectos',
      lab: 'Laboratorios',
    } as Record<TimelineFilter, string>,
    del: 'Eliminar',
    labsTitle: 'Resultados de laboratorio vinculados',
    labsSub: 'Asocia análisis que quieras revisar junto con este tratamiento en consulta.',
    labsEmpty: 'Aún no vinculas resultados de laboratorio.',
    labsPick: 'Elegir resultado',
    labsNotePh: 'Nota opcional (ej.: control de 3 meses)',
    labsLink: 'Vincular',
    labsAddNew: 'Cargar nuevo resultado en Laboratorios',
    labsNoneAvailable: 'No hay otros resultados de laboratorio disponibles para vincular.',
    unlink: 'Desvincular',
    questionsTitle: 'Preguntas para el profesional',
    questionsSub: 'Aparecen también en «Prepara tu consulta» y en tu informe PDF.',
    questionPh: 'Escribe una pregunta sobre este tratamiento…',
    questionAdd: 'Añadir',
    questionsEmpty: 'Aún no tienes preguntas específicas para este tratamiento.',
    markDone: 'Marcar como respondida',
    reopen: 'Reabrir',
    compareTitle: 'Comparar síntomas por periodo',
    disclaimer:
      'La aplicación muestra la evolución que registraste sin atribuir automáticamente los cambios al tratamiento ni recomendar modificaciones de dosis.',
    loading: 'Cargando historial…',
  },
  en: {
    back: 'Back to medication',
    title: 'My treatment',
    edit: 'Edit details',
    statusActive: 'Active',
    statusPaused: (d: string) => `Paused since ${d}`,
    summaryStart: 'Start date',
    summaryDuration: 'Time logged',
    summaryReason: 'Reason',
    summaryChanges: 'Dose changes',
    summaryEffects: 'Side effects',
    summaryReview: 'Next review',
    summaryStock: 'Units left',
    notSet: 'Not set',
    changesCount: (n: number) => `${n} recorded`,
    effectsCount: (n: number) => `${n} recorded`,
    stockValue: (u: number, d: number | null) =>
      `${u}${d != null ? ` · ${d} ${d === 1 ? 'day' : 'days'}` : ''}`,
    refillLow: 'Refill soon',
    refillBtn: 'I refilled',
    refillPh: 'New units',
    refillSave: 'Add',
    actFeeling: 'How I feel',
    actDose: 'Dose change',
    actPause: 'Pause',
    actResume: 'Resume',
    actEffect: 'Log side effect',
    feelingTitle: 'How do you feel on this treatment?',
    feelingNotePh: 'e.g. steady energy, less bloating, mild upset…',
    doseTitle: 'Log a dose change',
    newDose: 'New dose',
    dosePh: 'e.g. 850 mg',
    dateLabel: 'Date',
    watchWeeks: 'Weeks to watch',
    pauseTitle: 'Pause treatment',
    resumeTitle: 'Resume treatment',
    pauseNotePh: 'Reason or note (optional, e.g. travel, doctor advised)',
    resumeNotePh: 'Note on resuming (optional)',
    effectTitle: 'Log a side effect or discomfort',
    severity: 'Severity',
    save: 'Save',
    cancel: 'Cancel',
    saveError: 'Could not save. Check your connection or input.',
    migrationWarn: 'Some features require applying the latest database migration.',
    timelineTitle: 'Timeline',
    timelineEmpty: 'No events logged for this treatment yet.',
    filters: {
      all: 'All',
      dose_change: 'Dose',
      feeling: 'Wellbeing',
      pause: 'Pauses',
      side_effect: 'Effects',
      lab: 'Labs',
    } as Record<TimelineFilter, string>,
    del: 'Delete',
    labsTitle: 'Linked lab results',
    labsSub: 'Link lab results you want to review alongside this treatment at your appointment.',
    labsEmpty: 'No lab results linked yet.',
    labsPick: 'Pick a result',
    labsNotePh: 'Optional note (e.g. 3-month check)',
    labsLink: 'Link',
    labsAddNew: 'Add a new result in Labs',
    labsNoneAvailable: 'No other lab results available to link.',
    unlink: 'Unlink',
    questionsTitle: 'Questions for your clinician',
    questionsSub: 'Also shown in “Prepare your visit” and your PDF report.',
    questionPh: 'Write a question about this treatment…',
    questionAdd: 'Add',
    questionsEmpty: 'No specific questions for this treatment yet.',
    markDone: 'Mark as answered',
    reopen: 'Reopen',
    compareTitle: 'Compare symptoms across periods',
    disclaimer:
      'The app shows the evolution you logged without automatically attributing changes to the treatment or recommending dose adjustments.',
    loading: 'Loading history…',
  },
};

const KIND_STYLE: Record<TimelineItemKind, { icon: string; tone: string }> = {
  start: { icon: 'flag', tone: 'bg-rosa-soft text-vino' },
  dose_change: { icon: 'tune', tone: 'bg-lila-soft text-lila-ink' },
  pause: { icon: 'pause_circle', tone: 'bg-durazno-soft text-durazno-ink' },
  resume: { icon: 'play_circle', tone: 'bg-verde-soft text-verde-ink' },
  feeling: { icon: 'mood', tone: 'bg-agua-soft text-agua-ink' },
  side_effect: { icon: 'healing', tone: 'bg-durazno-soft text-durazno-ink' },
  lab: { icon: 'biotech', tone: 'bg-verde-soft text-verde-ink' },
};

const inputCls =
  'w-full bg-secondary text-foreground rounded-xl px-3.5 py-2.5 text-sm border border-border min-h-10 focus:outline-none focus:ring-2 focus:ring-primary/40';

interface Props {
  lang: Lang;
  med: Medication;
  today: string;
  takenTodayCount: number;
  onBack: () => void;
  onEdit: () => void;
  onRefill: (id: string, units: number) => Promise<void>;
}

const ScopedComparison: React.FC<{ userId: string; medId: string; lang: Lang }> = ({ userId, medId, lang }) => {
  const data = useTreatmentAnchors(userId);
  const scoped = useMemo(() => ({
    ...data,
    anchors: data.anchors.filter((a) => a.sourceId === `med:${medId}`),
  }), [data, medId]);
  const [selected, setSelected] = useState<string>('');
  if (!scoped.loading && scoped.anchors.length === 0) return null;
  const activeId = scoped.anchors.some((a) => a.id === selected) ? selected : scoped.anchors[0]?.id;
  const fmt = (iso: string) => parseLocalDate(iso.slice(0, 10)).toLocaleDateString(lang === 'es' ? 'es-MX' : 'en-US', { day: 'numeric', month: 'short' }).replace('.', '');
  return (
    <section className="bg-card rounded-[28px] border border-border p-5 sm:p-7 flex flex-col gap-4">
      {scoped.anchors.length > 1 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label={lang === 'es' ? 'Periodo a comparar' : 'Period to compare'}>
          {scoped.anchors.map((a) => (
            <button
              key={a.id}
              type="button"
              aria-pressed={a.id === activeId}
              onClick={() => setSelected(a.id)}
              className={`min-h-10 px-3.5 rounded-full text-xs sm:text-sm font-semibold border transition-colors ${
                a.id === activeId ? 'bg-rosa-soft border-[1.5px] border-rosa text-vino' : 'bg-secondary border-transparent text-foreground hover:border-primary/40'
              }`}
            >
              {a.label} · {fmt(a.date)}
            </button>
          ))}
        </div>
      )}
      <TreatmentComparisonPanel key={activeId} lang={lang} data={scoped} initialAnchor={activeId} />
    </section>
  );
};

export const TreatmentDetail: React.FC<Props> = ({
  lang,
  med,
  today,
  takenTodayCount,
  onBack,
  onEdit,
  onRefill,
}) => {
  const t = T[lang];
  const locale = lang === 'es' ? 'es-MX' : 'en-US';
  const fmtDate = (iso: string) =>
    parseLocalDate(iso.slice(0, 10)).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
  const fmtShort = (iso: string) =>
    parseLocalDate(iso.slice(0, 10)).toLocaleDateString(locale, { day: 'numeric', month: 'short' }).replace('.', '');

  const h = useTreatmentHistory(med.id, lang);

  const [form, setForm] = useState<ActionForm>(null);
  const [filter, setFilter] = useState<TimelineFilter>('all');
  const [formError, setFormError] = useState(false);
  const [saving, setSaving] = useState(false);

  // Feeling form state
  const [feeling, setFeeling] = useState<FeelingKey>('well');
  const [feelingDate, setFeelingDate] = useState(today);
  const [feelingNote, setFeelingNote] = useState('');

  // Dose change form state
  const [newDose, setNewDose] = useState('');
  const [doseDate, setDoseDate] = useState(today);
  const [doseWeeks, setDoseWeeks] = useState('8');

  // Pause / resume form state
  const [pauseDate, setPauseDate] = useState(today);
  const [pauseNote, setPauseNote] = useState('');

  // Side effect form state
  const [effect, setEffect] = useState('');
  const [severity, setSeverity] = useState<1 | 2 | 3>(1);
  const [effectDate, setEffectDate] = useState(today);

  // Refill state
  const [refillOpen, setRefillOpen] = useState(false);
  const [refillUnits, setRefillUnits] = useState('');

  // Lab link state
  const [pickLabId, setPickLabId] = useState('');
  const [labNote, setLabNote] = useState('');

  // Question state
  const [qText, setQText] = useState('');

  const startDate = medicationStart(med);
  const duration = treatmentDuration(startDate, today, lang);
  const pausedSince = h.eventsTableReady ? activePauseDate(h.events) : (med.paused_since ?? null);
  const daysLeft = daysOfStockLeft(med, today, takenTodayCount);
  const isLowStock = daysLeft != null && daysLeft <= (med.refill_alert_days ?? 7);

  const timeline = useMemo(
    () =>
      buildTreatmentTimeline({
        lang,
        startDate,
        initialDose: med.dose,
        doseChanges: h.doseChanges,
        events: h.events,
        sideEffects: h.sideEffects.map((row) => ({
          row,
          label: effectLabel(row.effect, lang),
          severityLabel: SEVERITY_LABELS[row.severity as 1 | 2 | 3]?.[lang] ?? '',
        })),
        labLinks: h.labLinks,
      }),
    [lang, startDate, med.dose, h.doseChanges, h.events, h.sideEffects, h.labLinks],
  );

  const filteredTimeline = useMemo(() => {
    if (filter === 'all') return timeline;
    if (filter === 'pause') return timeline.filter((i) => i.kind === 'pause' || i.kind === 'resume');
    return timeline.filter((i) => i.kind === filter);
  }, [timeline, filter]);

  const linkedLabIds = useMemo(() => new Set(h.labLinks.map((l) => l.lab_result_id)), [h.labLinks]);
  const availableLabs = useMemo(
    () => h.labResults.filter((r) => !linkedLabIds.has(r.id)),
    [h.labResults, linkedLabIds],
  );

  const openForm = (next: ActionForm) => {
    setForm(form === next ? null : next);
    setFormError(false);
  };

  const handleSaveFeeling = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(false);
    const ok = await h.addEvent('feeling', feelingDate, feeling, feelingNote);
    setSaving(false);
    if (!ok) { setFormError(true); return; }
    setFeelingNote('');
    setForm(null);
  };

  const handleSaveDose = async (e: React.FormEvent) => {
    e.preventDefault();
    const weeks = Math.round(Number(doseWeeks));
    if (!newDose.trim() || !doseDate || !(weeks >= 1 && weeks <= 26)) { setFormError(true); return; }
    setSaving(true);
    setFormError(false);
    const ok = await h.addDoseChange(newDose, doseDate, weeks);
    setSaving(false);
    if (!ok) { setFormError(true); return; }
    setNewDose('');
    setDoseDate(today);
    setForm(null);
  };

  const handleSavePauseToggle = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(false);
    const kind = pausedSince ? 'resume' : 'pause';
    const ok = await h.addEvent(kind, pauseDate, null, pauseNote);
    setSaving(false);
    if (!ok) { setFormError(true); return; }
    setPauseNote('');
    setPauseDate(today);
    setForm(null);
  };

  const handleSaveEffect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effect) return;
    setSaving(true);
    setFormError(false);
    const ok = await h.addSideEffect(effect, severity, effectDate);
    setSaving(false);
    if (!ok) { setFormError(true); return; }
    setEffect('');
    setSeverity(1);
    setEffectDate(today);
    setForm(null);
  };

  const handleRemoveTimelineItem = async (item: (typeof timeline)[number]) => {
    if (!item.sourceId) return;
    if (item.kind === 'dose_change') await h.removeDoseChange(item.sourceId);
    else if (item.kind === 'side_effect') await h.removeSideEffect(item.sourceId);
    else if (item.kind === 'pause' || item.kind === 'resume' || item.kind === 'feeling') await h.removeEvent(item.sourceId);
    else if (item.kind === 'lab') await h.unlinkLab(item.sourceId);
  };

  const labOptionLabel = (r: (typeof h.labResults)[number]) => {
    const info = LAB_MARKERS.find((m) => m.key === r.marker);
    const name = info ? (lang === 'es' ? info.labelEs : info.label) : r.marker;
    return `${fmtShort(r.date)} · ${name}: ${r.value}${info?.unit ? ` ${info.unit}` : ''}`;
  };

  const summaryRows: { label: string; value: string }[] = [
    { label: t.summaryStart, value: startDate ? fmtDate(startDate) : t.notSet },
    { label: t.summaryDuration, value: duration ? duration.label : t.notSet },
    { label: t.summaryReason, value: med.reason?.trim() || t.notSet },
    { label: t.summaryChanges, value: t.changesCount(h.doseChanges.length) },
    { label: t.summaryEffects, value: t.effectsCount(h.sideEffects.length) },
    { label: t.summaryReview, value: med.next_review_date ? fmtDate(med.next_review_date) : t.notSet },
  ];

  const showMigrationBanner = !h.loading && (!h.eventsTableReady || !h.labLinksTableReady || !h.questionColReady);

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 min-h-10 px-4 rounded-full text-sm font-semibold bg-card border border-border text-foreground hover:border-primary/40 transition-colors"
        >
          <Icon name="arrow_back" size={18} />
          {t.back}
        </button>
        <button
          type="button"
          onClick={onEdit}
          className="inline-flex items-center gap-1.5 min-h-10 px-4 rounded-full text-sm font-semibold text-primary bg-rosa-soft/60 hover:bg-rosa-soft transition-colors"
        >
          <Icon name="edit_note" size={18} />
          {t.edit}
        </button>
      </div>

      {/* Overview table ("Mi tratamiento") */}
      <section className="bg-card rounded-[28px] border border-border p-5 sm:p-7 flex flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t.title}</p>
            <h2 className="text-2xl sm:text-3xl font-semibold text-foreground tracking-tight">{med.name}</h2>
            {med.dose && <p className="text-sm text-muted-foreground mt-0.5">{med.dose}</p>}
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
              pausedSince ? 'bg-durazno-soft text-durazno-ink' : 'bg-verde-soft text-verde-ink'
            }`}
          >
            <Icon name={pausedSince ? 'pause_circle' : 'check_circle'} size={16} />
            {pausedSince ? t.statusPaused(fmtShort(pausedSince)) : t.statusActive}
          </span>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {summaryRows.map((row) => (
            <div key={row.label} className="rounded-2xl bg-secondary px-4 py-3 flex flex-col gap-0.5">
              <dt className="text-xs font-medium text-muted-foreground">{row.label}</dt>
              <dd className="text-sm sm:text-base font-semibold text-foreground">{row.value}</dd>
            </div>
          ))}
        </dl>

        {/* Stock & refill */}
        {med.stock != null && (
          <div className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${isLowStock ? 'border-durazno/50 bg-durazno-soft' : 'border-border bg-secondary/60'}`}>
            <div className="flex items-center gap-3 min-w-0">
              <Icon name={isLowStock ? 'warning' : 'inventory_2'} size={20} className={isLowStock ? 'text-durazno-ink shrink-0' : 'text-primary shrink-0'} />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-muted-foreground">
                  {t.summaryStock} {isLowStock ? `· ${t.refillLow}` : ''}
                </p>
                <p className="text-sm sm:text-base font-semibold text-foreground tabular-nums">
                  {t.stockValue(Number(med.stock), daysLeft)}
                </p>
              </div>
            </div>
            {refillOpen ? (
              <form
                className="flex flex-wrap items-center gap-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const qty = Number(refillUnits.replace(',', '.'));
                  if (!(qty > 0)) return;
                  await onRefill(med.id, qty);
                  setRefillUnits('');
                  setRefillOpen(false);
                }}
              >
                <input
                  autoFocus
                  inputMode="decimal"
                  value={refillUnits}
                  onChange={(e) => setRefillUnits(e.target.value)}
                  placeholder={t.refillPh}
                  aria-label={t.refillPh}
                  className="w-32 bg-card text-foreground rounded-full px-4 min-h-10 text-sm border border-border"
                />
                <button type="submit" className="min-h-10 px-4 rounded-full text-sm font-semibold bg-primary text-primary-foreground">
                  {t.refillSave}
                </button>
                <button type="button" onClick={() => setRefillOpen(false)} className="min-h-10 px-3 rounded-full text-sm text-muted-foreground hover:text-foreground">
                  {t.cancel}
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setRefillOpen(true)}
                className="min-h-10 px-4 rounded-full text-sm font-semibold bg-card border border-border text-foreground hover:border-primary/40"
              >
                {t.refillBtn}
              </button>
            )}
          </div>
        )}

        {/* Quick actions */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!h.eventsTableReady}
            aria-pressed={form === 'feeling'}
            onClick={() => openForm('feeling')}
            className={`inline-flex items-center gap-1.5 min-h-10 px-4 rounded-full text-sm font-semibold border transition-colors disabled:opacity-45 ${
              form === 'feeling' ? 'bg-rosa-soft border-[1.5px] border-rosa text-vino' : 'bg-secondary border-transparent text-foreground hover:border-primary/40'
            }`}
          >
            <Icon name="mood" size={18} />
            {t.actFeeling}
          </button>
          <button
            type="button"
            aria-pressed={form === 'dose'}
            onClick={() => openForm('dose')}
            className={`inline-flex items-center gap-1.5 min-h-10 px-4 rounded-full text-sm font-semibold border transition-colors ${
              form === 'dose' ? 'bg-rosa-soft border-[1.5px] border-rosa text-vino' : 'bg-secondary border-transparent text-foreground hover:border-primary/40'
            }`}
          >
            <Icon name="tune" size={18} />
            {t.actDose}
          </button>
          <button
            type="button"
            disabled={!h.eventsTableReady}
            aria-pressed={form === 'pause'}
            onClick={() => openForm('pause')}
            className={`inline-flex items-center gap-1.5 min-h-10 px-4 rounded-full text-sm font-semibold border transition-colors disabled:opacity-45 ${
              form === 'pause' ? 'bg-rosa-soft border-[1.5px] border-rosa text-vino' : 'bg-secondary border-transparent text-foreground hover:border-primary/40'
            }`}
          >
            <Icon name={pausedSince ? 'play_circle' : 'pause_circle'} size={18} />
            {pausedSince ? t.actResume : t.actPause}
          </button>
          <button
            type="button"
            aria-pressed={form === 'effect'}
            onClick={() => openForm('effect')}
            className={`inline-flex items-center gap-1.5 min-h-10 px-4 rounded-full text-sm font-semibold border transition-colors ${
              form === 'effect' ? 'bg-rosa-soft border-[1.5px] border-rosa text-vino' : 'bg-secondary border-transparent text-foreground hover:border-primary/40'
            }`}
          >
            <Icon name="healing" size={18} />
            {t.actEffect}
          </button>
        </div>

        {/* Inline action forms */}
        {form === 'feeling' && (
          <form onSubmit={handleSaveFeeling} className="rounded-2xl bg-secondary/70 border border-border p-4 flex flex-col gap-3">
            <h3 className="text-sm font-semibold text-foreground">{t.feelingTitle}</h3>
            <div className="flex flex-wrap gap-2">
              {FEELING_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  aria-pressed={feeling === opt.key}
                  onClick={() => setFeeling(opt.key)}
                  className={`inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-full text-xs font-semibold border transition-colors ${
                    feeling === opt.key ? 'bg-rosa-soft border-[1.5px] border-rosa text-vino' : 'bg-card border-border text-foreground'
                  }`}
                >
                  <Icon name={opt.icon} size={16} />
                  {opt[lang]}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-[11rem_1fr] gap-2">
              <input type="date" value={feelingDate} max={today} onChange={(e) => setFeelingDate(e.target.value)} aria-label={t.dateLabel} className={inputCls} />
              <input value={feelingNote} maxLength={1000} onChange={(e) => setFeelingNote(e.target.value)} placeholder={t.feelingNotePh} className={inputCls} />
            </div>
            {formError && <p role="alert" className="text-xs text-destructive">{t.saveError}</p>}
            <div className="flex gap-2">
              <button type="submit" disabled={saving} className="min-h-10 px-5 rounded-full text-sm font-semibold bg-primary text-primary-foreground disabled:opacity-50">{t.save}</button>
              <button type="button" onClick={() => setForm(null)} className="min-h-10 px-4 rounded-full text-sm font-semibold text-muted-foreground hover:text-foreground">{t.cancel}</button>
            </div>
          </form>
        )}

        {form === 'dose' && (
          <form onSubmit={handleSaveDose} className="rounded-2xl bg-secondary/70 border border-border p-4 flex flex-col gap-3">
            <h3 className="text-sm font-semibold text-foreground">{t.doseTitle}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
                {t.newDose}
                <input required maxLength={100} value={newDose} onChange={(e) => setNewDose(e.target.value)} placeholder={t.dosePh} className={inputCls} />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
                {t.dateLabel}
                <input required type="date" value={doseDate} onChange={(e) => setDoseDate(e.target.value)} className={inputCls} />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
                {t.watchWeeks}
                <input required type="number" min={1} max={26} value={doseWeeks} onChange={(e) => setDoseWeeks(e.target.value)} className={inputCls} />
              </label>
            </div>
            {formError && <p role="alert" className="text-xs text-destructive">{t.saveError}</p>}
            <div className="flex gap-2">
              <button type="submit" disabled={saving} className="min-h-10 px-5 rounded-full text-sm font-semibold bg-primary text-primary-foreground disabled:opacity-50">{t.save}</button>
              <button type="button" onClick={() => setForm(null)} className="min-h-10 px-4 rounded-full text-sm font-semibold text-muted-foreground hover:text-foreground">{t.cancel}</button>
            </div>
          </form>
        )}

        {form === 'pause' && (
          <form onSubmit={handleSavePauseToggle} className="rounded-2xl bg-secondary/70 border border-border p-4 flex flex-col gap-3">
            <h3 className="text-sm font-semibold text-foreground">{pausedSince ? t.resumeTitle : t.pauseTitle}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-[11rem_1fr] gap-2">
              <input required type="date" value={pauseDate} max={today} onChange={(e) => setPauseDate(e.target.value)} aria-label={t.dateLabel} className={inputCls} />
              <input value={pauseNote} maxLength={1000} onChange={(e) => setPauseNote(e.target.value)} placeholder={pausedSince ? t.resumeNotePh : t.pauseNotePh} className={inputCls} />
            </div>
            {formError && <p role="alert" className="text-xs text-destructive">{t.saveError}</p>}
            <div className="flex gap-2">
              <button type="submit" disabled={saving} className="min-h-10 px-5 rounded-full text-sm font-semibold bg-primary text-primary-foreground disabled:opacity-50">{t.save}</button>
              <button type="button" onClick={() => setForm(null)} className="min-h-10 px-4 rounded-full text-sm font-semibold text-muted-foreground hover:text-foreground">{t.cancel}</button>
            </div>
          </form>
        )}

        {form === 'effect' && (
          <form onSubmit={handleSaveEffect} className="rounded-2xl bg-secondary/70 border border-border p-4 flex flex-col gap-3">
            <h3 className="text-sm font-semibold text-foreground">{t.effectTitle}</h3>
            <div className="flex flex-wrap gap-2">
              {effectOptions(med.name).map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={effect === k}
                  onClick={() => setEffect(k)}
                  className={`min-h-10 px-3.5 rounded-full text-xs font-semibold border transition-colors ${
                    effect === k ? 'bg-rosa-soft border-[1.5px] border-rosa text-vino' : 'bg-card border-border text-foreground'
                  }`}
                >
                  {effectLabel(k, lang)}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-muted-foreground">{t.severity}</span>
              {([1, 2, 3] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={severity === s}
                  onClick={() => setSeverity(s)}
                  className={`min-h-10 px-3.5 rounded-full text-xs font-semibold border transition-colors ${
                    severity === s ? 'bg-rosa-soft border-[1.5px] border-rosa text-vino' : 'bg-card border-border text-foreground'
                  }`}
                >
                  {SEVERITY_LABELS[s][lang]}
                </button>
              ))}
              <input type="date" value={effectDate} max={today} onChange={(e) => setEffectDate(e.target.value)} aria-label={t.dateLabel} className="bg-card text-foreground rounded-full px-3.5 min-h-10 text-xs border border-border" />
            </div>
            {formError && <p role="alert" className="text-xs text-destructive">{t.saveError}</p>}
            <div className="flex gap-2">
              <button type="submit" disabled={!effect || saving} className="min-h-10 px-5 rounded-full text-sm font-semibold bg-primary text-primary-foreground disabled:opacity-50">{t.save}</button>
              <button type="button" onClick={() => setForm(null)} className="min-h-10 px-4 rounded-full text-sm font-semibold text-muted-foreground hover:text-foreground">{t.cancel}</button>
            </div>
          </form>
        )}

        {showMigrationBanner && (
          <p className="text-xs text-muted-foreground flex items-center gap-1.5">
            <Icon name="info" size={14} className="shrink-0" />
            {t.migrationWarn}
          </p>
        )}
      </section>

      {/* Unified timeline */}
      <section className="bg-card rounded-[28px] border border-border p-5 sm:p-7 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg sm:text-xl font-semibold text-foreground">{t.timelineTitle}</h3>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t.timelineTitle}>
            {(['all', 'dose_change', 'feeling', 'pause', 'side_effect', 'lab'] as TimelineFilter[]).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
                className={`min-h-9 px-3 rounded-full text-xs font-semibold transition-colors ${
                  filter === key ? 'bg-foreground text-background' : 'bg-secondary text-muted-foreground hover:text-foreground'
                }`}
              >
                {t.filters[key]}
              </button>
            ))}
          </div>
        </div>

        {h.loading ? (
          <p className="text-sm text-muted-foreground">{t.loading}</p>
        ) : filteredTimeline.length === 0 ? (
          <p className="text-sm text-muted-foreground rounded-2xl bg-secondary p-4">{t.timelineEmpty}</p>
        ) : (
          <ol className="flex flex-col gap-2.5">
            {filteredTimeline.map((item) => {
              const style = KIND_STYLE[item.kind];
              return (
                <li key={item.id} className="flex items-start gap-3 rounded-2xl bg-secondary/60 px-4 py-3">
                  <span className={`size-9 shrink-0 rounded-full flex items-center justify-center mt-0.5 ${style.tone}`}>
                    <Icon name={style.icon} size={18} />
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                      <p className="text-sm font-semibold text-foreground">{item.title}</p>
                      <span className="text-xs text-muted-foreground tabular-nums">{fmtShort(item.date)}</span>
                    </div>
                    {item.detail && <p className="text-xs sm:text-sm text-muted-foreground mt-0.5 break-words">{item.detail}</p>}
                  </div>
                  {item.removable && (
                    <button
                      type="button"
                      onClick={() => handleRemoveTimelineItem(item)}
                      aria-label={`${t.del}: ${item.title}`}
                      className="size-9 shrink-0 -mr-1 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-destructive hover:bg-card"
                    >
                      <Icon name="close" size={16} />
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {/* Labs & Questions grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Linked lab results */}
        <section className="bg-card rounded-[28px] border border-border p-5 sm:p-6 flex flex-col gap-4">
          <div>
            <h3 className="text-lg font-semibold text-foreground flex items-center gap-2">
              <Icon name="biotech" size={20} className="text-primary" />
              {t.labsTitle}
            </h3>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">{t.labsSub}</p>
          </div>

          {h.labLinks.length === 0 ? (
            <p className="text-sm text-muted-foreground rounded-2xl bg-secondary p-4">{t.labsEmpty}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {h.labLinks.map((l) => (
                <li key={l.id} className="flex items-start justify-between gap-2 rounded-2xl bg-secondary/70 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">
                      {l.markerLabel}: <span className="tabular-nums">{l.value}{l.unit ? ` ${l.unit}` : ''}</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {fmtShort(l.date)}{l.note ? ` · ${l.note}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => h.unlinkLab(l.id)}
                    aria-label={`${t.unlink}: ${l.markerLabel}`}
                    className="size-9 shrink-0 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-destructive hover:bg-card"
                  >
                    <Icon name="link_off" size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {h.labLinksTableReady && availableLabs.length > 0 ? (
            <form
              className="flex flex-col gap-2 pt-1"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!pickLabId) return;
                const ok = await h.linkLab(pickLabId, labNote);
                if (ok) { setPickLabId(''); setLabNote(''); }
              }}
            >
              <select
                value={pickLabId}
                onChange={(e) => setPickLabId(e.target.value)}
                aria-label={t.labsPick}
                className={inputCls}
              >
                <option value="">{t.labsPick}…</option>
                {availableLabs.map((r) => (
                  <option key={r.id} value={r.id}>{labOptionLabel(r)}</option>
                ))}
              </select>
              <div className="flex gap-2">
                <input value={labNote} maxLength={300} onChange={(e) => setLabNote(e.target.value)} placeholder={t.labsNotePh} className={inputCls} />
                <button type="submit" disabled={!pickLabId} className="shrink-0 min-h-10 px-4 rounded-full text-sm font-semibold bg-primary text-primary-foreground disabled:opacity-45">
                  {t.labsLink}
                </button>
              </div>
            </form>
          ) : (
            <p className="text-xs text-muted-foreground">{t.labsNoneAvailable}</p>
          )}

          <Link href="/pmos?tab=labs" className="self-start inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
            {t.labsAddNew}
            <Icon name="arrow_forward" size={14} />
          </Link>
        </section>

        {/* Treatment-specific doctor questions */}
        <section className="bg-card rounded-[28px] border border-border p-5 sm:p-6 flex flex-col gap-4">
          <div>
            <h3 className="text-lg font-semibold text-foreground flex items-center gap-2">
              <Icon name="help" size={20} className="text-primary" />
              {t.questionsTitle}
            </h3>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">{t.questionsSub}</p>
          </div>

          <form
            className="flex gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await h.addQuestion(qText)) setQText('');
            }}
          >
            <input
              value={qText}
              maxLength={500}
              onChange={(e) => setQText(e.target.value)}
              placeholder={t.questionPh}
              aria-label={t.questionPh}
              className={inputCls}
            />
            <button type="submit" disabled={!qText.trim()} className="shrink-0 min-h-10 px-4 rounded-full text-sm font-semibold bg-primary text-primary-foreground disabled:opacity-45">
              {t.questionAdd}
            </button>
          </form>

          {h.questions.length === 0 ? (
            <p className="text-sm text-muted-foreground rounded-2xl bg-secondary p-4">{t.questionsEmpty}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {h.questions.map((q) => (
                <li key={q.id} className="flex items-center gap-2.5 rounded-2xl bg-secondary/70 px-3.5 py-2.5">
                  <button
                    type="button"
                    onClick={() => h.toggleQuestion(q.id, !q.done)}
                    aria-label={q.done ? t.reopen : t.markDone}
                    className={`size-6 shrink-0 rounded-full border-2 flex items-center justify-center transition-colors ${
                      q.done ? 'bg-verde border-verde text-card' : 'border-border-empty bg-card'
                    }`}
                  >
                    {q.done && <Icon name="check" size={14} weight="bold" />}
                  </button>
                  <p className={`flex-1 min-w-0 text-sm break-words ${q.done ? 'line-through text-muted-foreground' : 'text-foreground'}`}>
                    {q.question}
                  </p>
                  <button
                    type="button"
                    onClick={() => h.removeQuestion(q.id)}
                    aria-label={`${t.del}: ${q.question}`}
                    className="size-8 shrink-0 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-destructive"
                  >
                    <Icon name="close" size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Period comparison scoped to this treatment */}
      <AccountScope>
        {(userId) => (userId ? <ScopedComparison userId={userId} medId={med.id} lang={lang} /> : null)}
      </AccountScope>

      <p className="flex items-start gap-2 text-xs sm:text-sm text-muted-foreground leading-relaxed max-w-[75ch]">
        <Icon name="info" size={16} className="mt-0.5 shrink-0" />
        {t.disclaimer}
      </p>
    </div>
  );
};

export default TreatmentDetail;
