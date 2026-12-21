'use client';
import React from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';

interface DifficultDayBannerProps {
  active: boolean;
  suggested: boolean;
  lang: 'es' | 'en';
  onEnter: (source: 'manual' | 'suggested') => void;
  onExit: () => void;
}

/**
 * Difficult day mode control & calm panel (Fase 5).
 * Reduces noise, hides non-essential goals, keeps minimal logging & rest options, and allows exiting anytime.
 */
export const DifficultDayBanner: React.FC<DifficultDayBannerProps> = ({
  active,
  suggested,
  lang,
  onEnter,
  onExit,
}) => {
  const es = lang === 'es';

  if (active) {
    return (
      <section
        role="status"
        className="rounded-card bg-durazno-soft border border-durazno/40 p-5 sm:p-6 flex flex-col gap-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 className="text-durazno-ink text-lg font-semibold tracking-tight flex items-center gap-2">
              <Icon name="bedtime" size={20} />
              {es ? 'Modo de días difíciles activo' : 'Difficult day mode is on'}
            </h2>
            <p className="text-sm text-foreground/85 leading-relaxed">
              {es
                ? 'Ocultamos objetivos y contenido extra para que hoy te concentres solo en descansar y lo esencial.'
                : 'Goals and extra content are hidden so today you can focus only on rest and essentials.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onExit}
            className="min-h-10 px-4 rounded-full bg-card border border-border text-xs sm:text-sm font-semibold text-foreground hover:bg-secondary transition-colors cursor-pointer shrink-0"
          >
            {es ? 'Salir de este modo' : 'Exit this mode'}
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/log"
            className="min-h-10 px-4 rounded-full bg-primary hover:bg-primary-hover text-primary-foreground text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
          >
            <Icon name="edit_calendar" size={16} />
            {es ? 'Registro mínimo' : 'Minimal check-in'}
          </Link>
          <Link
            href="/period-history#pain-relief"
            className="min-h-10 px-4 rounded-full bg-card border border-border text-foreground text-xs sm:text-sm font-medium inline-flex items-center gap-1.5"
          >
            <Icon name="healing" size={16} />
            {es ? 'Alivio y descanso' : 'Relief & rest'}
          </Link>
          <Link
            href="/visit"
            className="min-h-10 px-4 rounded-full bg-card border border-border text-foreground text-xs sm:text-sm font-medium inline-flex items-center gap-1.5"
          >
            <Icon name="medical_services" size={16} />
            {es ? 'Si necesitas consultar' : 'Visit info'}
          </Link>
        </div>
      </section>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-card border border-border px-4 py-3">
      <p className="text-xs sm:text-sm text-muted-foreground">
        {suggested
          ? (es
              ? 'Hoy parece un día intenso. ¿Quieres activar el modo de días difíciles?'
              : 'Today looks intense. Want to switch to difficult day mode?')
          : (es
              ? 'Si hoy cuesta más de lo normal, puedes simplificar la pantalla.'
              : 'If today feels heavier than usual, you can simplify this view.')}
      </p>
      <button
        type="button"
        onClick={() => onEnter(suggested ? 'suggested' : 'manual')}
        className={`min-h-10 px-4 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer shrink-0 ${
          suggested
            ? 'bg-durazno-soft text-durazno-ink border border-durazno/40'
            : 'bg-secondary text-foreground hover:bg-segmented'
        }`}
      >
        {es ? 'Modo días difíciles' : 'Difficult day mode'}
      </button>
    </div>
  );
};
