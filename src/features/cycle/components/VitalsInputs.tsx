import React from 'react';

export type SleepQuality = 'restless' | 'solid' | 'deep';

interface VitalsInputsProps {
  energyLevel: number;
  onEnergyLevelChange: (level: number | null) => void;
  sleepHours: number;
  energyRecorded?: boolean;
  sleepRecorded?: boolean;
  onSleepHoursChange: (hours: number | null) => void;
  sleepQuality: SleepQuality | null;
  onSleepQualityChange: (quality: SleepQuality | null) => void;
  stress: number | null;
  onStressChange: (stress: number | null) => void;
  lang?: 'es' | 'en';
}

const T = {
  es: {
    energy: 'Energía',
    unrecorded: 'Sin registrar',
    low: 'Agotada',
    high: 'Con mucha energía',
    sleep: 'Sueño',
    hrs: 'h',
    less: 'Menos horas de sueño',
    more: 'Más horas de sueño',
    confirmSleep: 'Confirmar horas de sueño',
    clearSleep: 'Quitar horas de sueño',
    quality: { restless: 'Inquieto', solid: 'Normal', deep: 'Profundo' },
    stress: 'Estrés',
    stressLevels: [
      { value: 1, label: 'Bajo' },
      { value: 2, label: 'Medio' },
      { value: 3, label: 'Alto' },
    ],
  },
  en: {
    energy: 'Energy',
    unrecorded: 'Not recorded',
    low: 'Exhausted',
    high: 'Energized',
    sleep: 'Sleep',
    hrs: 'hrs',
    less: 'Fewer sleep hours',
    more: 'More sleep hours',
    confirmSleep: 'Confirm sleep hours',
    clearSleep: 'Clear sleep hours',
    quality: { restless: 'Restless', solid: 'Normal', deep: 'Deep' },
    stress: 'Stress',
    stressLevels: [
      { value: 1, label: 'Low' },
      { value: 2, label: 'Medium' },
      { value: 3, label: 'High' },
    ],
  },
} as const;

export const SLEEP_QUALITY_LABELS: Record<'es' | 'en', Record<SleepQuality, string>> = {
  es: T.es.quality,
  en: T.en.quality,
};

export const STRESS_LABELS: Record<'es' | 'en', Record<number, string>> = {
  es: { 1: 'Bajo', 2: 'Medio', 3: 'Alto' },
  en: { 1: 'Low', 2: 'Medium', 3: 'High' },
};

/** Energy blocks (1–5 mapped to 1–10), sleep stepper + quality pills, and stress pills. */
export const VitalsInputs: React.FC<VitalsInputsProps> = ({
  energyLevel,
  onEnergyLevelChange,
  sleepHours,
  energyRecorded = true,
  sleepRecorded = true,
  onSleepHoursChange,
  sleepQuality,
  onSleepQualityChange,
  stress,
  onStressChange,
  lang = 'en',
}) => {
  const t = T[lang];
  const filledBlocks = energyRecorded ? Math.max(1, Math.min(5, Math.ceil(energyLevel / 2))) : 0;
  const sleepLabel = lang === 'es' ? String(sleepHours).replace('.', ',') : String(sleepHours);

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
        {/* Energy 5-block selector */}
        <section className="flex flex-col gap-2.5" aria-labelledby="log-energy-title">
          <div className="flex items-center justify-between gap-2">
            <h3 id="log-energy-title" className="text-sm font-semibold text-foreground">
              {t.energy}
            </h3>
            <span className="text-xs font-medium text-vino tabular-nums">
              {energyRecorded ? `${filledBlocks}/5` : t.unrecorded}
            </span>
          </div>
          <div className="grid grid-cols-5 gap-2" role="group" aria-labelledby="log-energy-title">
            {[1, 2, 3, 4, 5].map((block) => {
              const active = block <= filledBlocks;
              return (
                <button
                  key={block}
                  type="button"
                  aria-label={`${t.energy} ${block}/5`}
                  aria-pressed={energyRecorded && filledBlocks === block}
                  onClick={() => onEnergyLevelChange(energyRecorded && filledBlocks === block ? null : block * 2)}
                  className={`min-h-[44px] rounded-xl border-[1.5px] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                    active
                      ? 'bg-rosa border-rosa'
                      : 'bg-rosa-soft/55 dark:bg-muted border-transparent hover:border-rosa/40'
                  }`}
                />
              );
            })}
          </div>
          <div className="flex justify-between text-xs text-text-tertiary">
            <span>{t.low}</span>
            <span>{t.high}</span>
          </div>
        </section>

        {/* Sleep stepper + quality */}
        <section className="flex flex-col gap-2.5" aria-labelledby="log-sleep-title">
          <div className="flex items-center justify-between gap-3">
            <h3 id="log-sleep-title" className="text-sm font-semibold text-foreground">
              {t.sleep}
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onSleepHoursChange(Math.max(0, Math.round((sleepHours - 0.5) * 2) / 2))}
                aria-label={t.less}
                className="size-10 shrink-0 rounded-full border border-border-separator bg-card hover:bg-muted flex items-center justify-center text-foreground transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">remove</span>
              </button>
              <button
                type="button"
                onClick={() => onSleepHoursChange(sleepRecorded ? null : sleepHours)}
                aria-label={`${sleepRecorded ? t.clearSleep : t.confirmSleep}: ${sleepLabel} ${t.hrs}`}
                aria-pressed={sleepRecorded}
                className={`min-w-[64px] min-h-10 px-3 rounded-full text-center text-sm font-semibold tabular-nums border-[1.5px] transition-colors cursor-pointer ${
                  sleepRecorded
                    ? 'bg-rosa-soft border-rosa text-vino'
                    : 'bg-muted/50 border-dashed border-border-separator text-muted-foreground hover:bg-muted'
                }`}
              >
                {sleepLabel} {t.hrs}
              </button>
              <button
                type="button"
                onClick={() => onSleepHoursChange(Math.min(24, Math.round((sleepHours + 0.5) * 2) / 2))}
                aria-label={t.more}
                className="size-10 shrink-0 rounded-full border border-border-separator bg-card hover:bg-muted flex items-center justify-center text-foreground transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add</span>
              </button>
              {sleepRecorded && (
                <button
                  type="button"
                  onClick={() => onSleepHoursChange(null)}
                  aria-label={t.clearSleep}
                  className="size-10 shrink-0 rounded-full text-muted-foreground hover:bg-muted hover:text-foreground flex items-center justify-center transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2" role="group" aria-labelledby="log-sleep-title">
            {(['restless', 'solid', 'deep'] as const).map((quality) => {
              const active = sleepQuality === quality;
              return (
                <button
                  key={quality}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSleepQualityChange(active ? null : quality)}
                  className={`min-h-10 px-2 rounded-full text-sm font-medium border-[1.5px] transition-colors cursor-pointer ${
                    active
                      ? 'bg-rosa-soft border-rosa text-vino font-semibold'
                      : 'bg-muted border-transparent text-foreground hover:bg-segmented'
                  }`}
                >
                  {t.quality[quality]}
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Stress row */}
      <div className="flex flex-wrap items-center gap-2.5" role="group" aria-labelledby="log-stress-title">
        <span id="log-stress-title" className="text-sm font-semibold text-foreground mr-2">
          {t.stress}
        </span>
        {t.stressLevels.map(({ value, label }) => {
          const active = stress === value;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={active}
              onClick={() => onStressChange(active ? null : value)}
              className={`min-h-10 px-5 rounded-full text-sm font-medium border-[1.5px] transition-colors cursor-pointer ${
                active
                  ? 'bg-rosa-soft border-rosa text-vino font-semibold'
                  : 'bg-muted border-transparent text-foreground hover:bg-segmented'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
};
