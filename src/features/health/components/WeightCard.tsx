'use client';

import React from 'react';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';

interface WeightCardProps {
  weightKg: number;
  onWeightChange: (kg: number) => void;
  heightCm?: number;
  onHeightChange: (cm: number | undefined) => void;
  /** Weight the protein target is calculated on, when it differs from the current weight. */
  referenceKg?: number | null;
  lastLogged: { value: number; date: string } | null;
  /** Signed-in users can save the weight to their progress. */
  canSave: boolean;
  saving: boolean;
  saved: boolean;
  error?: string | null;
  today: string;
  onSave: () => void;
  onOpenProgress?: () => void;
  language: 'es' | 'en';
}

const clampWeight = (kg: number) => Math.max(30, Math.min(250, Math.round(kg * 10) / 10));
const clampHeight = (cm: number) => Math.max(120, Math.min(220, Math.round(cm)));

/** Weight and height that drive the targets, with a button to save today's weight. */
export const WeightCard: React.FC<WeightCardProps> = ({
  weightKg,
  onWeightChange,
  heightCm,
  onHeightChange,
  referenceKg,
  lastLogged,
  canSave,
  saving,
  saved,
  error,
  today,
  onSave,
  onOpenProgress,
  language,
}) => {
  const isEs = language === 'es';
  const t = (es: string, en: string) => (isEs ? es : en);
  const fmt = (n: number) => n.toLocaleString(isEs ? 'es-ES' : 'en-US', { maximumFractionDigits: 1 });
  const shortDate = (iso: string) => iso.split('-').reverse().slice(0, 2).join('/');

  const status = !canSave
    ? t('Prueba con tu peso; crea una cuenta para guardarlo.', 'Try your weight; create an account to save it.')
    : !lastLogged
      ? t('Aún no lo has guardado. El primero será tu punto de inicio.', 'Not saved yet. The first one is your starting point.')
      : lastLogged.value === weightKg
        ? t('Igual que tu último registro', 'Same as your last entry')
        : t(`Último registro: ${fmt(lastLogged.value)} kg, el ${shortDate(lastLogged.date)}`, `Last entry: ${fmt(lastLogged.value)} kg, on ${shortDate(lastLogged.date)}`);
  const alreadySavedToday = !!lastLogged && lastLogged.value === weightKg && lastLogged.date === today;

  const bigStep = 'size-12 shrink-0 rounded-full bg-card shadow-xs hover:bg-accent text-foreground inline-flex items-center justify-center transition-colors';
  const smallStep = 'size-10 shrink-0 rounded-full bg-card shadow-xs hover:bg-accent text-foreground inline-flex items-center justify-center transition-colors';

  return (
    <section aria-labelledby="weight-title" className="bg-card rounded-3xl p-5 sm:p-7 flex flex-col gap-4 min-w-0">
      <div className="flex items-center justify-between gap-2">
        <h2 id="weight-title" className="text-foreground text-lg sm:text-xl font-semibold tracking-tight">{t('Tu peso', 'Your weight')}</h2>
        <InfoTooltip label={t('Para qué sirve tu peso', 'What your weight is for')}>
          {t(
            'Tu peso y tu estatura calculan la proteína, el agua y la energía. Con más peso usamos un peso de referencia para que las metas sean realistas.',
            'Your weight and height set protein, water and energy. At higher weights we use a reference weight so targets stay realistic.'
          )}
        </InfoTooltip>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2 rounded-full bg-secondary p-2">
          <button type="button" onClick={() => onWeightChange(clampWeight(weightKg - 1))} aria-label={t('Disminuir peso', 'Decrease weight')} className={bigStep}>
            <Icon name="remove" size={18} weight="bold" />
          </button>
          <label className="flex items-baseline justify-center gap-1 min-w-0">
            <span className="sr-only">{t('Peso en kilogramos', 'Weight in kilograms')}</span>
            <input
              type="number"
              min="30"
              max="250"
              step="0.5"
              inputMode="decimal"
              value={weightKg || ''}
              onChange={(e) => { const v = parseFloat(e.target.value); if (!isNaN(v)) onWeightChange(v); }}
              className="w-24 min-w-0 text-right text-[28px] sm:text-[32px] font-semibold tracking-[-0.025em] text-foreground tabular-nums bg-transparent rounded-lg focus:outline-none focus:ring-2 focus:ring-primary [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <span className="text-base text-muted-foreground">kg</span>
          </label>
          <button type="button" onClick={() => onWeightChange(clampWeight(weightKg + 1))} aria-label={t('Aumentar peso', 'Increase weight')} className={bigStep}>
            <Icon name="add" size={18} weight="bold" />
          </button>
        </div>
        <p className="text-sm text-muted-foreground text-center text-pretty">{status}</p>
      </div>

      <div className="flex items-center justify-between gap-2 rounded-full bg-secondary p-1.5 pl-5">
        <label htmlFor="height-cm" className="text-base text-muted-foreground">{t('Altura', 'Height')}</label>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => onHeightChange(clampHeight((heightCm ?? 161) - 1))} aria-label={t('Disminuir altura', 'Decrease height')} className={smallStep}>
            <Icon name="remove" size={16} weight="bold" />
          </button>
          <span className="flex items-baseline gap-1 px-1">
            <input
              id="height-cm"
              type="number"
              min="120"
              max="220"
              step="1"
              inputMode="numeric"
              placeholder="160"
              value={heightCm ?? ''}
              onChange={(e) => { const v = parseFloat(e.target.value); onHeightChange(Number.isFinite(v) && v > 0 ? v : undefined); }}
              className="w-11 text-right text-base font-semibold text-foreground tabular-nums bg-transparent placeholder:font-normal placeholder:text-muted-foreground rounded focus:outline-none focus:ring-2 focus:ring-primary [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <span className="text-base font-semibold text-foreground">cm</span>
          </span>
          <button type="button" onClick={() => onHeightChange(clampHeight((heightCm ?? 159) + 1))} aria-label={t('Aumentar altura', 'Increase height')} className={smallStep}>
            <Icon name="add" size={16} weight="bold" />
          </button>
        </div>
      </div>

      {referenceKg ? (
        <p className="text-sm text-muted-foreground">
          {t('Peso de referencia: ', 'Reference weight: ')}
          <strong className="font-semibold text-foreground tabular-nums">{fmt(referenceKg)} kg</strong>
        </p>
      ) : !heightCm && weightKg >= 75 ? (
        <p className="text-sm text-muted-foreground text-pretty">
          {t('Con tu altura la meta se ajusta a tu cuerpo y no solo a tu peso.', 'With your height the target fits your body, not just your weight.')}
        </p>
      ) : null}

      {canSave && (
        <div className="flex items-center gap-2">
          {saved ? (
            <p role="status" className="flex-1 min-h-14 rounded-full bg-verde-soft text-leaf font-semibold inline-flex items-center justify-center gap-2">
              <Icon name="check" size={18} weight="bold" />
              {t('Guardado en tu progreso', 'Saved to your progress')}
            </p>
          ) : (
            <button
              type="button"
              onClick={onSave}
              disabled={saving || alreadySavedToday || weightKg < 30}
              className="flex-1 min-h-14 rounded-full bg-vino text-card font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              {saving
                ? t('Guardando…', 'Saving…')
                : alreadySavedToday
                  ? t('Guardado hoy', 'Saved today')
                  : lastLogged?.date === today
                    ? t('Corregir peso de hoy', 'Correct today’s weight')
                    : t('Guardar peso', 'Save weight')}
            </button>
          )}
          {onOpenProgress && (
            <button
              type="button"
              onClick={onOpenProgress}
              aria-label={t('Ver mi progreso', 'View my progress')}
              title={t('Ver mi progreso', 'View my progress')}
              className="size-14 shrink-0 rounded-full bg-secondary hover:bg-accent text-foreground inline-flex items-center justify-center transition-colors"
            >
              <Icon name="show_chart" size={20} weight="regular" />
            </button>
          )}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </section>
  );
};
