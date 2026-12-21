'use client';
import TreatmentComparison from '@/features/health/pmos/TreatmentComparison';
import React, { useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { TitleSprig } from '@/components/ui/Botanical';
import { useMedications, type Medication } from '@/hooks/useMedications';
import { requestMedicationNotifications } from '@/hooks/useMedicationReminders';
import { useCycleHistory } from '@/hooks/useCycleHistory';
import { useCycleSigns } from '@/hooks/useCycleSigns';
import { useOnboardingAnswers } from '@/hooks/useOnboardingAnswers';
import { usePregnancies } from '@/hooks/usePregnancies';
import { usesHormonalContraception } from '@/features/setup/onboarding';
import { useLanguage } from '@/i18n/LanguageContext';
import {
  daySummary, daysOfStockLeft, dosesOn, doseStatus, findLog, formatTakenLabel, instructionLabel, packPosition, parseLocalDate, shiftDate, toLocalISO,
  type DoseStatus,
} from '@/lib/medications/schedule';
import { SKIP_REASONS, skipReasonLabel } from '@/lib/medications/treatment';
import type { SideEffectCycleInput } from '@/lib/pmos/sideEffects';
import MedicationForm from './components/MedicationForm';
import MedicationCalendar from './components/MedicationCalendar';
import MedicationCareTips from './components/MedicationCareTips';
import SideEffectsLog from './components/SideEffectsLog';
import TreatmentDetail from './components/TreatmentDetail';
import { HormonalContraceptionCard } from './components/HormonalContraceptionCard';

export interface MedicationSummary { taken: number; total: number }

interface MedicationsProps {
  /** Render without the page wrapper and title (used inside the daily log). */
  embedded?: boolean;
  onSummary?: (summary: MedicationSummary) => void;
}

type Lang = 'es' | 'en';

const T = {
  es: {
    pageTitle: 'Medicación', pageSub: 'Tus tomas del día, recordatorios e historial.',
    today: 'Hoy', yesterday: 'Ayer', prevDay: 'Día anterior', nextDay: 'Día siguiente', dayNav: 'Cambiar día',
    progress: (a: number, b: number) => `${a} de ${b} tomas`,
    allDone: '¡Listo! Tomaste todo lo de hoy.',
    allDonePast: '¡Listo! Todas las tomas de este día están marcadas.',
    noneToday: 'Hoy no tienes tomas programadas.',
    noneOnDay: 'No había tomas programadas este día.',
    yesterdayPending: (n: number) => n === 1 ? 'Ayer quedó 1 toma sin marcar.' : `Ayer quedaron ${n} tomas sin marcar.`,
    reviewYesterday: 'Revisar ayer',
    empty: 'Aún no registras medicamentos o suplementos.',
    emptySub: 'Agrégalos con la hora y la indicación de tu médico (por ejemplo, “después del almuerzo”) y te recordamos cada toma.',
    add: 'Agregar medicamento', mine: 'Mis medicamentos', edit: 'Editar', remove: 'Eliminar',
    confirmRemove: '¿Eliminar este medicamento? Tu historial se conserva.', yes: 'Sí, eliminar', no: 'Cancelar',
    everyDay: 'Todos los días', since: (d: string) => `Desde ${d}`, doctor: 'Indicación médica',
    take: 'Tomar', markTaken: 'Marcar tomada', taken: 'Tomada', undo: 'Deshacer',
    status: { upcoming: 'Más tarde', due: 'Es hora', late: 'Atrasada', missed: 'No tomada', taken: 'Tomada' } as Record<DoseStatus, string>,
    notifBlocked: 'Las notificaciones están bloqueadas en tu navegador, así que no verás recordatorios.',
    notifEnable: 'Activar notificaciones', notifOff: 'Recordatorio desactivado',
    disclaimer: 'Esto es un recordatorio, no una indicación médica. No cambies la dosis ni el horario sin hablar con tu médico. Si se te olvida una toma, sigue lo que te indicó; no tomes doble dosis por tu cuenta.',
    loading: 'Cargando…',
    packDay: (d: number, n: number) => `Paquete: día ${d} de ${n}`,
    packBreak: (n: number) => `Descanso · nuevo paquete en ${n} ${n === 1 ? 'día' : 'días'}`,
    stockLeft: (u: number, d: number | null) => `Quedan ${u}${d != null ? ` · para ${d} ${d === 1 ? 'día' : 'días'}` : ''}`,
    viewHistory: 'Ver historial',
    pausedSince: (d: string) => `En pausa desde ${d}`,
    nextReview: (d: string) => `Revisión: ${d}`,
    skipAction: 'Motivo de omisión',
    skipNotePh: 'Nota opcional…',
    skipSave: 'Guardar motivo',
    skipClear: 'Quitar',
    skipCancel: 'Cancelar',
    skipError: 'No se pudo guardar el motivo. Verifica que la migración esté aplicada.',
  },
  en: {
    pageTitle: 'Medication', pageSub: "Today's doses, reminders and history.",
    today: 'Today', yesterday: 'Yesterday', prevDay: 'Previous day', nextDay: 'Next day', dayNav: 'Switch day',
    progress: (a: number, b: number) => `${a} of ${b} doses`,
    allDone: "Done! You've taken everything for today.",
    allDonePast: 'Done! All doses for this day are logged.',
    noneToday: 'No doses scheduled for today.',
    noneOnDay: 'No doses scheduled for this day.',
    yesterdayPending: (n: number) => n === 1 ? '1 dose from yesterday is unmarked.' : `${n} doses from yesterday are unmarked.`,
    reviewYesterday: 'Review yesterday',
    empty: "You haven't added any medications or supplements yet.",
    emptySub: 'Add them with the time and your doctor’s instructions (e.g. “after lunch”) and we will remind you of each dose.',
    add: 'Add medication', mine: 'My medications', edit: 'Edit', remove: 'Remove',
    confirmRemove: 'Remove this medication? Your history is kept.', yes: 'Yes, remove', no: 'Cancel',
    everyDay: 'Every day', since: (d: string) => `Since ${d}`, doctor: "Doctor's instructions",
    take: 'Take', markTaken: 'Mark taken', taken: 'Taken', undo: 'Undo',
    status: { upcoming: 'Later', due: "It's time", late: 'Late', missed: 'Missed', taken: 'Taken' } as Record<DoseStatus, string>,
    notifBlocked: 'Notifications are blocked in your browser settings, so reminders will not appear.',
    notifEnable: 'Enable notifications', notifOff: 'Reminder off',
    disclaimer: "This is a reminder, not medical advice. Don't change your dose or schedule without talking to your doctor. If you miss a dose, follow their instructions; don't double up on your own.",
    loading: 'Loading…',
    packDay: (d: number, n: number) => `Pack: day ${d} of ${n}`,
    packBreak: (n: number) => `Break · next pack in ${n} ${n === 1 ? 'day' : 'days'}`,
    stockLeft: (u: number, d: number | null) => `${u} left${d != null ? ` · ${d} ${d === 1 ? 'day' : 'days'}` : ''}`,
    viewHistory: 'View history',
    pausedSince: (d: string) => `Paused since ${d}`,
    nextReview: (d: string) => `Review: ${d}`,
    skipAction: 'Reason skipped',
    skipNotePh: 'Optional note…',
    skipSave: 'Save reason',
    skipClear: 'Clear',
    skipCancel: 'Cancel',
    skipError: 'Could not save reason. Check that the latest migration is applied.',
  },
};

const STATUS_STYLE: Record<DoseStatus, string> = {
  taken: 'bg-leaf/10 text-leaf',
  due: 'bg-primary/10 text-primary',
  late: 'bg-sun/15 text-sun-ink',
  missed: 'bg-destructive/10 text-destructive',
  upcoming: 'bg-secondary text-muted-foreground',
};

const DAY_NAMES: Record<Lang, string[]> = {
  es: ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
};

function daysLabel(days: number[] | null | undefined, lang: Lang, everyDay: string) {
  if (!days || days.length === 0 || days.length === 7) return everyDay;
  return [1, 2, 3, 4, 5, 6, 0].filter((d) => days.includes(d)).map((d) => DAY_NAMES[lang][d]).join(', ');
}

const locale = (lang: Lang) => (lang === 'es' ? 'es-MX' : 'en-US');

const Medications: React.FC<MedicationsProps> = ({ embedded = false, onSummary }) => {
  const { language } = useLanguage();
  const lang: Lang = language === 'es' ? 'es' : 'en';
  const t = T[lang];
  const {
    medications, logs, todayDoses, loading, today, view, showMonth, saveMedication, removeMedication, refill, isTaken, takenAt, setTaken, setSkipReason,
  } = useMedications();
  const [editing, setEditing] = useState<Medication | 'new' | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [skipTarget, setSkipTarget] = useState<{ medId: string; time: string } | null>(null);
  const [skipReasonDraft, setSkipReasonDraft] = useState('');
  const [skipNoteDraft, setSkipNoteDraft] = useState('');
  const [skipError, setSkipError] = useState(false);
  const [savingSkip, setSavingSkip] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [doseError, setDoseError] = useState(false);
  const [savingDose, setSavingDose] = useState(false);
  const [selectedDoseDate, setSelectedDoseDate] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [perm, setPerm] = useState<string>(
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
  );
  const { config, periods } = useCycleHistory();
  const { pregnancies } = usePregnancies();
  const answers = useOnboardingAnswers();
  const hormonal = usesHormonalContraception(answers);
  const signsFrom = useMemo(() => {
    const base = shiftDate(today, -180);
    const viewStart = toLocalISO(new Date(view.year, view.month - 2, 1));
    return base < viewStart ? base : viewStart;
  }, [today, view.year, view.month]);
  const { signs } = useCycleSigns(signsFrom);

  const cycleCtx = useMemo<SideEffectCycleInput | null>(() => {
    const periodStarts = periods.length
      ? periods.map((p) => p.start_date.slice(0, 10))
      : config?.last_period_start
        ? [config.last_period_start.slice(0, 10)]
        : [];
    if (!periodStarts.length || hormonal) return null;
    return {
      periodStarts,
      periodRuns: periods.length
        ? periods.map((p) => ({
            start_date: p.start_date.slice(0, 10),
            end_date: p.end_date ? p.end_date.slice(0, 10) : null,
          }))
        : undefined,
      signs,
      pregnancies,
      configuredCycleLength: config?.cycle_length ?? null,
      hormonal,
      today,
    };
  }, [periods, config, signs, pregnancies, hormonal, today]);

  // Re-evaluate "due"/"late" labels every minute.
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  const yesterday = shiftDate(today, -1);
  const minDoseDate = shiftDate(today, -62);
  const doseDate = selectedDoseDate && selectedDoseDate >= minDoseDate && selectedDoseDate <= today ? selectedDoseDate : today;
  const isToday = doseDate === today;
  const isYesterday = doseDate === yesterday;
  const canPrevDay = doseDate > minDoseDate;

  const todayTakenCount = todayDoses.filter((d) => isTaken(d.med.id, d.time)).length;
  useEffect(() => {
    onSummary?.({ taken: todayTakenCount, total: todayDoses.length });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayTakenCount, todayDoses.length]);

  const shownDoses = useMemo(
    () => (isToday ? todayDoses : dosesOn(medications, doseDate)),
    [isToday, todayDoses, medications, doseDate],
  );
  const shownTakenCount = shownDoses.filter((d) => isTaken(d.med.id, d.time, doseDate)).length;
  const yesterdaySummary = useMemo(
    () => daySummary(medications, logs, yesterday, today),
    [medications, logs, yesterday, today],
  );
  const yesterdayPending = yesterdaySummary.total - yesterdaySummary.taken;

  const doseDateLabel = parseLocalDate(doseDate).toLocaleDateString(locale(lang), { weekday: 'long', day: 'numeric', month: 'long' });
  const doseDateHeading = parseLocalDate(doseDate).toLocaleDateString(locale(lang), { day: 'numeric', month: 'short' });

  const handleSave = async (input: Parameters<typeof saveMedication>[0]) => {
    if (input.reminders) setPerm(await requestMedicationNotifications());
    await saveMedication(input, editing && editing !== 'new' ? editing.id : undefined);
    setEditing(null);
  };

  const pct = shownDoses.length ? Math.round((shownTakenCount / shownDoses.length) * 100) : 0;
  const detailMed = detailId ? medications.find((m) => m.id === detailId) ?? null : null;

  if (detailMed && editing === null) {
    const detailContent = (
      <TreatmentDetail
        lang={lang}
        med={detailMed}
        today={today}
        takenTodayCount={todayDoses.filter((d) => d.med.id === detailMed.id && isTaken(detailMed.id, d.time)).length}
        onBack={() => setDetailId(null)}
        onEdit={() => setEditing(detailMed)}
        onRefill={refill}
      />
    );
    if (embedded) return <div className="flex flex-col gap-6">{detailContent}</div>;
    return (
      <div className="flex-1 overflow-y-auto h-full relative scrollbar-hide">
        <div className="w-full max-w-page mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex flex-col gap-6 pb-32">
          {detailContent}
        </div>
      </div>
    );
  }

  const content = (
    <>
      {doseError && <p role="alert" className="text-sm text-destructive">{lang === 'es' ? 'No se pudo guardar la toma. Inténtalo de nuevo.' : 'Could not save the dose. Please try again.'}</p>}
      {!embedded && (
        <div className="flex flex-col gap-2">
          <h1 className="text-foreground text-3xl md:text-4xl font-semibold leading-tight tracking-tight text-balance"><TitleSprig bud="var(--peach)" />{t.pageTitle}</h1>
          <p className="text-muted-foreground text-base">{t.pageSub}</p>
        </div>
      )}

      {perm === 'denied' && medications.some((m) => m.reminders) && (
        <p className="flex items-start gap-2 text-sm text-sun-ink bg-sun/10 rounded-2xl px-4 py-3">
          <Icon name="warning" size={18} className="mt-0.5" /> {t.notifBlocked}
        </p>
      )}
      {perm === 'default' && medications.some((m) => m.reminders) && (
        <button onClick={async () => setPerm(await requestMedicationNotifications())}
          className="self-start flex items-center gap-2 min-h-10 text-sm font-semibold text-primary bg-primary/10 rounded-full px-5">
          <Icon name="mark_email_unread" size={16} /> {t.notifEnable}
        </button>
      )}

      {loading && <p className="text-muted-foreground text-sm">{t.loading}</p>}

      {!loading && medications.length > 0 && (
        <MedicationCareTips lang={lang} medications={medications} today={today} onRefill={refill}
          takenToday={(id) => todayDoses.filter((d) => d.med.id === id && isTaken(id, d.time)).length} />
      )}

      {!loading && medications.length > 0 && <SideEffectsLog lang={lang} medications={medications} />}

      {!loading && medications.length === 0 && editing === null && (
        <div className="bg-card rounded-2xl border border-dashed border-border p-6 sm:p-8 flex flex-col items-center text-center gap-3">
          <div className="size-14 rounded-full bg-blossom-soft text-primary flex items-center justify-center">
            <Icon name="medication" size={28} />
          </div>
          <p className="text-foreground font-bold">{t.empty}</p>
          <p className="text-sm text-muted-foreground max-w-md">{t.emptySub}</p>
          <button onClick={() => setEditing('new')}
            className="mt-2 bg-primary hover:bg-primary/90 text-primary-foreground px-6 py-3 rounded-full font-bold text-sm flex items-center gap-2">
            <Icon name="add" size={18} /> {t.add}
          </button>
        </div>
      )}

      {editing !== null && (
        <MedicationForm key={editing === 'new' ? 'new' : editing.id} lang={lang} initial={editing === 'new' ? null : editing}
          onSave={handleSave} onCancel={() => setEditing(null)} />
      )}

      {!loading && medications.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 flex flex-col gap-6">
            {/* Today / recent day doses */}
            <section className="bg-card rounded-3xl border border-border shadow-[var(--shadow-low)] p-5 sm:p-6 flex flex-col gap-4" aria-labelledby="med-today-title">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 id="med-today-title" className="text-foreground font-semibold text-xl">
                    {isToday ? t.today : isYesterday ? t.yesterday : doseDateHeading}
                  </h2>
                  <p className="text-sm text-muted-foreground capitalize">{doseDateLabel}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div role="group" aria-label={t.dayNav} className="inline-flex items-center rounded-full bg-segmented p-1">
                    <button
                      type="button"
                      onClick={() => setSelectedDoseDate(shiftDate(doseDate, -1))}
                      disabled={!canPrevDay}
                      aria-label={t.prevDay}
                      className="size-10 inline-flex items-center justify-center rounded-full text-foreground hover:bg-card disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                    >
                      <Icon name="chevron_left" size={18} />
                    </button>
                    <button
                      type="button"
                      aria-pressed={isYesterday}
                      onClick={() => setSelectedDoseDate(yesterday)}
                      className={`min-h-10 px-3 rounded-full text-xs font-semibold transition-colors ${isYesterday ? 'bg-card text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                    >
                      {t.yesterday}
                    </button>
                    <button
                      type="button"
                      aria-pressed={isToday}
                      onClick={() => setSelectedDoseDate(null)}
                      className={`min-h-10 px-3 rounded-full text-xs font-semibold transition-colors ${isToday ? 'bg-card text-foreground' : 'text-muted-foreground hover:text-foreground'}`}
                    >
                      {t.today}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const next = shiftDate(doseDate, 1);
                        setSelectedDoseDate(next >= today ? null : next);
                      }}
                      disabled={isToday}
                      aria-label={t.nextDay}
                      className="size-10 inline-flex items-center justify-center rounded-full text-foreground hover:bg-card disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                    >
                      <Icon name="chevron_right" size={18} />
                    </button>
                  </div>
                  {shownDoses.length > 0 && (
                    <p className="text-sm font-semibold text-foreground tabular-nums">{t.progress(shownTakenCount, shownDoses.length)}</p>
                  )}
                </div>
              </div>
              {shownDoses.length > 0 && (
                <div className="h-2 bg-secondary rounded-full overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full bg-bloom rounded-full transition-all" style={{ width: `${pct}%` }} />
                </div>
              )}
              {isToday && yesterdayPending > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-sun/10 border border-sun/30 px-4 py-2.5">
                  <p className="text-xs sm:text-sm font-medium text-sun-ink">{t.yesterdayPending(yesterdayPending)}</p>
                  <button
                    type="button"
                    onClick={() => setSelectedDoseDate(yesterday)}
                    className="min-h-10 px-3.5 rounded-full text-xs font-semibold bg-card text-foreground border border-border hover:border-primary/40 transition-colors"
                  >
                    {t.reviewYesterday}
                  </button>
                </div>
              )}
              {shownDoses.length === 0 && <p className="text-sm text-muted-foreground">{isToday ? t.noneToday : t.noneOnDay}</p>}
              {shownDoses.length > 0 && shownTakenCount === shownDoses.length && (
                <p className="flex items-center gap-2 text-sm font-semibold text-leaf">
                  <Icon name="check_circle" size={18} weight="fill" /> {isToday ? t.allDone : t.allDonePast}
                </p>
              )}
              <ul className="flex flex-col gap-3">
                {shownDoses.map(({ med, time }) => {
                  const taken = isTaken(med.id, time, doseDate);
                  const logEntry = findLog(logs, med.id, doseDate, time) as { skip_reason?: string | null; skip_note?: string | null } | undefined;
                  const recordedSkip = !taken ? skipReasonLabel(logEntry?.skip_reason, lang) : null;
                  const isEditingSkip = skipTarget?.medId === med.id && skipTarget?.time === time;
                  const status = doseStatus(taken, doseDate, time, now);
                  const at = takenAt(med.id, time, doseDate);
                  const instruction = instructionLabel(med.time_instructions?.[time], lang);
                  const takenText = taken && at ? formatTakenLabel(at, doseDate, lang) : t.status[status];
                  return (
                    <li key={`${med.id}-${time}`}
                      className={`rounded-2xl border p-3 sm:p-4 flex flex-col gap-3 transition-colors ${taken ? 'border-leaf/30 bg-leaf/5' : status === 'due' || status === 'late' ? 'border-primary/40 bg-primary/5' : 'border-border'}`}>
                      <div className="flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-3 sm:gap-4">
                      <div className="w-14 shrink-0 text-center">
                        <p className={`text-xl font-semibold tabular-nums ${taken ? 'text-muted-foreground line-through decoration-1' : 'text-foreground'}`}>{time}</p>
                      </div>
                      <div className="flex-1 min-w-[10rem] flex flex-col gap-1.5">
                        <p className="font-semibold text-foreground leading-tight">
                          {med.name}{med.dose && <span className="font-normal text-muted-foreground"> · {med.dose}</span>}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {instruction && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-foreground bg-secondary rounded-full px-2.5 py-1">
                              <Icon name="restaurant" size={12} /> {instruction}
                            </span>
                          )}
                          <span className={`text-xs font-semibold rounded-full px-2.5 py-1 ${STATUS_STYLE[status]}`}>
                            {takenText}
                          </span>
                          {recordedSkip && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold rounded-full px-2.5 py-1 bg-durazno-soft text-durazno-ink">
                              <Icon name="info" size={12} /> {recordedSkip}
                            </span>
                          )}
                        </div>
                        {!taken && logEntry?.skip_note && (
                          <p className="text-xs text-muted-foreground">{logEntry.skip_note}</p>
                        )}
                        {med.notes && <p className="text-sm text-muted-foreground line-clamp-2">{med.notes}</p>}
                        {!taken && !isEditingSkip && (status === 'missed' || status === 'late' || !!recordedSkip) && (
                          <button
                            type="button"
                            onClick={() => {
                              setSkipTarget({ medId: med.id, time });
                              setSkipReasonDraft(logEntry?.skip_reason ?? '');
                              setSkipNoteDraft(logEntry?.skip_note ?? '');
                              setSkipError(false);
                            }}
                            className="self-start text-xs font-semibold text-primary hover:underline min-h-8"
                          >
                            {recordedSkip ? t.skipAction : `+ ${t.skipAction}`}
                          </button>
                        )}
                      </div>
                      <button type="button" disabled={savingDose} onClick={async () => { setSavingDose(true); setDoseError(false); try { await setTaken(med.id, time, !taken, doseDate); if (!taken && isEditingSkip) setSkipTarget(null); } catch { setDoseError(true); } finally { setSavingDose(false); } }} aria-pressed={taken}
                        title={taken ? t.undo : undefined}
                        aria-label={`${taken ? t.undo : (isToday ? t.take : t.markTaken)} ${med.name} ${time}`}
                        className={`shrink-0 w-full sm:w-auto sm:min-w-[6.5rem] min-h-11 flex items-center justify-center gap-1.5 px-4 rounded-full text-sm font-semibold border transition-colors ${taken ? 'bg-leaf text-card border-leaf' : 'bg-primary text-primary-foreground border-primary hover:bg-primary/90'}`}>
                        <Icon name={taken ? 'check' : 'medication'} size={16} weight="bold" />
                        {taken ? t.taken : (isToday ? t.take : t.markTaken)}
                      </button>
                      </div>
                      {isEditingSkip && (
                        <form
                          className="border-t border-border pt-3 flex flex-col gap-2.5"
                          onSubmit={async (e) => {
                            e.preventDefault();
                            setSavingSkip(true);
                            setSkipError(false);
                            const res = await setSkipReason(med.id, time, doseDate, skipReasonDraft || null, skipNoteDraft || null);
                            setSavingSkip(false);
                            if (!res.ok) { setSkipError(true); return; }
                            setSkipTarget(null);
                          }}
                        >
                          <div className="flex flex-wrap gap-1.5">
                            {SKIP_REASONS.map((r) => (
                              <button
                                key={r.key}
                                type="button"
                                aria-pressed={skipReasonDraft === r.key}
                                onClick={() => setSkipReasonDraft(skipReasonDraft === r.key ? '' : r.key)}
                                className={`min-h-9 px-3 rounded-full text-xs font-semibold border transition-colors ${
                                  skipReasonDraft === r.key ? 'bg-rosa-soft border-[1.5px] border-rosa text-vino' : 'bg-secondary border-transparent text-foreground'
                                }`}
                              >
                                {r[lang]}
                              </button>
                            ))}
                          </div>
                          <input
                            value={skipNoteDraft}
                            maxLength={500}
                            onChange={(e) => setSkipNoteDraft(e.target.value)}
                            placeholder={t.skipNotePh}
                            className="bg-secondary text-foreground rounded-xl px-3.5 min-h-10 text-xs sm:text-sm border border-border"
                          />
                          {skipError && <p role="alert" className="text-xs text-destructive">{t.skipError}</p>}
                          <div className="flex flex-wrap gap-2">
                            <button type="submit" disabled={savingSkip} className="min-h-9 px-4 rounded-full text-xs font-semibold bg-primary text-primary-foreground disabled:opacity-50">
                              {t.skipSave}
                            </button>
                            {logEntry?.skip_reason && (
                              <button
                                type="button"
                                disabled={savingSkip}
                                onClick={async () => {
                                  setSavingSkip(true);
                                  await setSkipReason(med.id, time, doseDate, null, null);
                                  setSavingSkip(false);
                                  setSkipTarget(null);
                                }}
                                className="min-h-9 px-3 rounded-full text-xs font-semibold text-destructive hover:bg-destructive/10"
                              >
                                {t.skipClear}
                              </button>
                            )}
                            <button type="button" onClick={() => setSkipTarget(null)} className="min-h-9 px-3 rounded-full text-xs font-semibold text-muted-foreground hover:text-foreground">
                              {t.skipCancel}
                            </button>
                          </div>
                        </form>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>

            {/* My medications */}
            <section className="flex flex-col gap-3" aria-labelledby="med-list-title">
              <div className="flex items-center justify-between gap-2">
                <h2 id="med-list-title" className="text-foreground font-semibold text-xl">{t.mine}</h2>
                {editing === null && (
                  <button onClick={() => setEditing('new')} className="flex items-center gap-1 min-h-10 text-sm font-semibold text-primary px-4 rounded-full hover:bg-primary/10">
                    <Icon name="add" size={16} /> {t.add}
                  </button>
                )}
              </div>
              {medications.map((med) => (
                <article key={med.id} className="bg-card rounded-3xl border border-border p-4 sm:p-5 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-foreground text-lg font-semibold">{med.name}</h3>
                      <p className="text-muted-foreground text-sm">
                        {[med.dose, daysLabel(med.days_of_week, lang, t.everyDay)].filter(Boolean).join(' · ')}
                        {med.start_date && ` · ${t.since(parseLocalDate(med.start_date).toLocaleDateString(locale(lang), { day: 'numeric', month: 'short' }))}`}
                      </p>
                    </div>
                    <div className="flex shrink-0">
                      <button onClick={() => { setConfirmId(null); setEditing(med); }} aria-label={`${t.edit} ${med.name}`}
                        className="size-10 flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-secondary">
                        <Icon name="edit_note" size={20} />
                      </button>
                      <button onClick={() => setConfirmId(med.id)} aria-label={`${t.remove} ${med.name}`}
                        className="size-10 flex items-center justify-center rounded-full text-muted-foreground hover:text-destructive hover:bg-destructive/10">
                        <Icon name="delete" size={20} />
                      </button>
                    </div>
                  </div>
                  <ul className="flex flex-wrap gap-2">
                    {med.times.map((time) => {
                      const instruction = instructionLabel(med.time_instructions?.[time], lang);
                      return (
                        <li key={time} className="flex items-center gap-1.5 text-sm bg-secondary rounded-full px-3 py-1.5">
                          <Icon name="schedule" size={14} className="text-primary" />
                          <span className="font-bold tabular-nums text-foreground">{time}</span>
                          {instruction && <span className="text-muted-foreground">· {instruction}</span>}
                        </li>
                      );
                    })}
                    {(() => {
                      const pack = packPosition(med, today);
                      if (!pack) return null;
                      return (
                        <li className={`text-sm font-semibold self-center rounded-full px-3 py-1 ${pack.onBreak ? 'bg-secondary text-muted-foreground' : 'bg-primary/10 text-primary'}`}>
                          {pack.onBreak ? t.packBreak(pack.daysToNextPack) : t.packDay(pack.day, pack.length)}
                        </li>
                      );
                    })()}
                    {med.stock != null && (
                      <li className="text-sm text-muted-foreground self-center">
                        {t.stockLeft(Number(med.stock), daysOfStockLeft(med, today, todayDoses.filter((d) => d.med.id === med.id && isTaken(med.id, d.time)).length))}
                      </li>
                    )}
                    {!med.reminders && (
                      <li className="text-sm text-muted-foreground self-center">{t.notifOff}</li>
                    )}
                  </ul>
                      {med.notes && (
                    <div className="flex gap-2 bg-blossom-soft/50 rounded-2xl px-4 py-3">
                      <Icon name="stethoscope" size={16} className="text-primary mt-0.5" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground">{t.doctor}</p>
                        <p className="text-sm text-foreground/90 whitespace-pre-line break-words">{med.notes}</p>
                      </div>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      {med.paused_since && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-durazno-soft text-durazno-ink font-semibold px-2.5 py-1">
                          <Icon name="pause_circle" size={14} />
                          {t.pausedSince(parseLocalDate(med.paused_since.slice(0, 10)).toLocaleDateString(locale(lang), { day: 'numeric', month: 'short' }))}
                        </span>
                      )}
                      {med.next_review_date && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-secondary text-foreground font-medium px-2.5 py-1">
                          <Icon name="event" size={14} />
                          {t.nextReview(parseLocalDate(med.next_review_date.slice(0, 10)).toLocaleDateString(locale(lang), { day: 'numeric', month: 'short' }))}
                        </span>
                      )}
                      {med.reason && <span>{med.reason}</span>}
                    </div>
                    <button
                      type="button"
                      onClick={() => setDetailId(med.id)}
                      className="inline-flex items-center gap-1.5 min-h-10 px-4 rounded-full text-xs sm:text-sm font-semibold bg-rosa-soft/70 text-vino hover:bg-rosa-soft transition-colors"
                    >
                      <Icon name="timeline" size={16} />
                      {t.viewHistory}
                    </button>
                  </div>
                  {confirmId === med.id && (
                    <div role="alertdialog" className="flex flex-wrap items-center gap-3 border-t border-border pt-3">
                      <p className="text-sm text-foreground flex-1 min-w-[12rem]">{t.confirmRemove}</p>
                      <button onClick={async () => { await removeMedication(med.id); setConfirmId(null); }}
                        className="min-h-10 text-sm font-semibold text-destructive-foreground bg-destructive px-5 rounded-full">{t.yes}</button>
                      <button onClick={() => setConfirmId(null)} className="min-h-10 text-sm font-semibold text-muted-foreground px-4 rounded-full hover:bg-secondary">{t.no}</button>
                    </div>
                  )}
                </article>
              ))}
            </section>
          </div>

          <div className="lg:col-span-5 lg:sticky lg:top-4">
            <MedicationCalendar lang={lang} medications={medications} logs={logs} today={today} view={view}
              cycleCtx={cycleCtx}
              onMonth={showMonth} onToggle={(id, time, taken, date) => setTaken(id, time, taken, date)} />
          </div>
        </div>
      )}

      {!loading && !embedded && <HormonalContraceptionCard lang={lang} />}
      {!loading && !embedded && <TreatmentComparison lang={lang} revision={medications.map((m) => `${m.id}:${m.start_date}:${m.dose}`).join('|')} />}
      <p className="flex items-start gap-2 text-sm text-muted-foreground leading-relaxed max-w-[75ch]">
        <Icon name="info" size={14} className="mt-0.5 shrink-0" /> {t.disclaimer}
      </p>
    </>
  );

  if (embedded) return <div className="flex flex-col gap-6">{content}</div>;
  return (
    <div className="flex-1 overflow-y-auto h-full relative scrollbar-hide">
      <div className="w-full max-w-page mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex flex-col gap-6 pb-32">
        {content}
      </div>
    </div>
  );
};

export default Medications;
