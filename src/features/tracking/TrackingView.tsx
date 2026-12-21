'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { useLanguage } from '@/i18n/LanguageContext';
import { useCustomTrackings } from '@/hooks/useCustomTrackings';
import { usePMOSSymptoms } from '@/hooks/usePMOSSymptoms';
import { useSymptomDetails } from '@/features/health/pmos/useConfiguredSymptoms';
import { useCycleHistory } from '@/hooks/useCycleHistory';
import { useWorkoutLogs } from '@/hooks/useWorkoutLogs';
import { useMealAnalyses } from '@/hooks/useMealAnalyses';
import { useTreatmentAnchors } from '@/hooks/useTreatmentAnchors';
import { useProgressPhotos } from '@/hooks/useProgressPhotos';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { supabase } from '@/lib/supabase';
import { readDailyLogs } from '@/lib/sync/readRecords';
import { toISODate } from '@/lib/cycle/cycleEngine';
import { PHOTO_AREAS, type PhotoArea } from '@/lib/photos/progress';
import { shiftDate } from '@/lib/pmos/treatmentComparison';
import { SYMPTOM_CATALOG, type SymptomKey } from '@/lib/pmos/symptomCatalog';
import {
  ALL_DATA_SOURCES,
  DATA_SOURCE_LABELS,
  DURATION_UNIT_LABELS,
  TRACKING_TEMPLATES,
  formatDuration,
  type CustomTracking,
  type TrackingDataSource,
  type TrackingDurationUnit,
  type TrackingTemplateId,
} from '@/lib/tracking/types';
import { computeTrackingWindow } from '@/lib/tracking/window';
import { buildTrackingSummary, type TrackingDailyLogLite, type TrackingMedicationLogLite, type TrackingSideEffectLite } from '@/lib/tracking/summary';
import TrackingSummaryPanel from './TrackingSummaryPanel';

const ALL_PHOTO_AREAS = Object.keys(PHOTO_AREAS) as PhotoArea[];

export default function TrackingView({ userId }: { userId: string }) {
  const { language } = useLanguage();
  const lang = language === 'es' ? 'es' : 'en';
  const today = useMemo(() => toISODate(new Date()), []);
  const { hideNumbers } = useDisplayPrefs();

  const { items, loaded, syncError, remoteAvailable, addTracking, completeTracking, reopenTracking, removeTracking } = useCustomTrackings();
  const { entries: symptomEntries } = usePMOSSymptoms(400);
  const { details: symptomDetails } = useSymptomDetails();
  const { config: cycleConfig, periods } = useCycleHistory();
  const { logs: workoutLogs } = useWorkoutLogs();
  const { items: mealAnalyses } = useMealAnalyses();
  const { anchors } = useTreatmentAnchors(userId);
  const { photos } = useProgressPhotos(userId, ALL_PHOTO_AREAS);

  const [dailyLogs, setDailyLogs] = useState<TrackingDailyLogLite[]>([]);
  const [medicationLogs, setMedicationLogs] = useState<TrackingMedicationLogLite[]>([]);
  const [sideEffects, setSideEffects] = useState<TrackingSideEffectLite[]>([]);

  // Load daily logs, medication logs, and side effects once for the last 400 days
  useEffect(() => {
    let active = true;
    const from = shiftDate(today, -400);
    const loadExtras = async () => {
      try {
        const [dl, ml, se] = await Promise.all([
          readDailyLogs(userId, from, today, true),
          supabase.from('medication_logs').select('date,taken').eq('user_id', userId).gte('date', from).lte('date', today),
          supabase.from('medication_side_effects').select('date,effect,severity,medication_id').eq('user_id', userId).gte('date', from).lte('date', today),
        ]);
        if (!active) return;
        setDailyLogs(
          (dl.data ?? []).map((row) => ({
            date: row.date,
            energy_level: row.energy_level ?? null,
            sleep_hours: row.sleep_hours ?? null,
            mood: row.mood ?? null,
          })),
        );
        if (!ml.error && ml.data) setMedicationLogs(ml.data as TrackingMedicationLogLite[]);
        if (!se.error && se.data) setSideEffects(se.data as TrackingSideEffectLite[]);
      } catch {
        // Offline or missing optional tables: keep empty arrays gracefully
      }
    };
    void loadExtras();
    return () => {
      active = false;
    };
  }, [userId, today]);

  // Creator form state
  const [formOpen, setFormOpen] = useState(false);
  const [templateId, setTemplateId] = useState<TrackingTemplateId>('acne');
  const [title, setTitle] = useState(TRACKING_TEMPLATES[0].title[lang]);
  const [durationValue, setDurationValue] = useState(TRACKING_TEMPLATES[0].defaultDurationValue);
  const [durationUnit, setDurationUnit] = useState<TrackingDurationUnit>(TRACKING_TEMPLATES[0].defaultDurationUnit);
  const [startDate, setStartDate] = useState(today);
  const [selectedSymptoms, setSelectedSymptoms] = useState<SymptomKey[]>(TRACKING_TEMPLATES[0].symptomKeys);
  const [selectedSources, setSelectedSources] = useState<TrackingDataSource[]>(TRACKING_TEMPLATES[0].dataSources);
  const [reducedLog, setReducedLog] = useState(false);
  const [changeKind, setChangeKind] = useState<NonNullable<CustomTracking['changeKind']>>('start');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const periodStarts = useMemo(() => periods.map((p) => p.start_date), [periods]);
  const bleedingDates = useMemo(() => {
    const out: string[] = [];
    for (const p of periods) {
      if (!p.start_date) continue;
      if (!p.end_date || p.end_date <= p.start_date) {
        out.push(p.start_date);
      } else {
        let cur = p.start_date;
        let guard = 0;
        while (cur <= p.end_date && guard < 30) {
          out.push(cur);
          cur = shiftDate(cur, 1);
          guard++;
        }
      }
    }
    return out;
  }, [periods]);

  const workoutDates = useMemo(() => workoutLogs.map((w) => w.date), [workoutLogs]);
  const mealDates = useMemo(() => mealAnalyses.map((m) => m.created_at.slice(0, 10)), [mealAnalyses]);
  const photoDates = useMemo(() => photos.map((p) => p.date), [photos]);
  const avgCycleLength = cycleConfig?.cycle_length ?? 28;

  const applyTemplate = (id: TrackingTemplateId) => {
    setTemplateId(id);
    if (id === 'custom') {
      setTitle('');
      setDurationValue(14);
      setDurationUnit('days');
      setSelectedSymptoms(['fatigue']);
      setSelectedSources(['symptoms']);
      setFormOpen(true);
      return;
    }
    const tpl = TRACKING_TEMPLATES.find((t) => t.id === id);
    if (!tpl) return;
    setTitle(tpl.title[lang]);
    setDurationValue(tpl.defaultDurationValue);
    setDurationUnit(tpl.defaultDurationUnit);
    setSelectedSymptoms([...tpl.symptomKeys]);
    setSelectedSources([...tpl.dataSources]);
    setFormOpen(true);
  };

  const toggleSymptom = (key: SymptomKey) => {
    setSelectedSymptoms((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const toggleSource = (src: TrackingDataSource) => {
    setSelectedSources((prev) => (prev.includes(src) ? prev.filter((s) => s !== src) : [...prev, src]));
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    const created = addTracking({
      templateId,
      title: cleanTitle,
      symptomKeys: selectedSymptoms.length > 0 ? selectedSymptoms : ['fatigue'],
      dataSources: selectedSources.length > 0 ? selectedSources : ['symptoms'],
      durationValue: Math.max(1, Math.min(365, Math.round(durationValue) || 14)),
      durationUnit,
      startDate,
      reducedLog: reducedLog || undefined,
      changeKind: templateId === 'treatment' ? changeKind : undefined,
    });
    if (created) {
      setSelectedId(created.id);
      setFormOpen(false);
    }
  };

  const decorated = useMemo(() => {
    return items.map((item) => {
      const win = computeTrackingWindow(item, today, periodStarts, avgCycleLength);
      return { item, win };
    });
  }, [items, today, periodStarts, avgCycleLength]);

  const activeList = decorated.filter((d) => !d.win.isComplete);
  const completedList = decorated.filter((d) => d.win.isComplete);

  const selectedEntry = selectedId ? decorated.find((d) => d.item.id === selectedId) ?? null : null;
  const selectedSummary = useMemo(() => {
    if (!selectedEntry) return null;
    return buildTrackingSummary({
      tracking: selectedEntry.item,
      window: selectedEntry.win,
      symptomEntries,
      symptomDetails,
      dailyLogs,
      workoutDates,
      mealDates,
      photoDates,
      medicationLogs,
      sideEffects,
      bleedingDates,
      anchors,
      lang,
      hideNumbers,
    });
  }, [
    selectedEntry,
    symptomEntries,
    symptomDetails,
    dailyLogs,
    workoutDates,
    mealDates,
    photoDates,
    medicationLogs,
    sideEffects,
    bleedingDates,
    anchors,
    lang,
    hideNumbers,
  ]);

  const renderCard = ({ item, win }: { item: CustomTracking; win: ReturnType<typeof computeTrackingWindow> }) => {
    const isSelected = selectedId === item.id;
    const pct = Math.round(win.progressRatio * 100);
    return (
      <article
        key={item.id}
        className={`rounded-[28px] bg-card border p-5 flex flex-col gap-4 transition-colors ${
          isSelected ? 'border-rosa' : 'border-border'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                win.isComplete
                  ? 'bg-verde-soft text-verde-ink dark:text-verde'
                  : 'bg-rosa-soft text-vino'
              }`}>
                {win.isComplete
                  ? (lang === 'es' ? 'Finalizado' : 'Completed')
                  : (lang === 'es' ? 'Activo' : 'Active')}
              </span>
              <span className="text-xs text-muted-foreground">
                {formatDuration(item.durationValue, item.durationUnit, lang)}
              </span>
              {item.reducedLog && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-muted text-muted-foreground">
                  {lang === 'es' ? 'Registro reducido' : 'Reduced log'}
                </span>
              )}
              {item.changeKind && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-secondary text-vino">
                  {item.changeKind === 'dose'
                    ? (lang === 'es' ? 'Cambio de dosis' : 'Dose change')
                    : item.changeKind === 'method'
                      ? (lang === 'es' ? 'Cambio de método' : 'Method change')
                      : (lang === 'es' ? 'Nuevo inicio' : 'New start')}
                </span>
              )}
            </div>
            <h3 className="text-lg font-semibold tracking-[-0.015em] text-foreground truncate">
              {item.title}
            </h3>
            <p className="text-xs text-muted-foreground">
              {item.dataSources.map((s) => DATA_SOURCE_LABELS[s][lang]).join(' · ')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (selectedId === item.id) setSelectedId(null);
              removeTracking(item.id);
            }}
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0 cursor-pointer"
            aria-label={lang === 'es' ? 'Eliminar seguimiento' : 'Delete tracking'}
          >
            <Icon name="delete" size={18} />
          </button>
        </div>

        {/* Progress bar */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              {win.isComplete
                ? (lang === 'es' ? 'Periodo completado' : 'Period completed')
                : item.durationUnit === 'cycles'
                  ? (lang === 'es'
                    ? (hideNumbers ? 'Seguimiento por ciclos en curso' : `${win.cyclesStarted} de ${item.durationValue} ciclos`)
                    : (hideNumbers ? 'Cycle tracking in progress' : `${win.cyclesStarted} of ${item.durationValue} cycles`))
                  : (lang === 'es'
                    ? (hideNumbers ? 'Seguimiento en curso' : `${win.remainingDays} ${win.remainingDays === 1 ? 'día restante' : 'días restantes'}`)
                    : (hideNumbers ? 'Tracking in progress' : `${win.remainingDays} ${win.remainingDays === 1 ? 'day left' : 'days left'}`))}
            </span>
            {!hideNumbers && (
              <span className="tabular-nums">{win.startDate} → {win.endDate}</span>
            )}
          </div>
          <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
            <div
              className="h-full rounded-full bg-rosa transition-all"
              style={{ width: `${Math.max(4, Math.min(100, pct))}%` }}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedId(isSelected ? null : item.id)}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 px-4 rounded-full bg-primary text-primary-foreground hover:bg-primary-hover text-xs font-semibold transition-colors cursor-pointer"
          >
            <Icon name="summarize" size={16} />
            {win.isComplete
              ? (lang === 'es' ? 'Ver resumen' : 'View summary')
              : (lang === 'es' ? 'Ver avance' : 'View progress')}
          </button>
          {!win.isComplete ? (
            <button
              type="button"
              onClick={() => completeTracking(item.id, today)}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 px-4 rounded-full bg-muted text-foreground hover:bg-rosa-soft hover:text-vino text-xs font-semibold transition-colors cursor-pointer"
            >
              <Icon name="check_circle" size={16} />
              {lang === 'es' ? 'Finalizar ahora' : 'Finish now'}
            </button>
          ) : item.status === 'completed' ? (
            <button
              type="button"
              onClick={() => reopenTracking(item.id)}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 px-4 rounded-full bg-muted text-foreground hover:bg-rosa-soft hover:text-vino text-xs font-semibold transition-colors cursor-pointer"
            >
              <Icon name="replay" size={16} />
              {lang === 'es' ? 'Reabrir' : 'Reopen'}
            </button>
          ) : null}
          <Link
            href="/log"
            className="inline-flex min-h-10 items-center justify-center gap-1 px-3 rounded-full text-xs font-semibold text-vino hover:underline ml-auto"
          >
            <Icon name="edit_calendar" size={16} />
            {lang === 'es' ? 'Registrar hoy' : 'Log today'}
          </Link>
        </div>
      </article>
    );
  };

  return (
    <div className="flex-1 overflow-y-auto h-full">
      <div className="max-w-page mx-auto flex flex-col gap-6 px-4 sm:px-6 lg:px-8 py-6 pb-32">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1 max-w-2xl">
            <h1 className="text-foreground text-2xl sm:text-[32px] font-semibold leading-tight tracking-[-0.025em]">
              {lang === 'es' ? 'Mis seguimientos' : 'My tracking'}
            </h1>
            <p className="text-sm text-muted-foreground">
              {lang === 'es'
                ? 'Elige algo concreto para observar durante un periodo. Al terminar, Azela reúne tus registros en un resumen útil para revisar y llevar a consulta.'
                : 'Choose something specific to observe over a set period. When it ends, Azela gathers your entries into a summary to review and bring to your visit.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => applyTemplate(formOpen ? 'acne' : 'custom')}
            className="inline-flex min-h-10 items-center justify-center gap-2 px-5 rounded-full bg-primary text-primary-foreground hover:bg-primary-hover text-sm font-semibold transition-colors cursor-pointer"
          >
            <Icon name={formOpen ? 'close' : 'add'} size={18} />
            {formOpen
              ? (lang === 'es' ? 'Cerrar' : 'Close')
              : (lang === 'es' ? 'Nuevo seguimiento' : 'New tracking')}
          </button>
        </header>

        {(syncError || !remoteAvailable) && (
          <div className="rounded-[18px] bg-durazno-soft text-durazno-ink dark:text-durazno px-4 py-2.5 text-xs flex items-center gap-2">
            <Icon name="cloud_off" size={16} />
            <span>
              {!remoteAvailable
                ? (lang === 'es'
                  ? 'Tus seguimientos se guardan en este dispositivo. Falta aplicar la migración de nube para sincronizarlos entre dispositivos.'
                  : 'Your trackings are saved on this device. Apply the cloud migration to sync them across devices.')
                : (lang === 'es'
                  ? 'Sin sincronización ahora mismo: tus cambios siguen guardados en este dispositivo.'
                  : 'Could not sync right now: your changes remain saved on this device.')}
            </span>
          </div>
        )}

        {/* Templates strip */}
        <section className="flex flex-col gap-3">
          <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-foreground">
            {lang === 'es' ? 'Plantillas rápidas' : 'Quick templates'}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {TRACKING_TEMPLATES.map((tpl) => {
              const activeTpl = formOpen && templateId === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => applyTemplate(tpl.id)}
                  className={`text-left rounded-[24px] p-4 border transition-colors flex flex-col gap-2 cursor-pointer ${
                    activeTpl
                      ? 'bg-rosa-soft border-rosa text-foreground'
                      : 'bg-card border-border hover:bg-muted text-foreground'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex size-9 items-center justify-center rounded-full bg-rosa-soft text-vino">
                      <Icon name={tpl.icon} size={18} />
                    </span>
                    <span className="text-xs font-semibold text-vino">
                      {formatDuration(tpl.defaultDurationValue, tpl.defaultDurationUnit, lang)}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-semibold">{tpl.title[lang]}</span>
                    <span className="text-xs text-muted-foreground leading-relaxed">{tpl.description[lang]}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Creation form */}
        {formOpen && (
          <form onSubmit={handleCreate} className="rounded-[28px] bg-card border border-border p-5 sm:p-6 flex flex-col gap-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-foreground">
                {lang === 'es' ? 'Configurar seguimiento' : 'Configure tracking'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {lang === 'es' ? 'Cancelar' : 'Cancel'}
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <label className="flex flex-col gap-1.5 sm:col-span-2">
                <span className="text-xs font-semibold text-muted-foreground">
                  {lang === 'es' ? 'Nombre' : 'Title'}
                </span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={80}
                  required
                  placeholder={lang === 'es' ? 'Ej. Evolución del acné' : 'e.g. Acne evolution'}
                  className="min-h-10 rounded-[16px] bg-muted border border-border px-3.5 text-sm text-foreground outline-none focus:border-rosa"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-muted-foreground">
                  {lang === 'es' ? 'Duración' : 'Duration'}
                </span>
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={durationValue}
                    onChange={(e) => setDurationValue(Number(e.target.value))}
                    className="w-20 min-h-10 rounded-[16px] bg-muted border border-border px-3 text-sm text-foreground outline-none focus:border-rosa tabular-nums"
                  />
                  <select
                    value={durationUnit}
                    onChange={(e) => setDurationUnit(e.target.value as TrackingDurationUnit)}
                    className="flex-1 min-h-10 rounded-[16px] bg-muted border border-border px-3 text-sm text-foreground outline-none focus:border-rosa"
                  >
                    {(['days', 'weeks', 'cycles'] as const).map((u) => (
                      <option key={u} value={u}>
                        {DURATION_UNIT_LABELS[u].plural[lang]}
                      </option>
                    ))}
                  </select>
                </div>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-muted-foreground">
                  {lang === 'es' ? 'Fecha de inicio' : 'Start date'}
                </span>
                <input
                  type="date"
                  value={startDate}
                  max={today}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="min-h-10 rounded-[16px] bg-muted border border-border px-3 text-sm text-foreground outline-none focus:border-rosa"
                />
              </label>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-muted-foreground">
                {lang === 'es' ? 'Datos relacionados' : 'Related data'}
              </span>
              <div className="flex flex-wrap gap-2">
                {ALL_DATA_SOURCES.map((src) => {
                  const selected = selectedSources.includes(src);
                  return (
                    <button
                      key={src}
                      type="button"
                      onClick={() => toggleSource(src)}
                      className={`inline-flex min-h-10 items-center px-3.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-rosa-soft border-rosa text-vino'
                          : 'bg-muted border-transparent text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {DATA_SOURCE_LABELS[src][lang]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold text-muted-foreground">
                {lang === 'es' ? 'Síntomas a observar' : 'Symptoms to observe'}
              </span>
              <div className="flex flex-wrap gap-2">
                {SYMPTOM_CATALOG.map(([key, , es, en]) => {
                  const selected = selectedSymptoms.includes(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => toggleSymptom(key)}
                      className={`inline-flex min-h-10 items-center px-3.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-rosa-soft border-rosa text-vino'
                          : 'bg-muted border-transparent text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {lang === 'es' ? es : en}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-3 rounded-[20px] bg-muted/60 p-4">
              {templateId === 'treatment' && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-muted-foreground mr-1">
                    {lang === 'es' ? 'Tipo de cambio:' : 'Change type:'}
                  </span>
                  {([
                    ['start', lang === 'es' ? 'Nuevo inicio' : 'New start'],
                    ['dose', lang === 'es' ? 'Cambio de dosis' : 'Dose change'],
                    ['method', lang === 'es' ? 'Cambio de método' : 'Method change'],
                  ] as const).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setChangeKind(value)}
                      className={`inline-flex min-h-9 items-center px-3 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                        changeKind === value
                          ? 'bg-rosa-soft border-rosa text-vino'
                          : 'bg-card border-transparent text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              <label className="inline-flex items-center gap-2.5 text-xs text-foreground cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={reducedLog}
                  onChange={(e) => setReducedLog(e.target.checked)}
                  className="size-4 rounded accent-primary"
                />
                <span>
                  {lang === 'es'
                    ? 'Registro reducido (priorizar solo lo esencial en días con poca energía)'
                    : 'Reduced logging (prioritize only the essentials on low-energy days)'}
                </span>
              </label>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="submit"
                className="inline-flex min-h-10 items-center justify-center gap-2 px-6 rounded-full bg-primary text-primary-foreground hover:bg-primary-hover text-sm font-semibold transition-colors cursor-pointer"
              >
                <Icon name="check" size={18} />
                {lang === 'es' ? 'Iniciar seguimiento' : 'Start tracking'}
              </button>
            </div>
          </form>
        )}

        {/* Selected Summary Panel */}
        {selectedEntry && selectedSummary && (
          <TrackingSummaryPanel
            tracking={selectedEntry.item}
            summary={selectedSummary}
            userId={userId}
            lang={lang}
            hideNumbers={hideNumbers}
            isComplete={selectedEntry.win.isComplete}
            onClose={() => setSelectedId(null)}
          />
        )}

        {/* Active trackings */}
        <section className="flex flex-col gap-3">
          <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-foreground">
            {lang === 'es' ? 'En curso' : 'Active'}
          </h2>
          {!loaded ? (
            <div className="rounded-[28px] bg-card border border-border p-6 text-sm text-muted-foreground">
              {lang === 'es' ? 'Cargando seguimientos…' : 'Loading trackings…'}
            </div>
          ) : activeList.length === 0 ? (
            <div className="rounded-[28px] bg-card border border-border p-6 flex flex-col gap-2">
              <p className="text-sm font-medium text-foreground">
                {lang === 'es' ? 'No tienes seguimientos activos.' : 'You have no active trackings.'}
              </p>
              <p className="text-xs text-muted-foreground">
                {lang === 'es'
                  ? 'Elige una plantilla arriba o crea uno personalizado para organizar tus registros.'
                  : 'Pick a template above or create a custom one to organize your logs.'}
              </p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {activeList.map(renderCard)}
            </div>
          )}
        </section>

        {/* Completed trackings */}
        {completedList.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-foreground">
              {lang === 'es' ? 'Finalizados' : 'Completed'}
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              {completedList.map(renderCard)}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
