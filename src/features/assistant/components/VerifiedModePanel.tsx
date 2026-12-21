'use client';

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { useLanguage } from '@/i18n/LanguageContext';
import { useSyncSummary } from '@/hooks/useSyncSummary';
import { CONTEXT_CATEGORIES, type ContextCategory } from '@/lib/ai/contextSelection';
import {
  addUtcDays,
  INTENT_LABELS,
  requiredCategoriesForIntent,
  VERIFIED_INTENTS,
  type FactItem,
  type SuggestedAction,
  type VerifiedExclusions,
  type VerifiedIntent,
  type VerifiedRequest,
  type VerifiedResult,
} from '@/lib/ai/verifiableFacts';
import {
  addVerifiedDoctorQuestion,
  createVerifiedFollowUpTask,
  fetchVerifiedExplanation,
  fetchVerifiedPreview,
  PreviewStaleError,
  saveVerifiedObservation,
} from '@/lib/ai/verifiableClient';
import { SYMPTOM_KEYS, symptomLabel, type SymptomKey } from '@/lib/pmos/symptomCatalog';
import { toISODate } from '@/lib/planner/week';
import type { FavoriteAnswer } from '@/lib/ai/chatHistory';

interface VerifiedModePanelProps {
  userId: string | null;
  verifiedHistoryEnabled: boolean;
  onSaveToHistory: (question: string, reply: string) => void;
  onAddFavorite: (fav: Omit<FavoriteAnswer, 'id' | 'createdAt'>) => void;
}

const CATEGORY_LABELS: Record<ContextCategory, { es: string; en: string }> = {
  cycle: { es: 'Ciclo (fechas y sangrado)', en: 'Cycle (dates and bleeding)' },
  symptoms: { es: 'Síntomas físicos y energía', en: 'Physical symptoms and energy' },
  wellbeing: { es: 'Ánimo y cuestionarios', en: 'Mood and questionnaires' },
  medications: { es: 'Medicación y adherencia', en: 'Medication and adherence' },
  labs: { es: 'Análisis de laboratorio', en: 'Lab results' },
  metrics: { es: 'Peso, glucosa y presión', en: 'Weight, glucose and blood pressure' },
  pregnancy: { es: 'Embarazo', en: 'Pregnancy' },
  nutrition: { es: 'Alimentación, despensa y plan', en: 'Food, pantry and plan' },
  profile: { es: 'Diagnóstico y objetivo', en: 'Diagnosis and goal' },
  visits: { es: 'Consultas y seguimientos', en: 'Visits and trackings' },
};

const QUICK_PRESETS: { days: number; es: string; en: string }[] = [
  { days: 7, es: '7 d', en: '7 d' },
  { days: 14, es: '14 d', en: '14 d' },
  { days: 30, es: '30 d', en: '30 d' },
  { days: 90, es: '90 d', en: '90 d' },
];

export const VerifiedModePanel: React.FC<VerifiedModePanelProps> = ({
  userId,
  verifiedHistoryEnabled,
  onSaveToHistory,
  onAddFavorite,
}) => {
  const { language } = useLanguage();
  const es = language === 'es';
  const lang = es ? 'es' : 'en';
  const sync = useSyncSummary();
  const uid = useId();
  const today = useMemo(() => toISODate(new Date()), []);

  const [intent, setIntent] = useState<VerifiedIntent>('symptom_frequency');
  const [symptomKey, setSymptomKey] = useState<SymptomKey | ''>('fatigue');
  const [startDate, setStartDate] = useState<string>(() => addUtcDays(today, -29));
  const [endDate, setEndDate] = useState<string>(today);
  const [compare, setCompare] = useState(true);
  const [categories, setCategories] = useState<ContextCategory[]>([]);
  const [exclusions, setExclusions] = useState<VerifiedExclusions>({ dates: [], rowKeys: [] });
  const [undoExclusions, setUndoExclusions] = useState<VerifiedExclusions | null>(null);
  const [referenceDate, setReferenceDate] = useState<string>('');
  const [confirmedAttended, setConfirmedAttended] = useState(false);
  const [trackingId, setTrackingId] = useState<string>('');
  const [questionText, setQuestionText] = useState('');

  const [preview, setPreview] = useState<VerifiedResult | null>(null);
  const [result, setResult] = useState<VerifiedResult | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [explainLoading, setExplainLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [favoritedKey, setFavoritedKey] = useState<string | null>(null);

  // Editable action confirmation state
  const [activeAction, setActiveAction] = useState<SuggestedAction | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [draftSaving, setDraftSaving] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);

  // Race guard: discard out-of-order previews and reset on account switch.
  const previewSeq = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const explanation = useRef<AbortController | null>(null);
  const prevAccountRef = useRef<string | null>(userId);

  useEffect(() => {
    if (prevAccountRef.current !== userId) {
      prevAccountRef.current = userId;
      previewSeq.current += 1;
      abortRef.current?.abort();
      setPreview(null);
      setResult(null);
      setCategories([]);
      setExclusions({ dates: [], rowKeys: [] });
      setUndoExclusions(null);
      setReferenceDate('');
      setConfirmedAttended(false);
      setTrackingId('');
      setActiveAction(null);
      setPreviewError(null);
      setActionNotice(null);
    }
  }, [userId]);

  const currentRequest: VerifiedRequest = useMemo(
    () => ({
      intent,
      symptomKey: intent === 'symptom_frequency' ? (symptomKey || null) : null,
      startDate,
      endDate,
      compare,
      referenceDate: intent === 'since_last_visit' && referenceDate ? referenceDate : null,
      confirmedAttended: intent === 'since_last_visit' ? confirmedAttended : false,
      trackingId: intent === 'tracking_gaps' && trackingId ? trackingId : null,
      contextCategories: categories,
      exclusions,
      language: lang,
      timeZone: typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : undefined,
    }),
    [intent, symptomKey, startDate, endDate, compare, referenceDate, confirmedAttended, trackingId, categories, exclusions, lang],
  );

  const loadPreview = useCallback(async (req: VerifiedRequest) => {
    explanation.current?.abort();
    explanation.current = null;
    setExplainLoading(false);
    const seq = ++previewSeq.current;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setPreviewLoading(true);
    setPreviewError(null);
    setResult(null);
    try {
      const data = await fetchVerifiedPreview(req, ctrl.signal);
      if (seq !== previewSeq.current) return;
      setPreview(data);
    } catch (err) {
      if (ctrl.signal.aborted || seq !== previewSeq.current) return;
      setPreview(null);
      setPreviewError(
        err instanceof Error
          ? err.message
          : (es ? 'No se pudo calcular la vista previa.' : 'Could not compute preview.'),
      );
    } finally {
      if (seq === previewSeq.current) setPreviewLoading(false);
    }
  }, [es]);

  // Invalidate even during the debounce window and when leaving the panel.
  React.useLayoutEffect(() => {
    setPreview(null);
    setPreviewLoading(false);
    setPreviewError(null);
    return () => {
      previewSeq.current++;
      abortRef.current?.abort();
    };
  }, [currentRequest, userId, sync.online]);

  React.useLayoutEffect(() => {
    setExplainLoading(false);
    setResult(null);
    setActiveAction(null);
    return () => {
      explanation.current?.abort();
      explanation.current = null;
    };
  }, [currentRequest, questionText, userId, sync.online, preview]);

  // Clear stale result whenever query parameters change.
  useEffect(() => {
    setResult(null);
    setActionNotice(null);
    setActiveAction(null);
  }, [intent, symptomKey, startDate, endDate, compare, referenceDate, confirmedAttended, trackingId, categories, exclusions]);

  // Auto-refresh preview when user changes data selection (only when signed in).
  useEffect(() => {
    if (!userId) return;
    if (!sync.online) {
      setPreviewError(es ? 'Sin conexión: no se puede actualizar la vista previa desde el servidor.' : 'Offline: cannot refresh server preview.');
      return;
    }
    const timer = window.setTimeout(() => {
      void loadPreview(currentRequest);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [userId, sync.online, currentRequest, loadPreview, es]);

  const applyPresetDays = (days: number) => {
    setEndDate(today);
    setStartDate(addUtcDays(today, -(days - 1)));
  };

  const toggleCategory = (c: ContextCategory) => {
    setCategories((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));
  };

  const toggleExcludeRow = (rowKey: string) => {
    setUndoExclusions(exclusions);
    setExclusions((prev) => ({
      ...prev,
      rowKeys: prev.rowKeys.includes(rowKey)
        ? prev.rowKeys.filter((k) => k !== rowKey)
        : [...prev.rowKeys, rowKey],
    }));
  };

  const toggleExcludeDate = (date: string) => {
    setUndoExclusions(exclusions);
    setExclusions((prev) => ({
      ...prev,
      dates: prev.dates.includes(date)
        ? prev.dates.filter((d) => d !== date)
        : [...prev.dates, date],
    }));
  };

  const undoLastExclusion = () => {
    if (!undoExclusions) return;
    setExclusions(undoExclusions);
    setUndoExclusions(null);
  };

  const handleShowDirect = () => {
    if (!preview || previewLoading) return;
    setResult({ ...preview, explanationStatus: 'direct' });
    if (verifiedHistoryEnabled) {
      onSaveToHistory(questionText.trim() || INTENT_LABELS[intent][lang], preview.text);
    }
  };

  const handleExplainWithGemini = async () => {
    if (!preview?.previewToken || previewLoading || explainLoading || explanation.current) return;
    const controller = new AbortController();
    explanation.current = controller;
    const msg = questionText.trim() || INTENT_LABELS[intent][lang];
    setExplainLoading(true);
    setPreviewError(null);
    try {
      const explained = await fetchVerifiedExplanation(currentRequest, msg, preview.previewToken, controller.signal);
      if (controller.signal.aborted) return;
      setResult(explained);
      if (verifiedHistoryEnabled) {
        onSaveToHistory(msg, explained.text);
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof PreviewStaleError) {
        setPreviewError(
          es
            ? 'Tus datos cambiaron desde la vista previa. Actualizamos el cálculo para que lo revises antes de enviar.'
            : 'Your data changed since preview. We refreshed the calculation so you can review before sending.',
        );
        void loadPreview(currentRequest);
      } else {
        // Fallback immediately to the verified direct summary without losing usefulness.
        setResult({ ...preview, explanationStatus: 'fallback' });
        setPreviewError(
          es
            ? 'Gemini no estuvo disponible; mostramos el resumen directo calculado por Azela.'
            : 'Gemini was unavailable; showing Azela’s direct calculated summary.',
        );
      }
    } finally {
      if (explanation.current === controller) {
        explanation.current = null;
        setExplainLoading(false);
      }
    }
  };

  const openActionDraft = (action: SuggestedAction) => {
    if (action.kind === 'open_tracking' || action.kind === 'start_tracking') return;
    setActiveAction(action);
    setDraftTitle(action.draft.title);
    setDraftBody(action.draft.body);
    setDraftError(null);
    setActionNotice(null);
  };

  const confirmAction = async () => {
    if (!activeAction || draftSaving) return;
    setDraftSaving(true);
    setDraftError(null);
    try {
      if (activeAction.kind === 'save_observation') {
        await saveVerifiedObservation(userId, {
          symptomKey: activeAction.draft.symptomKey,
          startDate: activeAction.draft.startDate,
          endDate: activeAction.draft.endDate,
          daysPresent: activeAction.draft.daysPresent,
          daysEvaluated: activeAction.draft.daysEvaluated,
          question: draftBody || draftTitle,
          kind: activeAction.draft.observationKind ?? 'general_indication',
        });
        setActionNotice(
          es
            ? 'Guardado en observaciones de consulta (excluida inicialmente del PDF).'
            : 'Saved to visit observations (excluded from PDF initially).',
        );
      } else if (activeAction.kind === 'add_question') {
        await addVerifiedDoctorQuestion(userId, draftBody || draftTitle);
        setActionNotice(es ? 'Pregunta añadida para tu especialista.' : 'Question added for your specialist.');
      } else if (activeAction.kind === 'create_task') {
        if (!userId) throw new Error(es ? 'Inicia sesión para crear tareas.' : 'Sign in to create tasks.');
        createVerifiedFollowUpTask(userId, {
          title: draftTitle,
          dueDate: activeAction.draft.dueDate ?? null,
        });
        setActionNotice(
          es
            ? 'Tarea creada en este dispositivo (Mi consulta → Seguimiento).'
            : 'Task created on this device (My visit → Follow-up).',
        );
      }
      setActiveAction(null);
    } catch (err) {
      setDraftError(err instanceof Error ? err.message : (es ? 'No se pudo guardar.' : 'Could not save.'));
    } finally {
      setDraftSaving(false);
    }
  };

  const handleSaveFavorite = () => {
    if (!result) return;
    const key = `${result.intent}:${result.window.startDate}:${result.window.endDate}:${result.text.length}`;
    onAddFavorite({
      question: questionText.trim() || INTENT_LABELS[result.intent][lang],
      text: result.text,
      intent: result.intent,
      windowLabel: `${result.window.startDate} – ${result.window.endDate}`,
      hideNumbers: result.hideNumbers,
    });
    setFavoritedKey(key);
    setActionNotice(es ? 'Respuesta guardada en favoritas.' : 'Answer saved to favorites.');
  };

  const requiredCats = requiredCategoriesForIntent(intent);
  const candidatesByDate = useMemo(() => {
    const map = new Map<string, NonNullable<VerifiedResult['candidates']>>();
    for (const c of preview?.candidates ?? []) {
      const list = map.get(c.date) ?? [];
      list.push(c);
      map.set(c.date, list);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [preview]);

  const sourcesById = useMemo(() => {
    const map = new Map<string, NonNullable<VerifiedResult['sources']>[number]>();
    for (const s of (result ?? preview)?.sources ?? []) map.set(s.id, s);
    return map;
  }, [result, preview]);

  const activeResultKey = result
    ? `${result.intent}:${result.window.startDate}:${result.window.endDate}:${result.text.length}`
    : null;

  if (!userId) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-center p-4 gap-2 text-muted-foreground">
        <Icon name="lock" size={32} className="text-primary" />
        <p className="text-sm font-semibold text-foreground">
          {es ? 'Inicia sesión para consultar tus datos verificables' : 'Sign in to query your verifiable records'}
        </p>
        <p className="text-xs">
          {es
            ? 'Los cálculos se hacen con tus registros sincronizados y siempre bajo tu permiso.'
            : 'Calculations run on your synced records and always under your permission.'}
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto flex flex-col gap-3 pr-1 scrollbar-hide">
      {/* Sync pending notice */}
      {sync.totalPending > 0 && (
        <div role="status" className="rounded-2xl border border-durazno/40 bg-durazno-soft p-3 flex flex-col gap-2 text-xs text-durazno-ink">
          <div className="flex items-start gap-2">
            <Icon name="hourglass_empty" size={16} className="shrink-0 mt-0.5" />
            <span>
              {es
                ? `Tienes ${sync.totalPending} ${sync.totalPending === 1 ? 'registro pendiente' : 'registros pendientes'} de sincronización. El servidor solo calcula datos sincronizados.`
                : `You have ${sync.totalPending} pending ${sync.totalPending === 1 ? 'record' : 'records'} to sync. The server only computes synced data.`}
            </span>
          </div>
          {sync.online && (
            <button
              type="button"
              disabled={sync.syncing}
              onClick={async () => {
                const seq = previewSeq.current;
                await sync.syncNow();
                if (seq === previewSeq.current) void loadPreview(currentRequest);
              }}
              className="self-start min-h-10 rounded-full border border-durazno/50 bg-card px-3.5 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50"
            >
              {sync.syncing ? (es ? 'Sincronizando…' : 'Syncing…') : (es ? 'Sincronizar y recalcular' : 'Sync and recalculate')}
            </button>
          )}
        </div>
      )}

      {/* Intent chips */}
      <fieldset className="flex flex-col gap-1.5">
        <legend className="text-xs font-semibold text-foreground">
          {es ? '¿Qué quieres comprobar?' : 'What do you want to check?'}
        </legend>
        <div className="flex flex-wrap gap-1.5">
          {VERIFIED_INTENTS.map((item) => {
            const active = intent === item;
            const meta = INTENT_LABELS[item];
            return (
              <button
                key={item}
                type="button"
                aria-pressed={active}
                onClick={() => setIntent(item)}
                className={`min-h-10 inline-flex items-center gap-1.5 rounded-full px-3 text-xs font-semibold border transition-colors ${
                  active
                    ? 'bg-rosa-soft border-[1.5px] border-rosa text-text-emphasis'
                    : 'bg-muted border-border text-foreground hover:bg-secondary'
                }`}
              >
                <Icon name={meta.icon} size={16} />
                <span>{meta[lang]}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* Symptom selector */}
      {intent === 'symptom_frequency' && (
        <div className="flex flex-col gap-1">
          <label htmlFor={`${uid}-sym`} className="text-xs font-semibold text-foreground">
            {es ? 'Síntoma' : 'Symptom'}
          </label>
          <select
            id={`${uid}-sym`}
            value={symptomKey}
            onChange={(e) => setSymptomKey(e.target.value as SymptomKey | '')}
            className="min-h-10 rounded-2xl border border-border bg-muted px-3 text-xs text-foreground"
          >
            <option value="">{es ? 'Más frecuentes del periodo' : 'Top symptoms in period'}</option>
            {SYMPTOM_KEYS.map((k) => (
              <option key={k} value={k}>{symptomLabel(k, lang)}</option>
            ))}
          </select>
        </div>
      )}

      {/* Window selector */}
      {intent !== 'since_last_visit' && intent !== 'tracking_gaps' && (
        <div className="rounded-2xl border border-border bg-muted/60 p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-semibold text-foreground">
              {es ? 'Periodo (máx. 90 días)' : 'Period (max 90 days)'}
            </span>
            <div className="flex gap-1">
              {QUICK_PRESETS.map((p) => (
                <button
                  key={p.days}
                  type="button"
                  onClick={() => applyPresetDays(p.days)}
                  className="min-h-10 rounded-full border border-border bg-card px-2.5 text-xs font-semibold text-foreground hover:bg-secondary"
                >
                  {p[lang]}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1">
              <label htmlFor={`${uid}-start`} className="text-xs text-muted-foreground">{es ? 'Desde' : 'From'}</label>
              <input
                id={`${uid}-start`}
                type="date"
                value={startDate}
                max={endDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="min-h-10 rounded-xl border border-border bg-card px-2.5 text-xs text-foreground"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor={`${uid}-end`} className="text-xs text-muted-foreground">{es ? 'Hasta' : 'To'}</label>
              <input
                id={`${uid}-end`}
                type="date"
                value={endDate}
                min={startDate}
                max={today}
                onChange={(e) => setEndDate(e.target.value)}
                className="min-h-10 rounded-xl border border-border bg-card px-2.5 text-xs text-foreground"
              />
            </div>
          </div>
          {(intent === 'symptom_frequency' || intent === 'energy_evolution') && (
            <label className="flex items-center gap-2 text-xs text-foreground min-h-10 cursor-pointer">
              <input
                type="checkbox"
                checked={compare}
                onChange={(e) => setCompare(e.target.checked)}
                className="size-4 accent-primary"
              />
              <span>
                {es ? 'Comparar con el periodo inmediatamente anterior' : 'Compare with the immediately preceding period'}
              </span>
            </label>
          )}
          {compare && preview?.previousWindow && (
            <p className="text-xs text-muted-foreground">
              {es
                ? `Ventana anterior: ${preview.previousWindow.startDate} – ${preview.previousWindow.endDate} (${preview.previousWindow.days} días).`
                : `Previous window: ${preview.previousWindow.startDate} – ${preview.previousWindow.endDate} (${preview.previousWindow.days} days).`}
            </p>
          )}
        </div>
      )}

      {/* Visit confirmation */}
      {intent === 'since_last_visit' && categories.includes('visits') && (
        <div className="rounded-2xl border border-border bg-muted/60 p-3 flex flex-col gap-2">
          <span className="text-xs font-semibold text-foreground">
            {es ? 'Fecha de tu última consulta atendida' : 'Date of your last attended visit'}
          </span>
          {(preview?.appointmentProposals.length ?? 0) > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {preview!.appointmentProposals.map((ap) => (
                <button
                  key={ap.id}
                  type="button"
                  onClick={() => {
                    setReferenceDate(ap.date);
                    setConfirmedAttended(false);
                  }}
                  className={`min-h-10 rounded-full border px-3 text-xs font-semibold ${
                    referenceDate === ap.date
                      ? 'bg-rosa-soft border-rosa text-text-emphasis'
                      : 'bg-card border-border text-foreground'
                  }`}
                >
                  {ap.label}
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-col gap-1">
            <label htmlFor={`${uid}-refdate`} className="text-xs text-muted-foreground">
              {es ? 'O elige una fecha manualmente' : 'Or pick a date manually'}
            </label>
            <input
              id={`${uid}-refdate`}
              type="date"
              value={referenceDate}
              max={today}
              onChange={(e) => {
                setReferenceDate(e.target.value);
                setConfirmedAttended(false);
              }}
              className="min-h-10 rounded-xl border border-border bg-card px-2.5 text-xs text-foreground"
            />
          </div>
          {referenceDate && (
            <label className="flex items-center gap-2 text-xs text-foreground min-h-10 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmedAttended}
                onChange={(e) => setConfirmedAttended(e.target.checked)}
                className="size-4 accent-primary"
              />
              <span>
                {es
                  ? `Confirmo que asistí a la consulta del ${referenceDate}`
                  : `I confirm I attended the visit on ${referenceDate}`}
              </span>
            </label>
          )}
        </div>
      )}

      {/* Tracking selector */}
      {intent === 'tracking_gaps' && (preview?.trackingOptions.length ?? 0) > 0 && (
        <div className="flex flex-col gap-1">
          <label htmlFor={`${uid}-trk`} className="text-xs font-semibold text-foreground">
            {es ? 'Seguimiento' : 'Tracking'}
          </label>
          <select
            id={`${uid}-trk`}
            value={trackingId}
            onChange={(e) => setTrackingId(e.target.value)}
            className="min-h-10 rounded-2xl border border-border bg-muted px-3 text-xs text-foreground"
          >
            <option value="">{es ? 'Seguimiento activo más reciente' : 'Most recent active tracking'}</option>
            {preview!.trackingOptions.map((t) => (
              <option key={t.id} value={t.id}>{t.title}</option>
            ))}
          </select>
        </div>
      )}

      {/* Explicit category permissions (none active by default) */}
      <details className="rounded-2xl border border-border bg-muted/50 px-3 py-2 text-xs" open={requiredCats.some((c) => !categories.includes(c))}>
        <summary className="cursor-pointer font-semibold text-foreground min-h-10 flex items-center justify-between gap-2">
          <span>
            {es ? 'Categorías autorizadas' : 'Authorized categories'} ({categories.length})
          </span>
          {requiredCats.some((c) => !categories.includes(c)) && (
            <span className="text-text-emphasis font-semibold">
              {es ? 'Falta permiso' : 'Permission needed'}
            </span>
          )}
        </summary>
        <fieldset className="mt-2 grid grid-cols-1 gap-1.5">
          <legend className="sr-only">
            {es ? 'Categorías de salud para esta consulta verificable' : 'Health categories for this verifiable query'}
          </legend>
          {CONTEXT_CATEGORIES.map((c) => {
            const needed = requiredCats.includes(c);
            return (
              <label key={c} className="flex items-center gap-2 min-h-10 cursor-pointer text-foreground">
                <input
                  type="checkbox"
                  checked={categories.includes(c)}
                  onChange={() => toggleCategory(c)}
                  className="size-4 accent-primary shrink-0"
                />
                <span>
                  {CATEGORY_LABELS[c][lang]}
                  {needed ? (es ? ' (requerida)' : ' (required)') : ''}
                </span>
              </label>
            );
          })}
        </fieldset>
      </details>

      {/* Review & exclude candidate records */}
      {candidatesByDate.length > 0 && (
        <details className="rounded-2xl border border-border bg-muted/50 px-3 py-2 text-xs">
          <summary className="cursor-pointer font-semibold text-foreground min-h-10 flex items-center justify-between gap-2">
            <span>
              {es ? 'Revisar y excluir registros' : 'Review & exclude records'} ({preview?.candidates.length ?? 0})
            </span>
            {(exclusions.dates.length > 0 || exclusions.rowKeys.length > 0) && (
              <span className="text-text-emphasis">
                {exclusions.dates.length + exclusions.rowKeys.length} {es ? 'excl.' : 'excl.'}
              </span>
            )}
          </summary>
          <div className="mt-2 flex flex-col gap-2">
            {undoExclusions && (
              <button
                type="button"
                onClick={undoLastExclusion}
                className="self-start min-h-10 rounded-full border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-secondary"
              >
                {es ? 'Deshacer última exclusión' : 'Undo last exclusion'}
              </button>
            )}
            {candidatesByDate.map(([date, rows]) => {
              const dayExcluded = exclusions.dates.includes(date);
              return (
                <div key={date} className="rounded-xl border border-border bg-card p-2.5 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">{date}</span>
                    <button
                      type="button"
                      onClick={() => toggleExcludeDate(date)}
                      className="min-h-10 rounded-full border border-border px-2.5 text-xs font-semibold text-foreground hover:bg-muted"
                    >
                      {dayExcluded ? (es ? 'Incluir día' : 'Include day') : (es ? 'Excluir día' : 'Exclude day')}
                    </button>
                  </div>
                  {rows.map((row) => (
                    <label key={row.id} className="flex items-center gap-2 text-xs text-muted-foreground min-h-10 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!row.excluded}
                        disabled={dayExcluded}
                        onChange={() => toggleExcludeRow(row.id)}
                        className="size-4 accent-primary shrink-0"
                      />
                      <span className={row.excluded ? 'line-through opacity-70' : 'text-foreground'}>
                        {row.label}: {row.summary}
                      </span>
                    </label>
                  ))}
                </div>
              );
            })}
          </div>
        </details>
      )}

      {/* Privacy split: Azela records vs Gemini payload */}
      {preview && (
        <details className="rounded-2xl border border-border bg-muted/50 px-3 py-2 text-xs">
          <summary className="cursor-pointer font-semibold text-foreground min-h-10 flex items-center">
            {es ? 'Privacidad: Azela vs. lo que recibirá Gemini' : 'Privacy: Azela vs. what Gemini receives'}
          </summary>
          <div className="mt-2 flex flex-col gap-2">
            <div className="rounded-xl border border-border bg-card p-2.5">
              <p className="font-semibold text-foreground">
                {es ? 'Registros utilizados por Azela (solo tú)' : 'Records used by Azela (you only)'}
              </p>
              <p className="mt-0.5 text-muted-foreground">
                {es
                  ? `${preview.sources.length} ${preview.sources.length === 1 ? 'registro sustentado' : 'registros sustentados'} y ${preview.candidates.length} candidatos revisables.`
                  : `${preview.sources.length} supporting ${preview.sources.length === 1 ? 'record' : 'records'} and ${preview.candidates.length} reviewable candidates.`}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-2.5">
              <p className="font-semibold text-foreground">
                {es ? 'Información que recibirá Gemini' : 'What Gemini will receive'}
              </p>
              <p className="mt-0.5 text-muted-foreground">
                {es
                  ? 'Solo tu pregunta y códigos efímeros de estado/cobertura. No recibe fechas originales, notas, IDs ni historial. Las exclusiones no borran lo que escribas en la pregunta.'
                  : 'Only your question and ephemeral status/coverage codes. It does not receive raw dates, notes, IDs, or history. Exclusions do not remove text you type in the question.'}
              </p>
            </div>
          </div>
        </details>
      )}

      {/* Optional question */}
      <div className="flex flex-col gap-1">
        <label htmlFor={`${uid}-q`} className="text-xs font-semibold text-foreground">
          {es ? 'Pregunta opcional para contextualizar' : 'Optional question for context'}
        </label>
        <input
          id={`${uid}-q`}
          type="text"
          value={questionText}
          onChange={(e) => setQuestionText(e.target.value)}
          placeholder={es ? 'Ej.: ¿Cómo ha evolucionado mi fatiga este mes?' : 'E.g., How has my fatigue evolved this month?'}
          className="min-h-10 rounded-2xl border border-border bg-muted px-3 text-xs text-foreground placeholder:text-muted-foreground"
        />
      </div>

      {/* Primary actions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleShowDirect}
          disabled={previewLoading || !preview}
          className="min-h-10 rounded-full border border-border bg-card px-4 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50"
        >
          {previewLoading ? (es ? 'Calculando…' : 'Calculating…') : (es ? 'Ver resumen sin IA' : 'View summary without AI')}
        </button>
        <button
          type="button"
          onClick={() => void handleExplainWithGemini()}
          disabled={previewLoading || explainLoading || !preview?.geminiPayload.hasUsefulEvidence || !preview?.previewToken}
          className="min-h-10 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >
          {explainLoading ? (es ? 'Organizando…' : 'Organizing…') : (es ? 'Explicar con Luna' : 'Explain with Luna')}
        </button>
      </div>

      {previewError && (
        <p role="alert" className="rounded-2xl border border-durazno/40 bg-durazno-soft px-3 py-2 text-xs text-durazno-ink">
          {previewError}
        </p>
      )}
      {actionNotice && (
        <p role="status" className="rounded-2xl border border-verde/40 bg-verde-soft px-3 py-2 text-xs text-verde-ink">
          {actionNotice}
        </p>
      )}

      {/* Result card */}
      {result && (
        <article className="rounded-3xl border border-border bg-card p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rosa-soft px-3 py-1 text-xs font-semibold text-text-emphasis">
              <Icon name={result.explanationStatus === 'assisted' ? 'auto_awesome' : 'verified'} size={15} />
              {result.explanationStatus === 'assisted'
                ? (es ? 'Explicación asistida' : 'Assisted explanation')
                : result.explanationStatus === 'fallback'
                  ? (es ? 'Respaldo directo sin IA' : 'Direct fallback without AI')
                  : (es ? 'Resumen directo sin IA' : 'Direct summary without AI')}
            </span>
            <button
              type="button"
              onClick={handleSaveFavorite}
              aria-pressed={favoritedKey === activeResultKey}
              className="min-h-10 inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-3 text-xs font-semibold text-foreground hover:bg-secondary"
            >
              <Icon name={favoritedKey === activeResultKey ? 'star' : 'star_outline'} size={16} />
              <span>{es ? 'Favorita' : 'Favorite'}</span>
            </button>
          </div>

          {/* Fact-by-fact claims with per-claim verifiable sources */}
          <div className="flex flex-col gap-2">
            {result.facts.map((fact: FactItem) => {
              const factSources = fact.sourceIds.map((id) => sourcesById.get(id)).filter(Boolean);
              return (
                <div key={fact.id} className="rounded-2xl border border-border bg-muted/50 p-3 flex flex-col gap-1.5">
                  <p className="text-xs sm:text-sm text-foreground leading-relaxed">{fact.valueText}</p>
                  {factSources.length > 0 && (
                    <details className="text-xs">
                      <summary className="cursor-pointer font-semibold text-text-emphasis min-h-10 flex items-center">
                        {es ? `Ver registros utilizados (${factSources.length})` : `View records used (${factSources.length})`}
                      </summary>
                      <ul className="mt-1 flex flex-col gap-1 pl-1">
                        {factSources.map((src) => src && (
                          <li key={src.id} className="flex items-center justify-between gap-2 text-xs text-muted-foreground border-b border-border/60 py-1 last:border-b-0">
                            <span className="text-foreground font-medium">{src.date}</span>
                            <span className="truncate">{src.label}: {src.valueText}</span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              );
            })}
          </div>

          {/* Missing data notices */}
          {result.missingData.length > 0 && (
            <div className="rounded-2xl border border-durazno/40 bg-durazno-soft p-3 flex flex-col gap-1 text-xs text-durazno-ink">
              <span className="font-semibold">{es ? 'Información disponible / avisos' : 'Available data / notices'}</span>
              <ul className="list-disc pl-4 flex flex-col gap-0.5">
                {result.missingData.map((m, idx) => (
                  <li key={`${m.reason}-${idx}`}>{m.label}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Suggested confirmed actions */}
          {result.suggestedActions.length > 0 && (
            <div className="flex flex-col gap-2 pt-1">
              <span className="text-xs font-semibold text-foreground">
                {es ? '¿Qué quieres hacer con esta información?' : 'What would you like to do with this?'}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {result.suggestedActions.map((act) =>
                  act.kind === 'open_tracking' || act.kind === 'start_tracking' ? (
                    <Link
                      key={act.id}
                      href={act.destination}
                      className="min-h-10 inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-3.5 text-xs font-semibold text-foreground hover:bg-secondary"
                    >
                      <Icon name="monitoring" size={16} />
                      <span>{act.label}</span>
                    </Link>
                  ) : (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => openActionDraft(act)}
                      className="min-h-10 inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-3.5 text-xs font-semibold text-foreground hover:bg-secondary"
                    >
                      <Icon name={act.kind === 'save_observation' ? 'bookmark_add' : act.kind === 'add_question' ? 'help' : 'task_alt'} size={16} />
                      <span>{act.label}</span>
                    </button>
                  ),
                )}
              </div>
            </div>
          )}

          {/* Inline editable confirmation draft */}
          {activeAction && (
            <div className="rounded-2xl border-[1.5px] border-rosa bg-rosa-soft/40 p-3 flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-foreground">{activeAction.label}</p>
                  <p className="text-xs text-muted-foreground">{activeAction.destination}</p>
                </div>
              </div>
              {activeAction.kind === 'create_task' && (
                <div className="flex flex-col gap-1">
                  <label htmlFor={`${uid}-dt`} className="text-xs font-semibold text-foreground">
                    {es ? 'Título' : 'Title'}
                  </label>
                  <input
                    id={`${uid}-dt`}
                    type="text"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    className="min-h-10 rounded-xl border border-border bg-card px-2.5 text-xs text-foreground"
                  />
                </div>
              )}
              {activeAction.kind !== 'create_task' && (
                <div className="flex flex-col gap-1">
                  <label htmlFor={`${uid}-db`} className="text-xs font-semibold text-foreground">
                    {es ? 'Texto editable' : 'Editable text'}
                  </label>
                  <textarea
                    id={`${uid}-db`}
                    rows={3}
                    value={draftBody}
                    onChange={(e) => setDraftBody(e.target.value)}
                    className="rounded-xl border border-border bg-card p-2.5 text-xs text-foreground"
                  />
                </div>
              )}
              {draftError && <p className="text-xs text-destructive">{draftError}</p>}
              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  disabled={draftSaving}
                  onClick={() => setActiveAction(null)}
                  className="min-h-10 rounded-full border border-border bg-card px-4 text-xs font-semibold text-foreground hover:bg-muted"
                >
                  {es ? 'Cancelar' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={draftSaving}
                  onClick={() => void confirmAction()}
                  className="min-h-10 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                >
                  {draftSaving ? (es ? 'Guardando…' : 'Saving…') : (es ? 'Confirmar y guardar' : 'Confirm and save')}
                </button>
              </div>
            </div>
          )}
        </article>
      )}
    </div>
  );
};
