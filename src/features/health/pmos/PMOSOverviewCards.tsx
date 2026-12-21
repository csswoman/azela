'use client';
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { useAppStore } from '@/stores/appStore';
import { supabase } from '@/lib/supabase';
import type { PMOSOverviewData } from '@/hooks/usePMOSOverview';
import type { InsightTone } from '@/lib/pmos/insights';
import { insightsFromOverview } from '@/lib/pmos/overviewInsights';
import { ovulationHistory, periodGap, progesteroneOf, type OvulationStatus } from '@/lib/pmos/cycleStatus';
import {
  insightSourceMeta,
  readDiscoveryStates,
  updateDiscoveryState,
  type DiscoveryStateMap,
} from '@/lib/pmos/discoveryActions';
import {
  longCycleCorrectionNote,
  longCycleDoctorQuestion,
  readLongCycleConfirmations,
  saveLongCycleConfirmation,
  type LongCycleConfirmation,
} from '@/lib/pmos/longCycleCheckIn';
import { cycleHealthFlags } from '@/lib/cycle/cycleAnalysis';
import {
  groupScreeningPlan,
  screeningInputFromOverview,
  screeningPlan,
  type ScreeningItem,
  type ScreeningKey,
  type ScreeningOverride,
} from '@/lib/pmos/screening';
import { readScreeningOverrides, saveScreeningOverride } from '@/lib/pmos/screeningOverrides';
import type { LabMarker } from '@/lib/pmos/metrics';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { daysBetweenISO as daysBetween, parseLocalDate } from '@/lib/cycle/cycleEngine';
import { groupMealGlucose, hasEnoughMealData, hasEnoughTrendData, SPIKE_THRESHOLD_MG_DL, summarizeMealGlucoseTrends } from '@/lib/pmos/mealGlucose';
import { MealGlucoseTrendsList } from '@/features/health/components/PostMealGlucoseTrends';
import { LinkArrow, Panel, Progress, fmtShort, whiteBtn, type Lang, type PanelDisclosure } from './ui';

/** Where "Registrar" sends you: a lab marker, or the blood pressure form. */
export type LabsTarget = LabMarker | 'bp';

/* ---------------- Is my treatment working? ---------------- */

const TONE: Record<InsightTone, { box: string; icon: string }> = {
  positive: { box: 'bg-verde-soft', icon: 'text-verde-ink' },
  neutral: { box: 'bg-secondary', icon: 'text-vino' },
  attention: { box: 'bg-durazno-soft', icon: 'text-durazno-ink' },
};

/** Minimum data before the first links can show (matches the thresholds in lib/pmos/insights). */
const NEED = { cycles: 3, glucose: 4, days: 21 };

export const InsightsCard: React.FC<{ lang: Lang; data: PMOSOverviewData; disclosure?: PanelDisclosure }> = ({ lang, data, disclosure }) => {
  const es = lang === 'es';
  const userId = useAppStore((s) => s.user?.id ?? null);
  const { hideNumbers } = useDisplayPrefs();
  const insights = useMemo(() => insightsFromOverview(data, hideNumbers), [data, hideNumbers]);
  const [states, setStates] = useState<DiscoveryStateMap>({});
  const [showDismissed, setShowDismissed] = useState(false);
  const [noteOpenId, setNoteOpenId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [questionSent, setQuestionSent] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setStates(readDiscoveryStates(userId));
  }, [userId]);

  const cycles = Math.max(0, new Set(data.periodStarts).size - 1);
  const logged = new Set(data.dailyLogs.map((d) => d.date)).size;
  const rows = [
    { icon: 'calendar_month', label: es ? 'Ciclos registrados' : 'Logged cycles', value: cycles, max: NEED.cycles },
    { icon: 'glucose', label: es ? 'Glucosa en ayunas' : 'Fasting glucose', value: data.fastingGlucose.length, max: NEED.glucose },
    { icon: 'edit_note', label: es ? 'Días con registro diario' : 'Days with a daily log', value: logged, max: NEED.days },
  ];

  const visibleInsights = insights.filter((i) => (showDismissed ? !!states[i.id]?.dismissed : !states[i.id]?.dismissed));
  const dismissedCount = insights.filter((i) => !!states[i.id]?.dismissed).length;

  const toggleSave = (id: string) => {
    setStates(updateDiscoveryState(userId, id, { saved: !states[id]?.saved }));
  };
  const toggleDismiss = (id: string) => {
    setStates(updateDiscoveryState(userId, id, { dismissed: !states[id]?.dismissed }));
  };
  const saveNote = (id: string) => {
    setStates(updateDiscoveryState(userId, id, { contextNote: noteDraft.trim() || undefined }));
    setNoteOpenId(null);
    setNoteDraft('');
  };
  const sendQuestion = async (id: string, text: string) => {
    if (!userId || questionSent[id]) return;
    const question = es
      ? `Sobre esta observación de mis registros: "${text}" ¿Qué conviene revisar en consulta?`
      : `About this observation from my logs: "${text}" What should we review at my visit?`;
    const { error } = await supabase.from('doctor_questions').insert({ user_id: userId, question: question.slice(0, 500) });
    if (!error) {
      setQuestionSent((prev) => ({ ...prev, [id]: true }));
      window.dispatchEvent(new Event('doctor-questions:changed'));
    }
  };

  const insightSummary = insights.length > 0
    ? (es ? `${insights.length - dismissedCount} ${insights.length - dismissedCount === 1 ? 'descubrimiento' : 'descubrimientos'}` : `${insights.length - dismissedCount} ${insights.length - dismissedCount === 1 ? 'discovery' : 'discoveries'}`)
    : (es ? 'Faltan datos' : 'Needs data');

  return (
    <Panel icon="trending_up" title={es ? 'Lo que he descubierto' : 'What I have discovered'}
      disclosure={disclosure ? { ...disclosure, summary: disclosure.summary ?? insightSummary } : undefined}
      subtitle={es ? 'Patrones recurrentes, cambios recientes y coincidencias de tus propios registros. Sin diagnóstico ni causalidad.' : 'Recurring patterns, recent changes, and overlaps from your own logs. No diagnosis or causality.'}>
      {insights.length === 0 ? (
        <div className="flex flex-col gap-4">
          <p className="text-sm font-semibold text-foreground">{es ? 'Para empezar a ver relaciones te falta:' : 'To start seeing links you need:'}</p>
          <ul className="flex flex-col gap-4">
            {rows.map((r) => {
              const done = r.value >= r.max;
              return (
                <li key={r.label} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5">
                  <Icon name={done ? 'check_circle' : r.icon} size={22} className={`row-span-2 ${done ? 'text-verde' : 'text-muted-foreground'}`} />
                  <span className="text-sm text-foreground">{r.label}</span>
                  <span className="row-span-2 text-sm font-semibold text-foreground tabular-nums">{Math.min(r.value, r.max)} {es ? 'de' : 'of'} {r.max}</span>
                  <Progress value={r.value} max={r.max} className={done ? 'bg-verde' : 'bg-primary'} label={r.label} />
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {dismissedCount > 0 && (
            <button
              type="button"
              onClick={() => setShowDismissed((v) => !v)}
              className="self-start text-xs font-semibold text-vino hover:underline cursor-pointer"
            >
              {showDismissed
                ? (es ? 'Ver descubrimientos activos' : 'Show active discoveries')
                : (es ? `Ver descartados (${dismissedCount})` : `Show dismissed (${dismissedCount})`)}
            </button>
          )}
          <ul className="flex flex-col gap-3">
            {visibleInsights.map((i) => {
              const st = states[i.id] ?? {};
              const meta = insightSourceMeta(i.id, lang);
              const qSent = !!questionSent[i.id];
              return (
                <li key={i.id} className={`flex flex-col gap-2.5 rounded-2xl p-4 ${TONE[i.tone].box}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-card/80 text-foreground">
                      {meta.category}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {es ? `Origen: ${meta.source} · ${logged} d registrados` : `Source: ${meta.source} · ${logged} d logged`}
                    </span>
                  </div>
                  <div className="flex gap-3">
                    <Icon name={i.icon} size={20} className={`mt-0.5 shrink-0 ${TONE[i.tone].icon}`} />
                    <p className="text-sm text-foreground leading-relaxed">{i[lang]}</p>
                  </div>
                  <p className="text-xs text-muted-foreground">{meta.limit}</p>
                  {st.contextNote && (
                    <p className="rounded-xl bg-card/80 px-3 py-2 text-xs text-foreground">
                      <strong>{es ? 'Contexto: ' : 'Context: '}</strong>{st.contextNote}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <button type="button" onClick={() => toggleSave(i.id)}
                      className={`inline-flex min-h-8 items-center gap-1 rounded-full px-3 text-xs font-semibold cursor-pointer ${st.saved ? 'bg-primary text-primary-foreground' : 'bg-card text-foreground hover:bg-rosa-soft hover:text-vino'}`}>
                      <Icon name={st.saved ? 'bookmark' : 'bookmark_border'} size={14} />
                      {st.saved ? (es ? 'Guardada' : 'Saved') : (es ? 'Guardar' : 'Save')}
                    </button>
                    <button type="button" onClick={() => toggleDismiss(i.id)}
                      className="inline-flex min-h-8 items-center gap-1 rounded-full bg-card px-3 text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer">
                      <Icon name={st.dismissed ? 'undo' : 'close'} size={14} />
                      {st.dismissed ? (es ? 'Restaurar' : 'Restore') : (es ? 'Descartar' : 'Dismiss')}
                    </button>
                    <button type="button" onClick={() => { setNoteOpenId(noteOpenId === i.id ? null : i.id); setNoteDraft(st.contextNote ?? ''); }}
                      className="inline-flex min-h-8 items-center gap-1 rounded-full bg-card px-3 text-xs font-semibold text-foreground hover:text-vino cursor-pointer">
                      <Icon name="note_add" size={14} />
                      {es ? 'Contexto' : 'Context'}
                    </button>
                    <Link href={i.id.startsWith('cycle-') ? '/period-history' : '/log'}
                      className="inline-flex min-h-8 items-center gap-1 rounded-full bg-card px-3 text-xs font-semibold text-foreground hover:text-vino">
                      {es ? 'Corregir' : 'Edit'}
                    </Link>
                    <Link href="/tracking"
                      className="inline-flex min-h-8 items-center gap-1 rounded-full bg-card px-3 text-xs font-semibold text-foreground hover:text-vino">
                      {es ? 'Seguimiento' : 'Track'}
                    </Link>
                    <button type="button" disabled={qSent} onClick={() => void sendQuestion(i.id, i[lang])}
                      className={`inline-flex min-h-8 items-center gap-1 rounded-full px-3 text-xs font-semibold cursor-pointer ${qSent ? 'bg-verde-soft text-verde-ink cursor-default' : 'bg-card text-vino hover:bg-rosa-soft'}`}>
                      <Icon name={qSent ? 'check' : 'help_outline'} size={14} />
                      {qSent ? (es ? 'En consulta' : 'Added to visit') : (es ? 'Pregunta' : 'Question')}
                    </button>
                  </div>
                  {noteOpenId === i.id && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <input
                        type="text"
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                        maxLength={280}
                        placeholder={es ? 'Ej. semana de viaje o estrés…' : 'e.g. travel or stressful week…'}
                        className="flex-1 min-h-9 rounded-full bg-card border border-border px-3.5 text-xs text-foreground outline-none focus:border-rosa"
                      />
                      <button type="button" onClick={() => saveNote(i.id)}
                        className="inline-flex min-h-9 items-center justify-center rounded-full bg-primary text-primary-foreground px-4 text-xs font-semibold cursor-pointer">
                        {es ? 'Guardar nota' : 'Save note'}
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <p className="text-sm text-muted-foreground text-pretty">
        {es
          ? 'Son observaciones de tus propios datos y no prueban causa y efecto. Llévalas a tu consulta para decidir juntas.'
          : 'These are observations from your own data and do not prove cause and effect. Bring them to your appointment to decide together.'}
      </p>
    </Panel>
  );
};

/* ---------------- Cycle status and ovulation ---------------- */

const OV_STYLE: Record<OvulationStatus, { cls: string; es: string; en: string }> = {
  confirmed: { cls: 'bg-verde-soft text-verde-ink', es: 'Compatible', en: 'Compatible' },
  possible: { cls: 'bg-durazno-soft text-durazno-ink', es: 'Posible (LH)', en: 'Possible (LH)' },
  not_detected: { cls: 'bg-durazno-soft text-durazno-ink', es: 'No detectada', en: 'Not detected' },
  in_progress: { cls: 'bg-secondary text-muted-foreground', es: 'En curso', en: 'In progress' },
  no_data: { cls: 'bg-secondary text-muted-foreground', es: 'Sin datos', en: 'No data' },
};

export const CycleStatusCard: React.FC<{ lang: Lang; data: PMOSOverviewData; disclosure?: PanelDisclosure }> = ({ lang, data, disclosure }) => {
  const es = lang === 'es';
  const userId = useAppStore((s) => s.user?.id ?? null);
  const gap = periodGap(data.periodStarts, data.today, data.pregnancies, { gapsExpected: data.gapsExpected });
  const [confirmations, setConfirmations] = useState<LongCycleConfirmation[]>([]);
  const [showForgotNote, setShowForgotNote] = useState(false);
  const [savingQuestion, setSavingQuestion] = useState(false);
  const [savedQuestion, setSavedQuestion] = useState(false);

  useEffect(() => {
    setConfirmations(readLongCycleConfirmations(userId));
  }, [userId]);

  const latestConfirmation = gap
    ? confirmations.find((c) => c.cycleStart === gap.lastStart) ?? null
    : null;

  const confirmNotYet = () => {
    if (!gap) return;
    const next = saveLongCycleConfirmation(userId, {
      date: data.today,
      kind: 'not_yet',
      cycleStart: gap.lastStart,
      daysWithoutPeriod: gap.days,
    });
    setConfirmations(next);
  };

  const saveGapQuestion = async () => {
    if (!gap || !userId || savedQuestion || savingQuestion) return;
    setSavingQuestion(true);
    try {
      const q = longCycleDoctorQuestion(gap.days, gap.lastStart, lang);
      const { error } = await supabase.from('doctor_questions').insert({ user_id: userId, question: q });
      if (!error) {
        setSavedQuestion(true);
        window.dispatchEvent(new Event('doctor-questions:changed'));
      }
    } finally {
      setSavingQuestion(false);
    }
  };
  const history = useMemo(() => ovulationHistory(data.periodStarts, data.signs, data.today, 6, progesteroneOf(data.labs)), [data]);
  const bleedingFlags = useMemo(
    () => cycleHealthFlags(data.periodRuns, parseLocalDate(data.today), data.signs, data.pregnancies).filter((f) => f === 'heavyBleeding' || f === 'heavyAfterGap'),
    [data],
  );
  const confirmed = history.filter((h) => h.end && h.status === 'confirmed').length;
  const finished = history.filter((h) => h.end && h.status !== 'no_data').length;
  const lengths = history.map((h) => h.length ?? daysBetween(h.start, data.today));
  const scale = Math.max(45, ...lengths);

  const warning = !gap || gap.expected || gap.level === 'ok' ? null : {
    long: es ? 'Tu ciclo ya es más largo de 35 días. Es común con SOMP; si buscas embarazo o no es tu patrón habitual, coméntalo.' : 'Your cycle is now longer than 35 days. Common with PMOS; mention it if you are trying to conceive or it is unusual for you.',
    very_long: es ? 'Más de 60 días sin regla. Considera una prueba de embarazo si aplica y anota cualquier manchado.' : 'More than 60 days without a period. Consider a pregnancy test if it applies and log any spotting.',
    alert: es
      ? 'Más de 90 días sin regla. Con SOMP, pasar mucho tiempo sin sangrar puede engrosar el endometrio. Pide una consulta: tu médica puede indicarte cómo provocar una regla o proteger el endometrio.'
      : 'More than 90 days without a period. With PMOS, long gaps without bleeding can thicken the uterine lining. Book an appointment: your doctor can induce a bleed or protect the lining.',
  }[gap.level];
  const expectedNote = gap?.expected ? (data.hormonal
    ? (es ? 'Con anticonceptivo hormonal es normal que el sangrado cambie o desaparezca, así que no se marca como retraso. El sangrado de la semana de descanso no es una regla natural.'
        : 'On hormonal contraception bleeding often changes or stops, so this is not flagged as late. The break-week bleed is not a natural period.')
    : (es ? 'Por lo que nos contaste en tu perfil, pasar meses sin regla puede ser esperable, así que no se marca como retraso.'
        : 'From what you told us in your profile, months without a period can be expected, so this is not flagged as late.')) : null;

  const subtitle = data.hormonal
    ? (es ? 'Con anticonceptivo hormonal no se sigue la ovulación' : 'Ovulation is not tracked on hormonal contraception')
    : finished > 0
      ? (es ? `${confirmed} de ${finished} ciclos con señales compatibles de ovulación` : `${confirmed} of ${finished} cycles with ovulation-compatible signals`)
      : (es ? 'Señales compatibles por cada ciclo' : 'Compatible signals per cycle');

  const cycleSummary = gap ? (es ? `${gap.days} días` : `${gap.days} days`) : undefined;

  return (
    <Panel icon="calendar_month" title={es ? 'Tu ciclo y ovulación' : 'Your cycle and ovulation'} subtitle={subtitle}
      disclosure={disclosure ? { ...disclosure, summary: disclosure.summary ?? cycleSummary } : undefined}>
      {!gap && <p className="text-sm text-muted-foreground">{es ? 'Registra el inicio de tu regla para ver tus ciclos.' : 'Log your period start to see your cycles.'}</p>}
      {warning && (
        <p className={`text-sm text-foreground rounded-2xl p-4 ${gap?.level === 'alert' ? 'bg-destructive/10' : 'bg-durazno-soft'}`}>{warning}</p>
      )}
      {gap && !gap.expected && gap.level !== 'ok' && (
        <div className="rounded-2xl bg-secondary p-4 flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <h3 className="text-sm font-semibold text-foreground">
              {es ? '¿Qué ha pasado con este ciclo?' : 'What happened with this cycle?'}
            </h3>
            <p className="text-xs text-muted-foreground">
              {es
                ? 'Confirma tu estado sin crear una menstruación, o corrige fechas si olvidaste registrar una.'
                : 'Confirm your status without creating a period entry, or correct dates if you forgot to log one.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={confirmNotYet}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-card border border-border px-4 text-xs font-semibold text-foreground hover:bg-rosa-soft hover:text-vino transition-colors cursor-pointer"
            >
              <Icon name="schedule" size={16} />
              {es ? 'Todavía no ha llegado' : 'Not here yet'}
            </button>
            <button
              type="button"
              onClick={() => setShowForgotNote((v) => !v)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-card border border-border px-4 text-xs font-semibold text-foreground hover:bg-rosa-soft hover:text-vino transition-colors cursor-pointer"
            >
              <Icon name="edit_calendar" size={16} />
              {es ? 'Olvidé registrarla' : 'I forgot to log it'}
            </button>
            <Link
              href="/log?tab=symptoms"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-card border border-border px-4 text-xs font-semibold text-foreground hover:bg-rosa-soft hover:text-vino transition-colors"
            >
              <Icon name="water_drop" size={16} />
              {es ? 'Registrar manchado' : 'Log spotting'}
            </Link>
            <Link
              href="/log?tab=symptoms"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-card border border-border px-4 text-xs font-semibold text-foreground hover:bg-rosa-soft hover:text-vino transition-colors"
            >
              <Icon name="fact_check" size={16} />
              {es ? 'Revisar síntomas' : 'Review symptoms'}
            </Link>
            <button
              type="button"
              onClick={() => void saveGapQuestion()}
              disabled={savedQuestion || savingQuestion}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-colors cursor-pointer ${
                savedQuestion
                  ? 'bg-verde-soft text-verde-ink cursor-default'
                  : 'bg-rosa-soft text-vino hover:opacity-90'
              }`}
            >
              <Icon name={savedQuestion ? 'check' : 'help_outline'} size={16} />
              {savedQuestion
                ? (es ? 'Pregunta guardada' : 'Question saved')
                : savingQuestion
                  ? (es ? 'Guardando…' : 'Saving…')
                  : (es ? 'Pregunta para consulta' : 'Question for visit')}
            </button>
          </div>
          {latestConfirmation && (
            <p className="text-xs text-muted-foreground">
              {es
                ? `Última confirmación el ${fmtShort(latestConfirmation.date, lang)}: todavía no había llegado (día ${latestConfirmation.daysWithoutPeriod}). No se creó ninguna menstruación.`
                : `Last confirmation on ${fmtShort(latestConfirmation.date, lang)}: it had not arrived yet (day ${latestConfirmation.daysWithoutPeriod}). No period entry was created.`}
            </p>
          )}
          {showForgotNote && (
            <div className="rounded-xl bg-card border border-border p-3 flex flex-col gap-2">
              <p className="text-xs text-foreground leading-relaxed">{longCycleCorrectionNote(lang)}</p>
              <Link href="/period-history" className="text-xs font-semibold text-vino hover:underline self-start">
                <LinkArrow>{es ? 'Abrir historial de reglas para corregir' : 'Open period history to edit'}</LinkArrow>
              </Link>
            </div>
          )}
        </div>
      )}
      {expectedNote && <p className="text-sm text-muted-foreground rounded-2xl bg-secondary p-4">{expectedNote}</p>}
      {bleedingFlags.length > 0 && (
        <div className="rounded-2xl bg-durazno-soft p-4 flex flex-col gap-1.5">
          <h3 className="text-sm font-semibold text-foreground">{es ? 'Sangrado abundante' : 'Heavy bleeding'}</h3>
          {bleedingFlags.includes('heavyBleeding') && (
            <p className="text-sm text-foreground/90">{es
              ? 'En una de tus últimas reglas anotaste 2 o más días de sangrado muy abundante (o abundante con coágulos). Conviene comentarlo y revisar tu hierro.'
              : 'In one of your recent periods you logged 2 or more days of very heavy bleeding (or heavy with clots). Worth mentioning, and worth checking your iron.'}</p>
          )}
          {bleedingFlags.includes('heavyAfterGap') && (
            <p className="text-sm text-foreground/90">{es
              ? 'Tuviste una regla abundante después de 90 días o más sin sangrado. Conviene comentarlo en consulta.'
              : 'You had a heavy period after 90 days or more without bleeding. Worth mentioning at your appointment.'}</p>
          )}
        </div>
      )}
      {!data.hormonal && history.length > 0 && (
        <>
          <ul className="flex flex-col divide-y divide-border">
            {history.map((h, i) => {
              const len = lengths[i];
              const current = !h.end;
              const bar = current ? 'bg-primary' : len > 35 || len < 21 ? 'bg-durazno' : 'bg-verde';
              return (
                <li key={h.start} className="grid grid-cols-[6.5rem_minmax(0,1fr)_4.5rem_auto] sm:grid-cols-[7.5rem_minmax(0,1fr)_5rem_auto] items-center gap-3 py-3">
                  <span className="text-sm sm:text-base font-semibold text-foreground">{fmtShort(h.start, lang)}</span>
                  <span className="h-2 rounded-full bg-secondary overflow-hidden" aria-hidden="true">
                    <span className={`block h-full rounded-full ${bar}`} style={{ width: `${Math.min(100, (len / scale) * 100)}%` }} />
                  </span>
                  <span className="text-sm text-muted-foreground tabular-nums leading-tight">
                    {current ? <>{len} d ·<br />{es ? 'actual' : 'current'}</> : `${len} ${es ? 'días' : 'days'}`}
                  </span>
                  <span className="flex flex-col items-end gap-0.5">
                    <span className={`text-sm font-semibold rounded-full px-3 py-1.5 whitespace-nowrap ${OV_STYLE[h.status].cls}`}>
                      {h.status === 'confirmed'
                        ? (h.confirmedBy === 'progesterone'
                          ? (es ? 'Respaldada (progesterona)' : 'Supported (progesterone)')
                          : (es ? 'Compatible (temp. basal)' : 'Compatible (BBT)'))
                        : OV_STYLE[h.status][lang]}
                      {h.ovulationDate ? ` · ${fmtShort(h.ovulationDate, lang, false)}` : ''}
                    </span>
                    {h.lhUnreliable && <span className="text-xs text-muted-foreground">{es ? 'LH positiva varios días: no cuenta' : 'LH positive many days: not counted'}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="flex items-start gap-3 rounded-2xl bg-secondary p-4">
            <Icon name="info" size={20} className="mt-0.5 shrink-0 text-muted-foreground" />
            <p className="text-sm text-muted-foreground text-pretty">
              {es
                ? 'Un cambio sostenido de temperatura basal es compatible con una posible ovulación, pero por sí solo no la confirma. Una progesterona de 3 ng/mL o más en la segunda mitad del ciclo aporta respaldo de laboratorio. Un LH positivo solo no basta en SOMP. '
                : 'A sustained basal temperature shift is compatible with possible ovulation, but does not confirm it on its own. A progesterone of 3 ng/mL or more in the second half of the cycle provides lab support. A positive LH alone is not enough with PMOS. '}
              <Link href="/log?tab=body" className="font-semibold text-vino hover:underline"><LinkArrow>{es ? 'Registra temperatura y LH' : 'Log temperature and LH'}</LinkArrow></Link>
            </p>
          </div>
        </>
      )}
    </Panel>
  );
};

/* ---------------- Recommended check-ups ---------------- */

const SCREEN_TEXT: Record<ScreeningKey, { es: string; en: string; whyEs: string; whyEn: string; target: LabsTarget }> = {
  glucose: { es: 'Glucosa o HbA1c', en: 'Glucose or HbA1c', target: 'hba1c',
    whyEs: 'Cada 1 a 3 años según tu riesgo.', whyEn: 'Every 1 to 3 years depending on risk.' },
  lipids: { es: 'Perfil lipídico', en: 'Lipid profile', target: 'total_cholesterol',
    whyEs: 'Al diagnóstico y luego según tu riesgo cardiovascular.', whyEn: 'At diagnosis and then according to cardiovascular risk.' },
  blood_pressure: { es: 'Presión arterial', en: 'Blood pressure', target: 'bp',
    whyEs: 'Al menos una vez al año.', whyEn: 'At least once a year.' },
  vitamin_b12: { es: 'Vitamina B12', en: 'Vitamin B12', target: 'vitamin_b12',
    whyEs: 'Porque tomas metformina, que puede bajarla con el tiempo.', whyEn: 'Because you take metformin, which can lower it over time.' },
};

export const ScreeningCard: React.FC<{ lang: Lang; data: PMOSOverviewData; onOpenLabs: (target?: LabsTarget) => void; disclosure?: PanelDisclosure }> = ({ lang, data, onOpenLabs, disclosure }) => {
  const es = lang === 'es';
  const userId = useAppStore((s) => s.user?.id ?? null);
  const [overrides, setOverrides] = useState<Partial<Record<ScreeningKey, ScreeningOverride>>>({});
  const [editingKey, setEditingKey] = useState<ScreeningKey | null>(null);
  const [draftDate, setDraftDate] = useState('');
  const [draftExtDate, setDraftExtDate] = useState('');
  const [draftPending, setDraftPending] = useState(false);

  useEffect(() => {
    setOverrides(readScreeningOverrides(userId));
  }, [userId]);

  const openEditor = (p: ScreeningItem) => {
    if (editingKey === p.key) {
      setEditingKey(null);
      return;
    }
    const ov = overrides[p.key];
    setDraftDate(ov?.agreedDueDate ?? p.due ?? '');
    setDraftExtDate(ov?.externalCompletedDate ?? '');
    setDraftPending(!!ov?.pendingReview);
    setEditingKey(p.key);
  };

  const savePlanEdit = (key: ScreeningKey) => {
    const agreedDueDate = draftDate.trim() || null;
    const externalCompletedDate = draftExtDate.trim() || null;
    const summaryParts = [
      agreedDueDate ? (es ? `Fecha acordada: ${agreedDueDate}` : `Agreed date: ${agreedDueDate}`) : null,
      externalCompletedDate ? (es ? `Examen externo: ${externalCompletedDate}` : `External exam: ${externalCompletedDate}`) : null,
      draftPending ? (es ? 'Revisión pendiente' : 'Pending review') : null,
    ].filter(Boolean);
    const next = saveScreeningOverride(
      userId,
      key,
      {
        agreedDueDate,
        source: agreedDueDate ? 'clinician' : 'guideline',
        externalCompletedDate,
        pendingReview: draftPending,
      },
      {
        date: data.today,
        field: 'schedule',
        summary: summaryParts.length > 0 ? summaryParts.join(' · ') : (es ? 'Vuelta a guía estándar' : 'Reset to guideline'),
      },
    );
    setOverrides(next);
    setEditingKey(null);
  };

  const plan = screeningPlan({ ...screeningInputFromOverview(data), overrides }, data.today);
  const groups = groupScreeningPlan(plan);
  const glucoseWhy = (p: (typeof plan)[number]) => {
    if (p.key !== 'glucose') return null;
    if (p.preferOgtt) return es
      ? 'Cada año, idealmente con curva de tolerancia: tu registro muestra factores de riesgo. Solo cuentan resultados de laboratorio.'
      : 'Every year, ideally a glucose tolerance test: your log shows risk factors. Only lab results count.';
    if (p.riskFactors?.length === 0) return es
      ? 'Cada 3 años: no vemos factores de riesgo en tu registro. Solo cuentan resultados de laboratorio.'
      : 'Every 3 years: no risk factors in your log. Only lab results count.';
    return es
      ? 'Cada año hasta que registres tu altura y peso (con ellos puede espaciarse). Solo cuentan resultados de laboratorio.'
      : 'Every year until you log your height and weight (then it may be spaced out). Only lab results count.';
  };

  const overdueText = (days: number) => {
    if (days <= 0) return es ? 'Vence hoy' : 'Due today';
    return es
      ? `Vencida hace ${days} ${days === 1 ? 'día' : 'días'}`
      : `Overdue by ${days} ${days === 1 ? 'day' : 'days'}`;
  };
  const soonText = (days: number) => {
    if (days <= 0) return es ? 'Vence hoy' : 'Due today';
    if (days === 1) return es ? 'Próximo mañana' : 'Due tomorrow';
    return es ? `Próximo en ${days} días` : `Due in ${days} days`;
  };

  const countsParts = [
    groups.due.length > 0 && (es ? `${groups.due.length} ${groups.due.length === 1 ? 'vencido' : 'vencidos'}` : `${groups.due.length} overdue`),
    groups.awaitingResult.length > 0 && (es ? `${groups.awaitingResult.length} esperando resultado` : `${groups.awaitingResult.length} awaiting result`),
    groups.never.length > 0 && (es ? `${groups.never.length} sin registro` : `${groups.never.length} not logged`),
    groups.soon.length > 0 && (es ? `${groups.soon.length} ${groups.soon.length === 1 ? 'próximo' : 'próximos'}` : `${groups.soon.length} upcoming`),
    groups.ok.length > 0 && (es ? `${groups.ok.length} al día` : `${groups.ok.length} up to date`),
  ].filter(Boolean).join(' · ');

  const summaryBadge = groups.due.length > 0
    ? (es ? `${groups.due.length} ${groups.due.length === 1 ? 'vencido' : 'vencidos'}` : `${groups.due.length} overdue`)
    : groups.awaitingResult.length > 0
      ? (es ? `${groups.awaitingResult.length} sin resultado` : `${groups.awaitingResult.length} awaiting`)
      : groups.soon.length > 0
        ? (es ? `${groups.soon.length} ${groups.soon.length === 1 ? 'próximo' : 'próximos'}` : `${groups.soon.length} upcoming`)
        : groups.never.length > 0
          ? (es ? `${groups.never.length} sin registro` : `${groups.never.length} not logged`)
          : (es ? 'Al día' : 'Up to date');

  const renderItem = (p: ScreeningItem) => {
    const txt = SCREEN_TEXT[p.key];
    const isEditing = editingKey === p.key;
    const history = p.history ?? [];
    return (
      <li key={p.key} className="flex flex-col gap-3 rounded-2xl bg-secondary p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-base font-semibold text-foreground">{txt[lang]}</p>
              {p.status === 'due' && (
                <span className="text-xs font-semibold rounded-full px-2.5 py-0.5 bg-durazno-soft text-durazno-ink">
                  {overdueText(p.overdueDays ?? 0)}
                </span>
              )}
              {p.status === 'awaiting_result' && (
                <span className="text-xs font-semibold rounded-full px-2.5 py-0.5 bg-rosa-soft text-vino">
                  {es ? 'Realizado · esperando resultado' : 'Done · awaiting result'}
                </span>
              )}
              {p.status === 'never' && (
                <span className="text-xs font-semibold rounded-full px-2.5 py-0.5 bg-card text-muted-foreground">
                  {es ? 'Sin registro' : 'Not logged'}
                </span>
              )}
              {p.status === 'soon' && (
                <span className="text-xs font-semibold rounded-full px-2.5 py-0.5 bg-rosa-soft text-vino">
                  {soonText(p.daysUntilDue ?? 0)}
                </span>
              )}
              {p.agreedDateUsed && (
                <span className="text-xs font-semibold rounded-full px-2.5 py-0.5 bg-card border border-border text-foreground">
                  {es ? 'Fecha acordada' : 'Agreed date'}
                </span>
              )}
              {p.pendingReview && (
                <span className="text-xs font-semibold rounded-full px-2.5 py-0.5 bg-durazno-soft text-durazno-ink">
                  {es ? 'Revisión pendiente' : 'Pending review'}
                </span>
              )}
            </div>
            <p className="text-sm text-muted-foreground text-pretty">{glucoseWhy(p) ?? (es ? txt.whyEs : txt.whyEn)}</p>
            {(p.last || p.externalCompletedDate || p.due) && (
              <p className="text-xs text-muted-foreground">
                {[
                  p.last ? (es ? `Último: ${fmtShort(p.last, lang)}` : `Last: ${fmtShort(p.last, lang)}`) : null,
                  p.externalCompletedDate ? (es ? `Examen externo: ${fmtShort(p.externalCompletedDate, lang)} (sin resultado aún)` : `External exam: ${fmtShort(p.externalCompletedDate, lang)} (no result yet)`) : null,
                  p.due ? (es ? `${p.agreedDateUsed ? 'Acordado' : 'Sugerido'}: ${fmtShort(p.due, lang)}` : `${p.agreedDateUsed ? 'Agreed' : 'Suggested'}: ${fmtShort(p.due, lang)}`) : null,
                ].filter(Boolean).join(' · ')}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-center shrink-0">
            {p.status === 'ok' ? (
              <span className="text-sm font-semibold rounded-full px-3 py-1.5 bg-verde-soft text-verde-ink">
                {es ? 'Al día · próximo ' : 'Up to date · next '}{fmtShort(p.due!, lang)}
              </span>
            ) : (
              <button type="button" onClick={() => onOpenLabs(txt.target)} className={`${whiteBtn} min-h-11 px-4`}>
                <Icon name="check" size={16} /> {p.status === 'awaiting_result' ? (es ? 'Añadir resultado' : 'Add result') : (es ? 'Marcar como realizada' : 'Mark as done')}
              </button>
            )}
            <button
              type="button"
              onClick={() => openEditor(p)}
              className="inline-flex min-h-10 items-center gap-1 rounded-full px-3 text-xs font-semibold text-vino hover:bg-card transition-colors cursor-pointer"
            >
              <Icon name="edit" size={14} />
              {es ? 'Acordar' : 'Plan'}
            </button>
          </div>
        </div>
        {isEditing && (
          <div className="rounded-xl bg-card border border-border p-3.5 flex flex-col gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                {es ? 'Próxima fecha acordada con tu médica' : 'Next date agreed with your clinician'}
                <input
                  type="date"
                  value={draftDate}
                  onChange={(e) => setDraftDate(e.target.value)}
                  className="min-h-10 rounded-xl bg-muted border border-border px-3 text-sm text-foreground"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
                {es ? 'Examen externo realizado (sin resultado aún)' : 'External exam done (result not available yet)'}
                <input
                  type="date"
                  value={draftExtDate}
                  max={data.today}
                  onChange={(e) => setDraftExtDate(e.target.value)}
                  className="min-h-10 rounded-xl bg-muted border border-border px-3 text-sm text-foreground"
                />
              </label>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-foreground cursor-pointer">
              <input type="checkbox" checked={draftPending} onChange={(e) => setDraftPending(e.target.checked)} className="size-4 accent-primary" />
              {es ? 'Marcar como pendiente de revisión profesional' : 'Flag as pending clinician review'}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => savePlanEdit(p.key)} className="inline-flex min-h-9 items-center px-4 rounded-full bg-primary text-primary-foreground text-xs font-semibold cursor-pointer">
                {es ? 'Guardar cambio' : 'Save change'}
              </button>
              <button type="button" onClick={() => setEditingKey(null)} className="inline-flex min-h-9 items-center px-3 rounded-full bg-muted text-foreground text-xs font-semibold cursor-pointer">
                {es ? 'Cancelar' : 'Cancel'}
              </button>
            </div>
            {history.length > 0 && (
              <div className="border-t border-border pt-2 flex flex-col gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {es ? 'Historial de cambios' : 'Change history'}
                </span>
                <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
                  {history.slice(0, 4).map((ev, idx) => (
                    <li key={`${ev.date}-${idx}`}>{fmtShort(ev.date, lang)} — {ev.summary}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </li>
    );
  };

  const actionNeeded = [...groups.due, ...groups.awaitingResult, ...groups.never];

  return (
    <Panel icon="science" title={es ? 'Controles acordados y pendientes' : 'Agreed and pending check-ups'}
      disclosure={disclosure ? { ...disclosure, summary: disclosure.summary ?? summaryBadge } : undefined}
      subtitle={es ? 'Prioriza las fechas acordadas con tu médica; sin fecha acordada, usa la guía internacional de SOMP de 2023.' : 'Prioritizes dates agreed with your clinician; otherwise uses the 2023 international PMOS guideline.'}>
      {countsParts && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-foreground">{countsParts}</p>
          <Link href="/visit" className="text-xs font-semibold text-vino hover:underline">
            <LinkArrow>{es ? 'Conectar con citas y PDF' : 'Link with visit & PDF'}</LinkArrow>
          </Link>
        </div>
      )}
      {actionNeeded.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {es ? 'Por revisar ahora' : 'Action needed'}
          </h3>
          <ul className="flex flex-col gap-3">{actionNeeded.map(renderItem)}</ul>
        </div>
      )}
      {groups.soon.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {es ? 'Próximos en 30 días' : 'Coming up in 30 days'}
          </h3>
          <ul className="flex flex-col gap-3">{groups.soon.map(renderItem)}</ul>
        </div>
      )}
      {groups.ok.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {es ? 'Al día' : 'Up to date'}
          </h3>
          <ul className="flex flex-col gap-3">{groups.ok.map(renderItem)}</ul>
        </div>
      )}
    </Panel>
  );
};

/* ---------------- Meals that raise glucose the most ---------------- */
export const MealGlucoseCard: React.FC<{ lang: Lang; data: PMOSOverviewData; disclosure?: PanelDisclosure }> = ({ lang, data, disclosure }) => {
  const groups = useMemo(() => groupMealGlucose(data.mealReadings ?? []), [data]);
  const trends = useMemo(() => summarizeMealGlucoseTrends(data.mealReadings ?? [], data.today), [data.mealReadings, data.today]);
  const showGroups = hasEnoughMealData(groups);
  const showTrends = hasEnoughTrendData(trends);
  if (!showGroups && !showTrends) return null;
  const es = lang === 'es';
  const summary = showTrends && trends.overall
    ? (es ? `${Math.round(trends.overall.currentAvg)} mg/dL esta sem.` : `${Math.round(trends.overall.currentAvg)} mg/dL this wk`)
    : (es ? `${groups.length} ${groups.length === 1 ? 'comida' : 'comidas'}` : `${groups.length} ${groups.length === 1 ? 'meal' : 'meals'}`);
  return (
    <Panel icon="restaurant" title={es ? 'Comidas que más te suben' : 'Meals that raise your glucose most'}
      disclosure={disclosure ? { ...disclosure, summary: disclosure.summary ?? summary } : undefined}
      subtitle={es ? 'Promedio y evolución semanal de tus lecturas de glucosa después de comer.' : 'Average and weekly trend of your post-meal glucose readings.'}>
      {showTrends && <MealGlucoseTrendsList lang={lang} trends={trends} />}
      {showGroups && (
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {groups.map((g) => (
            <li key={g.key} className="rounded-2xl bg-secondary p-4 flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-base font-semibold text-foreground">{g.label}</span>
                <span className="text-base font-semibold text-foreground tabular-nums">{Math.round(g.averageMgDl)} <span className="text-sm font-normal text-muted-foreground">mg/dL</span></span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                <span>{es ? `${g.count} lecturas` : `${g.count} readings`}</span>
                {g.aboveThreshold && (
                  <span className="font-semibold rounded-full px-3 py-1 bg-durazno-soft text-durazno-ink">
                    {es ? `A las 2 h, más de ${SPIKE_THRESHOLD_MG_DL} mg/dL` : `2 h average above ${SPIKE_THRESHOLD_MG_DL} mg/dL`}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm text-muted-foreground">
        {es
          ? 'Es una observación de tus propios datos, no un diagnóstico. Manda el rango de referencia de tu laboratorio.'
          : "This is an observation from your own data, not a diagnosis. Your laboratory's reference range prevails."}
      </p>
    </Panel>
  );
};
