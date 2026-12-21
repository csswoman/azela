'use client';

import React from 'react';
import type { NutritionTargets } from '@/lib/nutrition/targets';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { qualitativeHabitStatus } from '@/features/dashboard/todaySummary';

export interface DayIntake {
  protein: number;
  fat: number;
  calories: number;
}

interface TodayTargetsCardProps {
  targets: NutritionTargets;
  calorieGoal?: number | null;
  /** What the day already holds: logged meals plus the plate being built. */
  intake: DayIntake;
  /** Glasses of water logged today; null when water can't be logged (guests). */
  waterGlasses: number | null;
  onAddWater?: () => void;
  onRemoveWater?: () => void;
  hideNumbers?: boolean;
  language: 'es' | 'en';
}

const TONES = {
  rosa: { tile: 'bg-rosa-soft text-rosa', bar: 'bg-rosa' },
  verde: { tile: 'bg-verde-soft text-verde', bar: 'bg-verde' },
  agua: { tile: 'bg-agua-soft text-agua', bar: 'bg-agua' },
  durazno: { tile: 'bg-durazno-soft text-durazno', bar: 'bg-durazno' },
} as const;

/** "Domingo 29 de noviembre" / "Sunday, November 29". */
const todayLabel = (lang: 'es' | 'en') => {
  const text = new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'en-US', { weekday: 'long', day: 'numeric', month: 'long' })
    .format(new Date());
  const clean = lang === 'es' ? text.replace(',', '') : text;
  return clean.charAt(0).toUpperCase() + clean.slice(1);
};

const Stat: React.FC<{
  icon: string;
  tone: keyof typeof TONES;
  label: string;
  value: string;
  unit: string;
  pct: number;
  lead: string;
  note: string;
  info?: string;
  action?: React.ReactNode;
}> = ({ icon, tone, label, value, unit, pct, lead, note, info, action }) => (
  <div className="rounded-3xl bg-secondary p-4 flex flex-col gap-3 min-w-0">
    <div className="flex items-center gap-2.5 min-h-11">
      <span className={`size-9 shrink-0 rounded-xl inline-flex items-center justify-center ${TONES[tone].tile}`}>
        <Icon name={icon} size={18} weight="regular" />
      </span>
      <span className="text-sm sm:text-[15px] font-medium text-foreground min-w-0 text-balance leading-tight">{label}</span>
      {info && <InfoTooltip label={label} className="shrink-0">{info}</InfoTooltip>}
    </div>
    <div className="flex items-center justify-between gap-2 min-h-11">
      <p className="flex flex-wrap items-baseline gap-x-1.5 min-w-0">
        <span className={`text-[28px] sm:text-[32px] font-semibold tracking-[-0.025em] tabular-nums leading-none ${tone === 'rosa' ? 'text-vino' : 'text-foreground'}`}>{value}</span>
        <span className="text-sm text-muted-foreground">{unit}</span>
      </p>
      {action && <span className="shrink-0">{action}</span>}
    </div>
    <div className="h-1.5 w-full rounded-full bg-card overflow-hidden" aria-hidden="true">
      <div className={`h-full rounded-full transition-[width] duration-300 ${TONES[tone].bar}`} style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
    </div>
    <div className="text-sm leading-snug">
      <p className="font-semibold text-foreground tabular-nums">{lead}</p>
      <p className="text-muted-foreground text-pretty">{note}</p>
    </div>
  </div>
);

/** The day's protein, fat, water and energy targets with how much is already covered. */
export const TodayTargetsCard: React.FC<TodayTargetsCardProps> = ({
  targets,
  calorieGoal,
  intake,
  waterGlasses,
  onAddWater,
  onRemoveWater,
  hideNumbers = false,
  language,
}) => {
  const isEs = language === 'es';
  const t = (es: string, en: string) => (isEs ? es : en);
  const fmt = (n: number, digits = 0) => n.toLocaleString(isEs ? 'es-ES' : 'en-US', { maximumFractionDigits: digits });
  const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

  const protein = Math.round(intake.protein);
  const fat = Math.round(intake.fat);
  const kcal = Math.round(intake.calories);
  const glasses = waterGlasses ?? 0;
  const liters = glasses * 0.25;

  const waterButtons = waterGlasses !== null && onAddWater && (
    <span className="flex items-center gap-1">
      {glasses > 0 && onRemoveWater && (
        <button
          type="button"
          onClick={onRemoveWater}
          aria-label={hideNumbers ? t('Quitar agua', 'Remove water') : t('Quitar un vaso de agua', 'Remove a glass of water')}
          className="size-10 rounded-full text-muted-foreground hover:bg-card hover:text-foreground inline-flex items-center justify-center transition-colors cursor-pointer"
        >
          <Icon name="remove" size={16} weight="bold" />
        </button>
      )}
      <button
        type="button"
        onClick={onAddWater}
        aria-label={hideNumbers ? t('Registrar agua', 'Log water') : t('Sumar un vaso de agua', 'Add a glass of water')}
        className="size-11 rounded-full bg-card text-foreground hover:bg-accent shadow-xs inline-flex items-center justify-center transition-colors"
      >
        <Icon name="add" size={18} weight="bold" />
      </button>
    </span>
  );

  if (hideNumbers) {
    if (waterGlasses === null) return null;
    const status = qualitativeHabitStatus(glasses, targets.waterGlasses, language);
    return (
      <section aria-labelledby="today-hydration" className="bg-card rounded-3xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 min-w-0">
        <div className="flex items-center gap-3.5 min-w-0">
          <span className={`size-11 shrink-0 rounded-2xl inline-flex items-center justify-center ${TONES.agua.tile}`}>
            <Icon name="drop" size={20} weight="regular" />
          </span>
          <div className="min-w-0">
            <h2 id="today-hydration" className="text-foreground text-base sm:text-lg font-semibold tracking-tight text-balance">
              {t('Hidratación de hoy', 'Hydration today')}
            </h2>
            <p className="text-sm text-muted-foreground text-pretty">
              {status} · {t('Registra cuando tomes agua, sin metas numéricas', 'Log when you drink water, without numeric targets')}
            </p>
          </div>
        </div>
        {waterButtons}
      </section>
    );
  }

  return (
    <section aria-labelledby="today-targets" className="bg-card rounded-3xl p-5 sm:p-7 flex flex-col gap-5 min-w-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="today-targets" className="text-foreground text-lg sm:text-xl font-semibold tracking-tight text-balance">
            {t('Tus objetivos de hoy', 'Your targets today')}
          </h2>
          <p className="text-sm text-muted-foreground text-pretty mt-0.5">
            {t('Lo que llevas suma las comidas que registras y tu plato actual', 'What you have so far adds up the meals you log and your current plate')}
          </p>
        </div>
        <span className="inline-flex items-center min-h-10 px-4 rounded-full bg-secondary text-sm font-semibold text-foreground">
          {todayLabel(language)}
        </span>
      </div>

      <div className="grid grid-cols-1 min-[480px]:grid-cols-2 xl:grid-cols-4 gap-3">
        <Stat
          icon="sparkle"
          tone="rosa"
          label={t('Proteína', 'Protein')}
          value={fmt(targets.proteinGrams)}
          unit={t('g al día', 'g a day')}
          pct={pct(protein, targets.proteinGrams)}
          lead={t(`Llevas ${protein} g · ${pct(protein, targets.proteinGrams)}%`, `${protein} g so far · ${pct(protein, targets.proteinGrams)}%`)}
          note={t(`Rango ${targets.proteinRange[0]}–${targets.proteinRange[1]} g`, `Range ${targets.proteinRange[0]}–${targets.proteinRange[1]} g`)}
        />
        <Stat
          icon="eco"
          tone="verde"
          label={t('Grasas saludables', 'Healthy fats')}
          value={`≥${fmt(targets.fatGrams)}`}
          unit={t('g al día', 'g a day')}
          pct={pct(fat, targets.fatGrams)}
          lead={t(`Llevas ${fat} g · ${pct(fat, targets.fatGrams)}%`, `${fat} g so far · ${pct(fat, targets.fatGrams)}%`)}
          note={t('Aguacate, oliva, nueces', 'Avocado, olive oil, nuts')}
          info={t('Mínimo de 1 g por kilo para producir estrógenos y progesterona.', 'At least 1 g per kg to make estrogen and progesterone.')}
        />
        <Stat
          icon="drop"
          tone="agua"
          label={t('Agua', 'Water')}
          value={fmt(liters, 2)}
          unit={t(`de ${fmt(targets.waterLiters, 1)} L`, `of ${fmt(targets.waterLiters, 1)} L`)}
          pct={pct(glasses, targets.waterGlasses)}
          lead={t(`${glasses} de ${targets.waterGlasses} vasos`, `${glasses} of ${targets.waterGlasses} glasses`)}
          note={t('Vaso de 250 ml', '250 ml glass')}
          action={waterButtons}
        />
        <Stat
          icon="flame"
          tone="durazno"
          label={t('Energía', 'Energy')}
          value={`${calorieGoal ? '' : '~'}${fmt(calorieGoal ?? targets.maintenanceCalories)}`}
          unit={t('kcal al día', 'kcal a day')}
          pct={pct(kcal, calorieGoal ?? targets.maintenanceCalories)}
          lead={t(`Llevas ${fmt(kcal)} kcal`, `${fmt(kcal)} kcal so far`)}
          note={calorieGoal ? t('Tu meta diaria', 'Your daily goal') : t('Estimación, no límite', 'An estimate, not a limit')}
        />
      </div>
    </section>
  );
};
