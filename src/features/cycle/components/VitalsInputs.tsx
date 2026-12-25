import React from 'react';
import { Icon } from '@/components/ui/Icon';
import { arcPath, energyBolts, pointOnCircle, stepSleep } from '@/lib/cycle/dailyLogView';
import { cardTitle, focusRing, SleepWave, StressShape } from './logVisuals';

export type SleepQuality = 'restless' | 'solid' | 'deep';

type Lang = 'es' | 'en';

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
    clear: 'Quitar',
    tapToConfirm: 'Toca para confirmar',
    recorded: 'registradas',
    fromHealth: 'de tu registro de salud',
    qualityLabel: 'Calidad del sueño',
    of5: 'de 5',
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
    hrs: 'h',
    less: 'Fewer sleep hours',
    more: 'More sleep hours',
    confirmSleep: 'Confirm sleep hours',
    clearSleep: 'Clear sleep hours',
    clear: 'Clear',
    tapToConfirm: 'Tap to confirm',
    recorded: 'logged',
    fromHealth: 'from your health record',
    qualityLabel: 'Sleep quality',
    of5: 'of 5',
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

/** Five bolts that grow; every bolt up to the chosen one is filled. */
export const EnergyPicker: React.FC<{ lang: Lang; level: number; recorded: boolean; onChange: (level: number | null) => void }> = ({ lang, level, recorded, onChange }) => {
  const t = T[lang];
  const bolts = recorded ? energyBolts(level) : 0;
  return (
    <div className="flex h-full flex-col justify-between gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="log-energy-title" className={cardTitle}>{t.energy}</h2>
        <span className="text-sm font-semibold text-durazno-ink">{recorded ? `${bolts} ${t.of5}` : t.unrecorded}</span>
      </div>
      <div className="grid grid-cols-5 items-end" role="group" aria-labelledby="log-energy-title">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" aria-label={`${t.energy}: ${n} ${t.of5}`} aria-pressed={bolts === n} onClick={() => onChange(bolts === n ? null : n * 2)}
            className={`grid min-h-[92px] cursor-pointer place-items-end justify-items-center rounded-2xl pb-1 text-durazno ${focusRing}`}>
            <Icon name="bolt" size={36 + n * 9} weight={n <= bolts ? 'fill' : 'light'} />
          </button>
        ))}
      </div>
      <div className="flex justify-between text-[13px] text-muted-foreground"><span>{t.low}</span><span>{t.high}</span></div>
    </div>
  );
};

/** Hours on a 12-hour dial, on the night card. The suggested hours stay faint until confirmed. */
export const SleepDial: React.FC<{
  lang: Lang; hours: number; recorded: boolean; imported: boolean; onHoursChange: (hours: number | null) => void;
  quality: SleepQuality | null; onQualityChange: (quality: SleepQuality | null) => void;
}> = ({ lang, hours, recorded, imported, onHoursChange, quality, onQualityChange }) => {
  const t = T[lang];
  const label = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 }).format(hours);
  const turn = Math.min(hours, 11.99) / 12;
  const end = pointOnCircle(93, 93, 80, turn);
  const round = `grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 ${focusRing} focus-visible:outline-white`;
  return (
    <div className="flex h-full flex-col gap-4 text-white">
      <div className="flex min-h-6 items-center justify-between gap-3">
        <h2 id="log-sleep-title" className={cardTitle}>{t.sleep}</h2>
        {recorded && (
          <button type="button" onClick={() => onHoursChange(null)} aria-label={t.clearSleep}
            className={`-my-3 min-h-11 cursor-pointer text-sm font-semibold underline underline-offset-4 ${focusRing} focus-visible:outline-white`}>{t.clear}</button>
        )}
      </div>
      <div className="my-auto flex items-center justify-center gap-2.5">
        <button type="button" onClick={() => onHoursChange(stepSleep(hours, -0.5))} aria-label={t.less} className={round}><Icon name="remove" size={20} /></button>
        <button type="button" onClick={() => { if (!recorded) onHoursChange(hours); }} aria-pressed={recorded}
          aria-label={recorded ? `${label} ${t.hrs}, ${t.recorded}` : `${t.confirmSleep}: ${label} ${t.hrs}`}
          className={`relative grid size-[186px] shrink-0 cursor-pointer place-content-center rounded-full text-center ${focusRing} focus-visible:outline-white`}>
          <svg viewBox="0 0 186 186" aria-hidden="true" fill="none" className="absolute inset-0 size-full">
            <circle cx="93" cy="93" r="80" stroke="#fff" strokeOpacity=".16" strokeWidth="14" />
            {Array.from({ length: 12 }, (_, i) => {
              const p = pointOnCircle(93, 93, 66, i / 12);
              return <circle key={i} cx={p.x} cy={p.y} r={i % 3 ? 1.3 : 2.4} fill="#fff" fillOpacity=".6" />;
            })}
            {hours > 0 && (
              <>
                <path d={arcPath(93, 93, 80, 0, turn)} stroke="#C9AEEB" strokeWidth="14" strokeLinecap="round" strokeOpacity={recorded || imported ? 1 : 0.45} />
                <circle cx={end.x} cy={end.y} r="11" fill="#fff" />
              </>
            )}
          </svg>
          <span className={`relative text-[44px] font-semibold leading-none tracking-[-0.045em] tabular-nums ${recorded || imported ? '' : 'opacity-70'}`}>{label}<small className="text-xl tracking-normal text-inherit"> {t.hrs}</small></span>
          <span className="relative mx-auto mt-1 max-w-[104px] text-[13px] leading-tight text-white/90">{recorded ? t.recorded : imported ? t.fromHealth : t.tapToConfirm}</span>
        </button>
        <button type="button" onClick={() => onHoursChange(stepSleep(hours, 0.5))} aria-label={t.more} className={round}><Icon name="add" size={20} /></button>
      </div>
      <div className="grid grid-cols-3 gap-1" role="group" aria-label={t.qualityLabel}>
        {(['restless', 'solid', 'deep'] as const).map((q) => {
          const on = quality === q;
          return (
            <button key={q} type="button" aria-pressed={on} onClick={() => onQualityChange(on ? null : q)}
              className={`grid cursor-pointer justify-items-center gap-1 rounded-2xl py-2.5 text-sm transition-colors ${focusRing} focus-visible:outline-white ${on ? 'bg-white font-semibold text-[#2A1A22]' : 'font-medium hover:bg-white/10'}`}>
              <SleepWave quality={q} className={`h-[26px] w-[62px] ${on ? 'text-[#8E6BBF]' : 'text-[#D9C8F0]'}`} />
              {t.quality[q]}
            </button>
          );
        })}
      </div>
    </div>
  );
};

/** Three shapes that go from smooth to spiky. */
export const StressPicker: React.FC<{ lang: Lang; stress: number | null; onChange: (stress: number | null) => void }> = ({ lang, stress, onChange }) => {
  const t = T[lang];
  return (
    <div className="flex h-full flex-wrap items-center justify-between gap-x-5 gap-y-2.5">
      <div>
        <h2 id="log-stress-title" className={cardTitle}>{t.stress}</h2>
        <p className="mt-1 text-sm font-semibold text-agua-ink">{stress ? STRESS_LABELS[lang][stress] : t.unrecorded}</p>
      </div>
      <div className="flex max-w-[360px] flex-[1_1_240px] gap-1.5" role="group" aria-labelledby="log-stress-title">
        {t.stressLevels.map(({ value, label }) => {
          const on = stress === value;
          return (
            <button key={value} type="button" aria-pressed={on} onClick={() => onChange(on ? null : value)}
              className={`grid flex-1 cursor-pointer justify-items-center gap-0.5 rounded-2xl text-sm ${focusRing} ${on ? 'font-semibold text-agua-ink' : 'font-medium text-foreground'}`}>
              <StressShape level={value} filled={on} className="size-[72px]" />
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
};
