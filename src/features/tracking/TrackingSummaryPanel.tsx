'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { supabase } from '@/lib/supabase';
import type { TrackingSummary } from '@/lib/tracking/summary';
import type { CustomTracking } from '@/lib/tracking/types';
import { formatDuration } from '@/lib/tracking/types';

interface TrackingSummaryPanelProps {
  tracking: CustomTracking;
  summary: TrackingSummary;
  userId: string;
  lang: 'es' | 'en';
  hideNumbers: boolean;
  isComplete: boolean;
  onClose: () => void;
}

const COVERAGE_STYLE = {
  good: {
    bg: 'bg-verde-soft',
    text: 'text-verde-ink dark:text-verde',
    icon: 'check_circle',
    es: 'Disponible',
    en: 'Available',
  },
  partial: {
    bg: 'bg-durazno-soft',
    text: 'text-durazno-ink dark:text-durazno',
    icon: 'schedule',
    es: 'Parcial',
    en: 'Partial',
  },
  missing: {
    bg: 'bg-muted',
    text: 'text-muted-foreground',
    icon: 'radio_button_unchecked',
    es: 'Sin datos',
    en: 'Missing',
  },
} as const;

const DIRECTION_META = {
  lower: {
    icon: 'trending_down',
    cls: 'text-verde-ink dark:text-verde bg-verde-soft',
    es: 'Menor',
    en: 'Lower',
  },
  higher: {
    icon: 'trending_up',
    cls: 'text-durazno-ink dark:text-durazno bg-durazno-soft',
    es: 'Mayor',
    en: 'Higher',
  },
  stable: {
    icon: 'trending_flat',
    cls: 'text-muted-foreground bg-muted',
    es: 'Estable',
    en: 'Stable',
  },
  insufficient: {
    icon: 'info',
    cls: 'text-muted-foreground bg-muted',
    es: 'Faltan datos',
    en: 'Insufficient',
  },
} as const;

export default function TrackingSummaryPanel({
  tracking,
  summary,
  userId,
  lang,
  hideNumbers,
  isComplete,
  onClose,
}: TrackingSummaryPanelProps) {
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState(false);

  const saveQuestion = async (id: string, text: string) => {
    setSavingId(id);
    setSaveError(false);
    try {
      const { error } = await supabase
        .from('doctor_questions')
        .insert({ user_id: userId, question: text.slice(0, 500) });
      if (error) {
        setSaveError(true);
      } else {
        setSavedIds((prev) => ({ ...prev, [id]: true }));
        window.dispatchEvent(new Event('doctor-questions:changed'));
      }
    } catch {
      setSaveError(true);
    } finally {
      setSavingId(null);
    }
  };

  const hasPhotos = tracking.dataSources.includes('photos');

  return (
    <section className="rounded-[28px] bg-card border border-border p-5 sm:p-6 flex flex-col gap-6">
      <header className="flex items-start justify-between gap-4 border-b border-border pb-4">
        <div className="min-w-0 flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rosa-soft text-vino">
              {isComplete
                ? (lang === 'es' ? 'Resumen final' : 'Final summary')
                : (lang === 'es' ? 'Avance actual' : 'Progress so far')}
            </span>
            <span className="text-xs text-muted-foreground">
              {formatDuration(tracking.durationValue, tracking.durationUnit, lang)}
              {!hideNumbers && ` · ${summary.windowLabel}`}
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-semibold tracking-[-0.02em] text-foreground">
            {tracking.title}
          </h2>
          <p className="text-xs text-muted-foreground">
            {lang === 'es'
              ? 'Este resumen describe tus registros y coincidencias temporales. No constituye un diagnóstico ni demuestra causalidad.'
              : 'This summary describes your logged entries and temporal overlaps. It is not a diagnosis and does not establish causality.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-full bg-muted text-muted-foreground hover:text-foreground transition-colors shrink-0 cursor-pointer"
          aria-label={lang === 'es' ? 'Cerrar resumen' : 'Close summary'}
        >
          <Icon name="close" size={20} />
        </button>
      </header>

      {/* 1. Evolución */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <Icon name="show_chart" size={20} className="text-vino" />
          <h3 className="text-[17px] font-semibold tracking-[-0.015em] text-foreground">
            {lang === 'es' ? 'Evolución' : 'Evolution'}
          </h3>
        </div>
        {summary.evolution.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {lang === 'es'
              ? 'Este seguimiento no tiene síntomas específicos seleccionados.'
              : 'No specific symptoms were selected for this tracking.'}
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {summary.evolution.map((row) => {
              const meta = DIRECTION_META[row.direction];
              return (
                <div key={row.key} className="rounded-[20px] bg-muted p-4 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-foreground">{row.label}</span>
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${meta.cls}`}>
                      <Icon name={meta.icon} size={14} />
                      {meta[lang]}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">{row.summaryText}</p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. Frecuencia e intensidad */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <Icon name="bar_chart" size={20} className="text-vino" />
          <h3 className="text-[17px] font-semibold tracking-[-0.015em] text-foreground">
            {lang === 'es' ? 'Frecuencia e intensidad' : 'Frequency and intensity'}
          </h3>
        </div>
        <div className="grid gap-2.5">
          {summary.frequencyAndIntensity.map((row) => (
            <div
              key={row.key}
              className="rounded-[18px] bg-muted px-4 py-3 flex flex-wrap items-center justify-between gap-2"
            >
              <span className="text-sm font-medium text-foreground">{row.label}</span>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-full bg-card border border-border text-foreground font-medium">
                  {row.frequencyLabel}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-rosa-soft text-vino font-medium">
                  {row.intensityLabel}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Datos disponibles y ausentes */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Icon name="fact_check" size={20} className="text-vino" />
            <h3 className="text-[17px] font-semibold tracking-[-0.015em] text-foreground">
              {lang === 'es' ? 'Datos disponibles y ausentes' : 'Available and missing data'}
            </h3>
          </div>
          {hasPhotos && (
            <Link
              href="/progress"
              className="text-xs font-semibold text-vino hover:underline inline-flex items-center gap-1"
            >
              <Icon name="lock" size={14} />
              {lang === 'es' ? 'Ver fotos privadas' : 'View private photos'}
            </Link>
          )}
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2">
          {summary.dataCoverage.map((item) => {
            const st = COVERAGE_STYLE[item.status];
            return (
              <div
                key={item.source}
                className="rounded-[18px] bg-muted px-4 py-3 flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">{item.label}</p>
                  <p className="text-xs text-muted-foreground">{item.detail}</p>
                </div>
                <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 ${st.bg} ${st.text}`}>
                  <Icon name={st.icon} size={14} />
                  {st[lang]}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. Cambios coincidentes */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <Icon name="event_note" size={20} className="text-vino" />
          <h3 className="text-[17px] font-semibold tracking-[-0.015em] text-foreground">
            {lang === 'es' ? 'Cambios coincidentes' : 'Coinciding changes'}
          </h3>
        </div>
        {summary.coincidingChanges.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {lang === 'es'
              ? 'No se registraron cambios de medicación, dosis, rutinas ni efectos secundarios durante esta ventana.'
              : 'No medication, dose, routine changes, or side effects were logged during this window.'}
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {summary.coincidingChanges.map((change) => (
              <li
                key={change.id}
                className="rounded-[18px] bg-muted px-4 py-3 flex flex-col gap-0.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">{change.label}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">{change.date}</span>
                </div>
                <p className="text-xs text-muted-foreground">{change.note}</p>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* 5. Preguntas para consulta */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Icon name="help_outline" size={20} className="text-vino" />
            <h3 className="text-[17px] font-semibold tracking-[-0.015em] text-foreground">
              {lang === 'es' ? 'Preguntas para llevar a consulta' : 'Questions to bring to your visit'}
            </h3>
          </div>
          <Link href="/visit" className="text-xs font-semibold text-vino hover:underline">
            {lang === 'es' ? 'Ir a Mi consulta' : 'Go to My visit'}
          </Link>
        </div>
        {saveError && (
          <p className="text-xs text-durazno-ink dark:text-durazno bg-durazno-soft rounded-[16px] px-3 py-2">
            {lang === 'es'
              ? 'No se pudo guardar la pregunta ahora mismo. Revisa tu conexión e inténtalo de nuevo.'
              : 'Could not save this question right now. Check your connection and try again.'}
          </p>
        )}
        <ul className="flex flex-col gap-2.5">
          {summary.questions.map((q) => {
            const isSaved = !!savedIds[q.id];
            const isSaving = savingId === q.id;
            return (
              <li
                key={q.id}
                className="rounded-[18px] bg-muted p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <p className="text-sm text-foreground leading-relaxed">{q.text}</p>
                <button
                  type="button"
                  disabled={isSaved || isSaving}
                  onClick={() => void saveQuestion(q.id, q.text)}
                  className={`inline-flex min-h-10 items-center justify-center gap-1.5 px-4 rounded-full text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
                    isSaved
                      ? 'bg-verde-soft text-verde-ink dark:text-verde cursor-default'
                      : 'bg-card border border-border text-foreground hover:bg-rosa-soft hover:text-vino'
                  }`}
                >
                  <Icon name={isSaved ? 'check' : 'add'} size={16} />
                  {isSaved
                    ? (lang === 'es' ? 'Guardada' : 'Saved')
                    : isSaving
                      ? (lang === 'es' ? 'Guardando…' : 'Saving…')
                      : (lang === 'es' ? 'Guardar' : 'Save')}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
