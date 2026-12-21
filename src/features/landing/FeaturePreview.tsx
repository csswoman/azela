'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import { Icon } from '@/components/ui/Icon';
import { Logo } from '@/components/ui/Logo';
import { Rings } from '@/features/dashboard/components/TodayRings';
import type { ShowcaseFeature } from './landingContent';

export type Feature = ShowcaseFeature;
type Lang = 'es' | 'en';

/*
 * Landing demos rendered with the app's own Tailwind tokens (inside .app-surface,
 * which restores the app palette over the landing campaign palette). The cycle card
 * is the real dashboard component fed with the same sample cycle guests see.
 */

const pill = 'inline-flex items-center justify-center gap-1.5 min-h-10 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer';
const pillMuted = `${pill} bg-muted text-foreground hover:bg-segmented`;

function Screen({ children, lang, title, subtitle, action }: { children: ReactNode; lang: Lang; title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="bg-card p-3 flex flex-col gap-2.5 text-foreground min-w-0 flex-1">
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5 font-semibold text-foreground shrink-0"><Logo size={16} />Azela</span>
        {action ?? <span className="truncate">{lang === 'es' ? 'Ejemplo' : 'Sample'}</span>}
      </div>
      <div className="min-w-0">
        <h3 className="text-foreground text-[15px] font-semibold tracking-tight leading-tight">{title}</h3>
        {subtitle && <p className="text-xs text-muted-foreground mt-0.5 leading-snug">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

function Row({ icon, tone, label, value, action }: { icon: string; tone: string; label: string; value: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 min-w-0">
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <span className={`size-9 rounded-lg flex items-center justify-center shrink-0 ${tone}`} aria-hidden="true"><Icon name={icon} size={17} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-muted-foreground leading-snug truncate">{label}</p>
          <p className="text-[13px] font-semibold text-foreground leading-snug truncate">{value}</p>
        </div>
      </div>
      {action}
    </div>
  );
}

function Segmented<T extends string | number>({ label, options, value, onChange }: { label: string; options: { value: T; label: string; icon?: string }[]; value: T; onChange: (value: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 rounded-xl bg-muted p-1">
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={`flex-1 min-w-0 inline-flex items-center justify-center gap-1 min-h-8 px-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer truncate ${value === option.value ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'}`}
        >
          {option.icon && <Icon name={option.icon} size={14} />}{option.label}
        </button>
      ))}
    </div>
  );
}

/** `task` rows strike through when done; selection rows (PDF sections) just stay checked. */
function CheckRow({ checked, onChange, label, detail, task = true, className = '' }: { checked: boolean; onChange: () => void; label: string; detail?: ReactNode; task?: boolean; className?: string }) {
  return (
    <label className={`flex items-center gap-2.5 min-h-9 rounded-lg bg-muted px-2.5 py-1.5 cursor-pointer transition-colors min-w-0 ${checked && task ? 'bg-verde-soft/60' : ''} ${className}`}>
      <input type="checkbox" checked={checked} onChange={onChange} className="sr-only peer" />
      <span className={`size-4.5 rounded-md grid place-items-center shrink-0 transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-foreground ${checked ? (task ? 'bg-verde text-[var(--color-on-accent)]' : 'bg-primary text-primary-foreground') : 'border-[1.5px] border-border-empty bg-card'}`} aria-hidden="true">
        {checked && <Icon name="check" size={13} weight="bold" />}
      </span>
      <span className={`flex-1 min-w-0 text-xs leading-snug truncate ${checked && task ? 'text-muted-foreground line-through decoration-1' : 'text-foreground'}`}>{label}</span>
      {detail}
    </label>
  );
}

function Note({ children }: { children: ReactNode }) {
  return <p className="flex gap-1.5 text-xs text-muted-foreground leading-snug"><Icon name="info" size={14} className="mt-px shrink-0" />{children}</p>;
}

/* ---------- PMOS: today's status (mirrors PmosTodayBar + symptom grid) ---------- */
const SEVERITY = {
  es: ['Sin marcar', 'Leve', 'Moderada', 'Intensa'],
  en: ['Not rated', 'Mild', 'Moderate', 'Severe'],
};
const SEVERITY_TONE = ['bg-muted text-muted-foreground', 'bg-rosa-soft text-vino', 'bg-durazno-soft text-durazno-ink', 'bg-vino text-[var(--color-on-accent)]'];

const LAB_MARKERS = {
  glucose: {
    es: 'Glucosa', en: 'Glucose', unit: 'mg/dL', tone: 'text-agua-ink bg-agua-soft', stroke: 'var(--agua)',
    points: [104, 99, 96, 92], dates: ['Ago', 'Sep', 'Oct', 'Nov'],
  },
  homa: {
    es: 'HOMA-IR', en: 'HOMA-IR', unit: '', tone: 'text-lila-ink bg-lila-soft', stroke: 'var(--lila)',
    points: [2.9, 2.6, 2.3, 2.1], dates: ['Ago', 'Sep', 'Oct', 'Nov'],
  },
  androgens: {
    es: 'Andrógenos', en: 'Androgens', unit: 'ng/dL', tone: 'text-vino bg-rosa-soft', stroke: 'var(--rosa)',
    points: [58, 54, 49, 46], dates: ['Ago', 'Sep', 'Oct', 'Nov'],
  },
} as const;

function PmosDemo({ lang }: { lang: Lang }) {
  const es = lang === 'es';
  const symptoms = es ? ['Fatiga', 'Acné', 'Antojos', 'Hinchazón'] : ['Fatigue', 'Acne', 'Cravings', 'Bloating'];
  const [levels, setLevels] = useState([1, 0, 2, 0]);
  const [taken, setTaken] = useState(false);
  const [marker, setMarker] = useState<keyof typeof LAB_MARKERS>('glucose');
  const active = levels.map((level, i) => ({ level, name: symptoms[i] })).filter((s) => s.level > 0).sort((a, b) => b.level - a.level);
  const summary = active.length === 0
    ? (es ? 'Sin evaluar' : 'Not rated')
    : active.slice(0, 2).map((s) => `${s.name} (${SEVERITY[lang][s.level].toLowerCase()})`).join(' · ');
  const lab = LAB_MARKERS[marker];
  const minVal = Math.min(...lab.points);
  const maxVal = Math.max(...lab.points);
  const span = maxVal - minVal || 1;
  const coords = lab.points.map((v, i) => `${16 + i * 62},${34 - ((v - minVal) / span) * 22}`).join(' ');

  return (
    <Screen lang={lang} title={es ? 'SOMP hoy' : 'PMOS today'} subtitle={es ? 'Síntomas, tomas y evolución.' : 'Symptoms, doses & trends.'}>
      <div className="border-y border-border-separator py-2.5 flex flex-col gap-2">
        <Row icon="monitor_heart" tone="bg-rosa-soft text-vino" label={es ? 'Síntomas' : 'Symptoms'} value={<span aria-live="polite">{summary}</span>} />
        <div className="h-px bg-border-separator" />
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <span className="size-9 rounded-lg flex items-center justify-center shrink-0 bg-verde-soft text-verde-ink" aria-hidden="true"><Icon name="medication" size={17} /></span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-muted-foreground truncate">{es ? 'Tomas hoy' : 'Doses today'}</p>
              <p className="text-[13px] font-semibold text-foreground tabular-nums truncate" aria-live="polite">{taken ? (es ? '2 de 2 listas' : '2 of 2 done') : (es ? '1 de 2' : '1 of 2')}</p>
            </div>
          </div>
          <button type="button" onClick={() => setTaken((v) => !v)} aria-pressed={taken} className={`${pill} shrink-0 ${taken ? 'bg-muted text-foreground hover:bg-segmented' : 'bg-verde-soft text-verde-ink hover:opacity-90'}`}>
            <Icon name={taken ? 'remove' : 'check'} size={14} />{taken ? (es ? 'Listo' : 'Done') : '20:00'}
          </button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-1.5" role="group" aria-label={es ? 'Síntomas de ejemplo' : 'Sample symptoms'}>
        {symptoms.map((name, i) => (
          <button
            key={name}
            type="button"
            onClick={() => setLevels((old) => old.map((v, n) => (n === i ? (v + 1) % 4 : v)))}
            aria-label={`${name}: ${SEVERITY[lang][levels[i]]}`}
            className={`min-h-10 rounded-lg px-2.5 py-1.5 text-left flex flex-col justify-center transition-colors cursor-pointer min-w-0 ${SEVERITY_TONE[levels[i]]}`}
          >
            <span className="text-[13px] font-semibold leading-tight truncate">{name}</span>
            <span className="text-xs leading-tight opacity-90 truncate">{SEVERITY[lang][levels[i]]}</span>
          </button>
        ))}
      </div>
      <div className="border-t border-border-separator pt-2.5 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <span className="text-xs font-semibold text-foreground truncate">{es ? 'Laboratorio' : 'Lab trends'}</span>
          <span className={`rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums shrink-0 ${lab.tone}`}>{lab.points[0]} → {lab.points[3]} {lab.unit}</span>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={es ? 'Marcadores' : 'Markers'}>
          {(Object.keys(LAB_MARKERS) as (keyof typeof LAB_MARKERS)[]).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={marker === k}
              onClick={() => setMarker(k)}
              className={`min-h-10 rounded-md px-2.5 text-xs font-medium cursor-pointer transition-colors ${marker === k ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground hover:text-foreground'}`}
            >
              {LAB_MARKERS[k][lang]}
            </button>
          ))}
        </div>
        <svg viewBox="0 0 220 42" className="w-full h-10 overflow-visible" aria-hidden="true">
          <polyline fill="none" stroke={lab.stroke} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points={coords} />
          {lab.points.map((v, i) => (
            <circle key={lab.dates[i]} cx={16 + i * 62} cy={34 - ((v - minVal) / span) * 22} r="3.5" fill={lab.stroke} />
          ))}
        </svg>
      </div>
      <div className="border-t border-border-separator pt-2.5 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-foreground">{es ? 'Antes y después · 28 d' : 'Before & after · 28 d'}</span>
          <span className="rounded-md bg-verde-soft text-verde-ink px-2 py-0.5 text-xs font-medium">{es ? 'Inositol' : 'Inositol'}</span>
        </div>
        <div className="grid grid-cols-2 gap-3 pt-1">
          <div>
            <p className="text-xs leading-tight text-muted-foreground">{es ? 'Fatiga' : 'Fatigue'}</p>
            <p className="text-xs leading-tight font-semibold text-foreground tabular-nums mt-0.5">{es ? 'Moderada → Leve' : 'Moderate → Mild'}</p>
          </div>
          <div>
            <p className="text-xs leading-tight text-muted-foreground">{es ? 'Antojos' : 'Cravings'}</p>
            <p className="text-xs leading-tight font-semibold text-foreground tabular-nums mt-0.5">n = 14 / 16 d</p>
          </div>
        </div>
      </div>
      <Note>{es ? 'Lo que dejas en blanco no cuenta como cero.' : 'Unrated items never count as zero.'}</Note>
    </Screen>
  );
}

/* ---------- Cycle: phone-native interactive cycle phases + correlation ---------- */
const PHASES = [
  {
    key: 'menstrual', icon: 'water_drop', days: '1–5', tone: 'bg-rosa-soft text-vino border-rosa',
    es: { name: 'Menstrual', tip: 'Prioriza descanso, hidratación y comidas tibias.', corr: 'Fatiga y cólicos más frecuentes' },
    en: { name: 'Menstrual', tip: 'Prioritize rest, hydration and warm meals.', corr: 'Fatigue and cramps more common' },
  },
  {
    key: 'follicular', icon: 'spa', days: '6–13', tone: 'bg-verde-soft text-verde-ink border-verde',
    es: { name: 'Folicular', tip: 'Buen momento para fuerza suave y fibra.', corr: 'Energía en ascenso gradual' },
    en: { name: 'Follicular', tip: 'Good window for gentle strength and fiber.', corr: 'Energy rising gradually' },
  },
  {
    key: 'ovulation', icon: 'wb_sunny', days: '14–15', tone: 'bg-rosa-soft text-vino border-rosa',
    es: { name: 'Ovulación', tip: 'Mantén proteína constante en cada comida.', corr: 'Mayor claridad y tolerancia al esfuerzo' },
    en: { name: 'Ovulation', tip: 'Keep protein steady at every meal.', corr: 'Higher clarity and effort tolerance' },
  },
  {
    key: 'luteal', icon: 'bedtime', days: '16–28', tone: 'bg-durazno-soft text-durazno-ink border-durazno',
    es: { name: 'Lútea', tip: 'Estabiliza glucosa y cuida tus horas de sueño.', corr: 'Antojos y cansancio suelen subir' },
    en: { name: 'Luteal', tip: 'Stabilize blood sugar and protect sleep.', corr: 'Cravings and tiredness often rise' },
  },
] as const;

function CycleDemo({ lang }: { lang: Lang }) {
  const es = lang === 'es';
  const [selected, setSelected] = useState(3);
  const active = PHASES[selected];
  const r = 44;
  const c = 2 * Math.PI * r;
  return (
    <Screen
      lang={lang}
      title={es ? 'Tu ciclo hoy' : 'Your cycle today'}
      subtitle={es ? 'Confianza baja · ciclos de 29–41 d' : 'Low confidence · 29–41 d cycles'}
      action={<span className="rounded-md bg-rosa-soft text-vino px-2 py-0.5 text-xs font-semibold shrink-0">{es ? 'Regla ~13 d' : 'Period ~13 d'}</span>}
    >
      <div className="flex items-center gap-3 border-y border-border-separator py-2.5 min-w-0">
        <span className="relative size-24 shrink-0 grid place-items-center">
          <svg viewBox="0 0 104 104" className="absolute inset-0 size-full -rotate-90" aria-hidden="true">
            <circle cx="52" cy="52" r={r} fill="none" strokeWidth="8" className="stroke-muted" />
            <circle cx="52" cy="52" r={r} fill="none" strokeWidth="8" strokeLinecap="round" className="stroke-durazno" strokeDasharray={c} strokeDashoffset={c * (1 - 16 / 28)} />
          </svg>
          <span className="relative text-center">
            <span className="block text-xs text-muted-foreground leading-none">{es ? 'Día' : 'Day'}</span>
            <span className="block text-xl font-semibold tabular-nums leading-tight">16</span>
            <span className="block text-xs text-muted-foreground leading-none">/ ~28</span>
          </span>
        </span>
        <div className="min-w-0 flex-1 flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">{es ? 'Posible fase' : 'Possible phase'}</span>
          <span className="text-base font-semibold text-durazno-ink leading-tight">{active[lang].name}</span>
          <span className="text-xs text-muted-foreground leading-snug">{active[lang].tip}</span>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-1.5" role="group" aria-label={es ? 'Fases del ciclo' : 'Cycle phases'}>
        {PHASES.map((phase, i) => (
          <button
            key={phase.key}
            type="button"
            aria-pressed={selected === i}
            onClick={() => setSelected(i)}
            className={`rounded-xl p-2 text-left border-[1.5px] transition-colors cursor-pointer min-w-0 ${selected === i ? phase.tone : 'border-transparent bg-muted text-foreground hover:bg-segmented'}`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="inline-flex items-center gap-1 text-xs font-semibold truncate">
                <Icon name={phase.icon} size={14} />{phase[lang].name}
              </span>
              {i === 3 && <span className="rounded bg-card/85 px-1.5 py-0.5 text-xs font-semibold shrink-0">{es ? 'Hoy' : 'Today'}</span>}
            </div>
            <p className="text-xs opacity-80 mt-0.5 tabular-nums">{es ? `Días ${phase.days}` : `Days ${phase.days}`}</p>
          </button>
        ))}
      </div>
      <div className="rounded-xl bg-lila-soft/75 p-2.5 flex flex-col gap-1">
        <span className="text-xs font-semibold text-lila-ink">{es ? 'Correlación fase × síntoma' : 'Phase × symptom pattern'}</span>
        <p className="text-xs text-foreground leading-snug">{active[lang].corr}</p>
      </div>
      <Note>{es ? 'Las fases son estimaciones; si tu ciclo varía, guíate por cómo te sientes.' : 'Phases are estimates; if your cycle varies, follow how you feel.'}</Note>
    </Screen>
  );
}

/* ---------- Nutrition: a different menu for every day of the week ---------- */
interface Dish { img: string; es: string; en: string; protein: number; ingredients: number }

/** Catalog recipes (src/data/catalogRecipes.json): image, per-serving protein and ingredient count. */
const MEALS: { key: string; icon: string; es: string; en: string; pool: Dish[] }[] = [
  {
    key: 'breakfast', icon: 'free_breakfast', es: 'Desayuno', en: 'Breakfast',
    pool: [
      { img: 'avena-con-platano-y-canela', es: 'Avena con plátano y canela', en: 'Banana cinnamon oats', protein: 12, ingredients: 6 },
      { img: 'huevos-revueltos-con-tomate-y-cebolla', es: 'Huevos revueltos con tomate', en: 'Scrambled eggs with tomato', protein: 18, ingredients: 6 },
      { img: 'pudin-de-chia-con-mango-y-maracuya', es: 'Pudín de chía con mango', en: 'Mango chia pudding', protein: 6, ingredients: 5 },
      { img: 'arepas-saludables-de-avena-y-linaza', es: 'Arepas de avena y linaza', en: 'Oat and flaxseed arepas', protein: 6, ingredients: 5 },
      { img: 'yogurt-con-granola-y-frutas', es: 'Yogur con granola y frutas', en: 'Yogurt with granola and fruit', protein: 15, ingredients: 6 },
      { img: 'shakshuka-verde-con-huevos-pochados', es: 'Shakshuka verde', en: 'Green shakshuka', protein: 19, ingredients: 6 },
      { img: 'gallo-pinto-tradicional-saludable-con-huevo', es: 'Gallo pinto con huevo', en: 'Gallo pinto with egg', protein: 18, ingredients: 6 },
      { img: 'tostada-de-camote-con-mantequilla-de-almendras', es: 'Tostada de camote y almendra', en: 'Sweet potato almond toast', protein: 7, ingredients: 5 },
    ],
  },
  {
    key: 'lunch', icon: 'restaurant', es: 'Comida', en: 'Lunch',
    pool: [
      { img: 'bowl-de-lentejas-y-aguacate', es: 'Bowl de lentejas y aguacate', en: 'Lentil and avocado bowl', protein: 18, ingredients: 6 },
      { img: 'causa-limena', es: 'Causa limeña', en: 'Peruvian causa', protein: 14, ingredients: 11 },
      { img: 'lomo-saltado', es: 'Lomo saltado', en: 'Lomo saltado stir-fry', protein: 35, ingredients: 13 },
      { img: 'curry-suave-de-pollo-y-coco', es: 'Curry suave de pollo y coco', en: 'Mild coconut chicken curry', protein: 38, ingredients: 6 },
      { img: 'salmon-al-horno-con-esparragos', es: 'Salmón al horno con espárragos', en: 'Baked salmon with asparagus', protein: 34, ingredients: 5 },
      { img: 'tallarines-verdes-con-pollo', es: 'Tallarines verdes con pollo', en: 'Green pesto pasta with chicken', protein: 42, ingredients: 10 },
      { img: 'seco-de-pollo', es: 'Seco de pollo', en: 'Cilantro chicken stew', protein: 35, ingredients: 12 },
      { img: 'aguadito-de-pollo', es: 'Aguadito de pollo', en: 'Cilantro chicken rice soup', protein: 30, ingredients: 12 },
    ],
  },
  {
    key: 'dinner', icon: 'soup_kitchen', es: 'Cena', en: 'Dinner',
    pool: [
      { img: 'pescado-al-horno-con-brocoli', es: 'Pescado al horno con brócoli', en: 'Baked fish with broccoli', protein: 30, ingredients: 6 },
      { img: 'crema-de-zapallo-con-pollo-deshilachado', es: 'Crema de zapallo con pollo', en: 'Pumpkin soup with chicken', protein: 22, ingredients: 8 },
      { img: 'tortilla-de-claras-con-verduras', es: 'Tortilla de claras y verduras', en: 'Egg white veggie frittata', protein: 24, ingredients: 7 },
      { img: 'ensalada-de-quinua-con-pollo', es: 'Ensalada de quinua con pollo', en: 'Quinoa salad with chicken', protein: 30, ingredients: 9 },
      { img: 'ceviche-de-bonito', es: 'Ceviche de bonito', en: 'Bonito ceviche', protein: 28, ingredients: 9 },
      { img: 'teriyaki-de-salmon-con-brocoli-y-semillas-de-sesamo', es: 'Salmón teriyaki con brócoli', en: 'Salmon teriyaki with broccoli', protein: 33, ingredients: 6 },
      { img: 'shawarma-saludable-de-pollo-con-salsa-de-ajo', es: 'Shawarma de pollo', en: 'Chicken shawarma wrap', protein: 32, ingredients: 10 },
      { img: 'arroz-de-coliflor-con-pollo-salteado', es: 'Arroz de coliflor con pollo', en: 'Cauliflower rice with chicken', protein: 30, ingredients: 8 },
    ],
  },
];

const WEEKDAYS = {
  es: { short: ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'], long: ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'] },
  en: { short: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], long: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] },
};

/** Day `d` starts on its own recipe per meal (offset per meal so the week never repeats a dish in the same row); swapping walks the pool. */
const dishFor = (meal: number, day: number, swaps: number) => {
  const pool = MEALS[meal].pool;
  return pool[(day + meal * 3 + swaps) % pool.length];
};

function NutritionDemo({ lang }: { lang: Lang }) {
  const es = lang === 'es';
  const [day, setDay] = useState(0);
  const [swaps, setSwaps] = useState<Record<string, number>>({});
  const [list, setList] = useState<number[]>([0, 2]);
  const [noNumbers, setNoNumbers] = useState(false);
  const [autoPlay, setAutoPlay] = useState(true);
  const stripRef = useRef<HTMLDivElement>(null);
  const dayRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (!autoPlay) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => {
      setDay((d) => (d + 1) % 7);
    }, 2200);
    return () => window.clearInterval(id);
  }, [autoPlay]);

  useEffect(() => {
    const strip = stripRef.current;
    const btn = dayRefs.current[day];
    if (!strip || !btn) return;
    const left = btn.offsetLeft - (strip.clientWidth - btn.offsetWidth) / 2;
    strip.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
  }, [day]);

  const menuOf = (d: number) => MEALS.map((_, m) => dishFor(m, d, swaps[`${d}-${m}`] ?? 0));
  const menu = menuOf(day);
  const protein = menu.reduce((sum, dish) => sum + dish.protein, 0);
  const inList = list.includes(day);
  const listCount = list.reduce((sum, d) => sum + menuOf(d).reduce((n, dish) => n + dish.ingredients, 0), 0);

  return (
    <Screen
      lang={lang}
      title={es ? 'Menú semanal' : 'Weekly menu'}
      subtitle={es ? 'Desliza los días o cambia un plato.' : 'Swipe days or swap a dish.'}
      action={
        <button
          type="button"
          aria-pressed={noNumbers}
          onClick={() => { setAutoPlay(false); setNoNumbers((v) => !v); }}
          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium cursor-pointer transition-colors shrink-0 ${noNumbers ? 'bg-lila-soft text-lila-ink' : 'bg-muted text-muted-foreground hover:text-foreground'}`}
        >
          <Icon name={noNumbers ? 'visibility_off' : 'visibility'} size={13} />
          {es ? 'Sin números' : 'No numbers'}
        </button>
      }
    >
      <div
        ref={stripRef}
        onPointerEnter={() => setAutoPlay(false)}
        onTouchStart={() => setAutoPlay(false)}
        className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        role="group"
        aria-label={es ? 'Días de la semana' : 'Days of the week'}
      >
        {WEEKDAYS[lang].short.map((label, i) => (
          <button
            key={label}
            ref={(el) => { dayRefs.current[i] = el; }}
            type="button"
            aria-pressed={day === i}
            aria-label={WEEKDAYS[lang].long[i]}
            onClick={() => { setAutoPlay(false); setDay(i); }}
            className={`flex flex-col items-center justify-center gap-1 min-w-[48px] min-h-10 rounded-lg px-2 text-xs font-semibold shrink-0 transition-[background-color,color,transform] duration-300 cursor-pointer active:scale-95 ${day === i ? 'bg-foreground text-background' : 'bg-muted text-foreground hover:bg-segmented'}`}
          >
            {label}
            <span className="flex gap-0.5" aria-hidden="true">
              {MEALS.map((m) => <span key={m.key} className={`size-1 rounded-full ${day === i ? 'bg-background' : list.includes(i) ? 'bg-verde' : 'bg-rosa'}`} />)}
            </span>
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2 min-w-0">
        <p key={day} className="text-sm font-semibold truncate motion-safe:animate-fade-in">{WEEKDAYS[lang].long[day]}</p>
        <span className="rounded-md bg-verde-soft text-verde-ink px-2 py-0.5 text-xs font-semibold tabular-nums shrink-0" aria-live="polite">
          {noNumbers ? (es ? 'Curva suave' : 'Gentle curve') : `${protein} g`}
        </span>
      </div>
      <ul className="flex flex-col gap-1.5 p-0 m-0 list-none">
        {MEALS.map((meal, m) => {
          const dish = menu[m];
          const turns = swaps[`${day}-${m}`] ?? 0;
          const gentle = dish.protein >= 18;
          return (
            <li key={`${day}-${meal.key}-${dish.img}`} className="flex items-center gap-2 rounded-xl bg-muted p-1.5 motion-safe:animate-rise min-w-0" style={{ animationDelay: `${m * 60}ms` }}>
              <span className="relative size-10 rounded-lg overflow-hidden shrink-0 bg-card">
                <Image src={`/recipes/thumbs/${dish.img}.webp`} alt="" fill sizes="40px" className="object-cover" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground truncate"><Icon name={meal.icon} size={12} />{meal[lang]}</span>
                <span className="block text-[13px] font-semibold leading-tight text-foreground truncate">{dish[lang]}</span>
                <span className="block text-xs text-muted-foreground tabular-nums truncate">
                  {noNumbers
                    ? (gentle ? (es ? 'Glucosa suave' : 'Gentle glucose') : (es ? 'Glucosa moderada' : 'Moderate glucose'))
                    : `${dish.protein} g · ${dish.ingredients} ing.`}
                </span>
              </span>
              <button
                type="button"
                aria-label={es ? `Cambiar ${meal.es.toLowerCase()}: ${dish.es}` : `Swap ${meal.en.toLowerCase()}: ${dish.en}`}
                onClick={() => { setAutoPlay(false); setSwaps((old) => ({ ...old, [`${day}-${m}`]: turns + 1 })); }}
                className="size-8 grid place-items-center rounded-lg bg-card text-foreground shrink-0 cursor-pointer hover:bg-segmented transition-colors"
              >
                <span className="grid place-items-center motion-safe:transition-transform motion-safe:duration-500" style={{ transform: `rotate(${turns * 180}deg)` }}><Icon name="sync" size={15} /></span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="rounded-xl bg-agua-soft/70 px-2.5 py-2 flex items-center justify-between gap-2 text-xs text-agua-ink min-w-0">
        <span className="inline-flex items-center gap-1.5 font-medium truncate"><Icon name="monitoring" size={14} className="shrink-0" />{es ? 'Glucosa poscomida' : 'Post-meal glucose'}</span>
        <span className="font-semibold shrink-0">{es ? 'Estable' : 'Steady'}</span>
      </div>
      <div className="border-t border-border-separator pt-2.5 flex items-center justify-between gap-2 text-xs min-w-0">
        <span className="inline-flex items-center gap-1.5 text-foreground font-medium truncate"><Icon name="qr_code_scanner" size={14} className="text-primary shrink-0" />{es ? 'Foto, texto o código' : 'Photo, text or barcode'}</span>
        <span className="rounded-md bg-muted px-2 py-0.5 text-muted-foreground font-medium shrink-0">{es ? 'Analizar' : 'Scan'}</span>
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-border-separator pt-2.5 min-w-0">
        <span className="text-xs text-muted-foreground truncate" role="status">
          <Icon name="task_alt" size={14} className="inline -mt-0.5 mr-1" />
          {noNumbers
            ? (es ? 'Lista al día' : 'List ready')
            : <>{es ? 'Lista' : 'List'}: <strong className="text-foreground tabular-nums">{listCount}</strong> ing.</>}
        </span>
        <button
          type="button"
          aria-pressed={inList}
          onClick={() => { setAutoPlay(false); setList((old) => (inList ? old.filter((d) => d !== day) : [...old, day])); }}
          className={`${pill} shrink-0 ${inList ? 'bg-verde-soft text-verde-ink' : 'bg-primary text-primary-foreground hover:bg-primary/90'}`}
        >
          <Icon name={inList ? 'check' : 'add'} size={14} />{inList ? (es ? 'Listo' : 'Added') : (es ? 'Añadir' : 'Add')}
        </button>
      </div>
      <Note>{es ? 'Impacto glucémico estimado, no medido.' : 'Estimated glycemic impact, not measured.'}</Note>
    </Screen>
  );
}

/* ---------- Movement: routines by energy, with a simulated guided session ---------- */
interface Exercise { es: string; en: string; sets: number; reps: { es: string; en: string }; rest: number }
interface Routine { id: string; es: string; en: string; img: string; minutes: number; exercises: Exercise[] }

const ex = (es: string, en: string, sets: number, repsEs: string, repsEn: string, rest: number): Exercise => ({ es, en, sets, reps: { es: repsEs, en: repsEn }, rest });

/** Home routines from src/data/programsDataset.json (ids kept for reference), grouped by the energy they suit. */
const ROUTINES: Record<1 | 2 | 3, Routine[]> = {
  1: [
    { id: 'home-bm-bed', es: 'Desde la cama', en: 'From bed', img: '/yoga.png', minutes: 3, exercises: [
      ex('Inclinación pélvica', 'Pelvic tilt', 1, '45 s', '45 s', 5),
      ex('Torsión espinal acostada', 'Lying spinal twist', 1, '30 s c/lado', '30 s each side', 5),
      ex('Mariposa supina', 'Supine butterfly', 1, '45 s', '45 s', 5),
      ex('Estiramiento de isquiotibiales', 'Hamstring stretch', 1, '30 s c/pierna', '30 s each leg', 5),
    ] },
    { id: 'home-warm-r1', es: 'Movilidad articular', en: 'Joint mobility', img: '/yoga.png', minutes: 10, exercises: [
      ex('Estiramiento de cuello', 'Neck stretch', 2, '30 s c/lado', '30 s each side', 10),
      ex('Rotación de espalda', 'Back rotation', 2, '10 c/lado', '10 each side', 10),
      ex('Estiramiento de hombros', 'Shoulder stretch', 2, '30 s c/lado', '30 s each side', 10),
      ex('Círculos de brazo', 'Arm circles', 2, '15 c/dirección', '15 each way', 10),
    ] },
  ],
  2: [
    { id: 'home-pilates-r3', es: 'Pilates: pelvis y glúteo', en: 'Pilates: hips and glutes', img: '/yoga.png', minutes: 25, exercises: [
      ex('Puente de glúteos', 'Glute bridge', 3, '12', '12', 30),
      ex('Abducción de cadera', 'Hip abduction', 3, '12 c/pierna', '12 each leg', 30),
      ex('Crunch oblicuo', 'Oblique crunch', 3, '20', '20', 30),
      ex('Puente a una pierna', 'Single-leg bridge', 3, '10 c/pierna', '10 each leg', 30),
    ] },
    { id: 'home-glut-r1', es: 'Glúteos en casa', en: 'Glutes at home', img: '/strength.png', minutes: 25, exercises: [
      ex('Puente de glúteos', 'Glute bridge', 3, '15', '15', 30),
      ex('Abducción de cadera', 'Hip abduction', 3, '15 c/lado', '15 each side', 30),
      ex('Patada de glúteo', 'Glute kickback', 3, '15 c/pierna', '15 each leg', 30),
      ex('Crunch oblicuo', 'Oblique crunch', 3, '15 c/lado', '15 each side', 30),
    ] },
  ],
  3: [
    { id: 'home-full-r3', es: 'Cuerpo completo', en: 'Full body', img: '/strength.png', minutes: 30, exercises: [
      ex('Crunch inverso', 'Reverse crunch', 3, '15', '15', 60),
      ex('Sentadilla con salto', 'Jump squat', 3, '12', '12', 60),
      ex('Plancha frontal', 'Front plank', 3, '45 s', '45 s', 60),
      ex('Remo con mancuerna', 'Dumbbell row', 3, '10', '10', 60),
    ] },
    { id: 'home-hiit-r1', es: 'HIIT explosivo', en: 'Explosive HIIT', img: '/cardio.png', minutes: 25, exercises: [
      ex('Burpees', 'Burpees', 4, '10', '10', 30),
      ex('Escaladores', 'Mountain climbers', 4, '30 s', '30 s', 30),
      ex('Sentadilla con salto', 'Jump squat', 4, '12', '12', 30),
      ex('Zancada con salto', 'Jump lunge', 4, '10 c/pierna', '10 each leg', 30),
    ] },
  ],
};

const SET_MS = 1100;

/** Accelerated session: every set lasts SET_MS so visitors see the whole flow in seconds. */
function useSession(exercises: Exercise[]) {
  const [current, setCurrent] = useState(0);
  const [progress, setProgress] = useState(0);
  const [running, setRunning] = useState(false);
  const finished = current >= exercises.length;
  const total = finished ? 1 : exercises[current].sets * SET_MS;

  useEffect(() => {
    if (!running || finished) return;
    const started = performance.now() - progress * total;
    const timer = window.setInterval(() => {
      const ratio = Math.min(1, (performance.now() - started) / total);
      setProgress(ratio);
      if (ratio >= 1) {
        window.clearInterval(timer);
        setProgress(0);
        setCurrent((c) => c + 1);
      }
    }, 60);
    return () => window.clearInterval(timer);
    // progress is read only when (re)starting, so pausing resumes where it stopped.
  }, [running, current, finished, total]);

  useEffect(() => { if (finished) setRunning(false); }, [finished]);

  const reset = () => { setRunning(false); setCurrent(0); setProgress(0); };
  return { current, progress, running, finished, setRunning, reset };
}

function TimerRing({ value, children }: { value: number; children: ReactNode }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative size-14 shrink-0 grid place-items-center">
      <svg viewBox="0 0 52 52" className="absolute inset-0 size-full -rotate-90" aria-hidden="true">
        <circle cx="26" cy="26" r={r} fill="none" strokeWidth="5" className="stroke-border" />
        <circle cx="26" cy="26" r={r} fill="none" strokeWidth="5" strokeLinecap="round" className="stroke-verde" strokeDasharray={c} strokeDashoffset={c * (1 - value)} />
      </svg>
      <span className="relative text-sm font-semibold tabular-nums">{children}</span>
    </span>
  );
}

function MovementDemo({ lang }: { lang: Lang }) {
  const es = lang === 'es';
  const [energy, setEnergy] = useState<1 | 2 | 3>(2);
  const [pick, setPick] = useState(0);
  const routine = ROUTINES[energy][pick];
  const session = useSession(routine.exercises);
  const { current, progress, running, finished } = session;
  const mode = {
    1: { es: 'Suave', en: 'Gentle', tone: 'bg-lila-soft text-lila-ink' },
    2: { es: 'Moderado', en: 'Moderate', tone: 'bg-verde-soft text-verde-ink' },
    3: { es: 'Intenso', en: 'Intense', tone: 'bg-durazno-soft text-durazno-ink' },
  }[energy];
  const now = routine.exercises[Math.min(current, routine.exercises.length - 1)];
  const set = Math.min(now.sets, Math.floor(progress * now.sets) + 1);
  const choose = (next: () => void) => { session.reset(); next(); };

  return (
    <Screen lang={lang} title={es ? 'Tu rutina hoy' : 'Your routine today'} subtitle={es ? 'Elige según tu energía.' : 'Pick by your energy.'}>
      <Segmented
        label={es ? 'Mi energía hoy' : 'My energy today'}
        value={energy}
        onChange={(v) => choose(() => { setEnergy(v); setPick(0); })}
        options={[{ value: 1, label: es ? 'Baja' : 'Low', icon: 'bolt' }, { value: 2, label: es ? 'Media' : 'Medium', icon: 'bolt' }, { value: 3, label: es ? 'Alta' : 'High', icon: 'bolt' }]}
      />
      <div className="flex flex-col gap-1.5" role="group" aria-label={es ? `Rutinas en modo ${mode.es.toLowerCase()}` : `${mode.en} routines`}>
        {ROUTINES[energy].map((item, i) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={pick === i}
            onClick={() => choose(() => setPick(i))}
            className={`flex items-center gap-2.5 rounded-xl p-1.5 pr-2.5 text-left cursor-pointer border-[1.5px] transition-colors motion-safe:animate-rise min-w-0 ${pick === i ? 'border-rosa bg-rosa-soft' : 'border-transparent bg-muted hover:bg-segmented'}`}
            style={{ animationDelay: `${i * 60}ms` }}
          >
            <span className="relative size-9 rounded-lg overflow-hidden shrink-0 bg-card"><Image src={item.img} alt="" fill sizes="36px" className="object-cover" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold leading-tight text-foreground truncate">{item[lang]}</span>
              <span className="block text-xs text-muted-foreground tabular-nums truncate">{item.minutes} min · {item.exercises.length} {es ? 'ej.' : 'ex.'}</span>
            </span>
          </button>
        ))}
      </div>

      <div className={`flex items-center gap-2.5 rounded-xl p-2 ${mode.tone} min-w-0`}>
        <TimerRing value={finished ? 1 : (current + progress) / routine.exercises.length}>
          {finished ? <Icon name="check" size={16} weight="bold" /> : `${current + 1}/${routine.exercises.length}`}
        </TimerRing>
        <div className="min-w-0 flex-1" role="status">
          <p className="text-xs font-medium opacity-90 truncate">{finished ? (es ? 'Completa' : 'Complete') : running ? (es ? 'Ahora' : 'Now') : `${mode[lang]}`}</p>
          <p key={finished ? 'done' : current} className="text-[13px] font-semibold text-foreground leading-tight truncate motion-safe:animate-rise">
            {finished ? (es ? '¡Bien hecho!' : 'Well done!') : now[lang]}
          </p>
          {!finished && <p className="text-xs text-muted-foreground tabular-nums truncate">{es ? `Serie ${set}/${now.sets}` : `Set ${set}/${now.sets}`} · {now.reps[lang]}</p>}
        </div>
        <button
          type="button"
          onClick={() => (finished ? session.reset() : session.setRunning(!running))}
          aria-label={finished ? (es ? 'Repetir sesión' : 'Restart session') : running ? (es ? 'Pausar sesión' : 'Pause session') : (es ? 'Empezar sesión' : 'Start session')}
          className="size-9 grid place-items-center rounded-lg bg-foreground text-background shrink-0 cursor-pointer transition-transform active:scale-90"
        >
          <Icon name={finished ? 'sync' : running ? 'pause' : 'play_arrow'} size={17} weight="fill" />
        </button>
      </div>

      <ol className="flex flex-col gap-1.5 p-0 m-0 list-none" aria-label={routine[lang]}>
        {routine.exercises.map((item, i) => {
          const done = i < current;
          const active = i === current && !finished;
          return (
            <li key={`${routine.id}-${i}`} className={`relative overflow-hidden flex items-center gap-2 min-h-9 rounded-lg px-2 py-1.5 motion-safe:animate-rise transition-colors bg-muted min-w-0 ${active ? 'ring-[1.5px] ring-inset ring-rosa' : ''}`} style={{ animationDelay: `${120 + i * 60}ms` }}>
              {active && <span className="absolute inset-y-0 left-0 bg-rosa-soft transition-[width] duration-100 ease-linear" style={{ width: `${progress * 100}%` }} aria-hidden="true" />}
              <span className={`relative size-5 rounded-md grid place-items-center shrink-0 text-xs font-semibold transition-colors ${done ? 'bg-verde text-white dark:text-[#2A1A22]' : active ? 'bg-vino text-white dark:text-[#2A1A22]' : 'border-[1.5px] border-border-empty bg-card text-muted-foreground'}`} aria-hidden="true">
                {done ? <Icon name="check" size={12} weight="bold" /> : i + 1}
              </span>
              <span className={`relative flex-1 min-w-0 text-xs leading-snug truncate ${done ? 'text-muted-foreground line-through decoration-1' : 'text-foreground font-medium'}`}>{item[lang]}</span>
              <span className="relative text-xs text-muted-foreground tabular-nums shrink-0">{item.sets} × {item.reps[lang]}</span>
            </li>
          );
        })}
      </ol>
      <div className="border-t border-border-separator pt-2.5 flex items-center justify-between gap-2 text-xs min-w-0">
        <div className="min-w-0">
          <p className="font-semibold text-foreground truncate">{es ? 'Resumen semanal' : 'Weekly summary'}</p>
          <p className="text-muted-foreground truncate">{es ? 'Pilates · Fuerza · Movilidad' : 'Pilates · Strength · Mobility'}</p>
        </div>
        <span className="rounded-md bg-verde-soft text-verde-ink px-2 py-1 font-semibold tabular-nums shrink-0">3 · 75m</span>
      </div>
      <Note>{es ? 'En la app cada ejercicio tiene video y descanso.' : 'Each exercise includes guided video and rest.'}</Note>
    </Screen>
  );
}

/* ---------- Skin: routine + zone notes ---------- */
function CareDemo({ lang }: { lang: Lang }) {
  const es = lang === 'es';
  const [evening, setEvening] = useState(false);
  const [done, setDone] = useState<number[]>([0]);
  const [productActive, setProductActive] = useState(true);
  const zones = es ? ['Frente', 'Mejillas', 'Mentón', 'Mandíbula'] : ['Forehead', 'Cheeks', 'Chin', 'Jawline'];
  const [picked, setPicked] = useState<number[]>([2]);
  const steps = evening
    ? (es ? ['Limpieza de noche', 'Mi tratamiento habitual', 'Hidratante'] : ['Evening cleanse', 'My usual treatment', 'Moisturizer'])
    : (es ? ['Limpieza suave', 'Hidratante', 'Protección solar'] : ['Gentle cleanse', 'Moisturizer', 'Sunscreen']);
  return (
    <Screen lang={lang} title={es ? 'Mi piel hoy' : 'My skin today'}>
      <Segmented
        label={es ? 'Rutina' : 'Routine'}
        value={evening ? 1 : 0}
        onChange={(v) => { setEvening(v === 1); setDone([]); }}
        options={[{ value: 0, label: es ? 'Mañana' : 'Morning', icon: 'light_mode' }, { value: 1, label: es ? 'Noche' : 'Evening', icon: 'bedtime' }]}
      />
      <div className="flex flex-col gap-1.5">
        {steps.map((step, i) => (
          <CheckRow key={step} label={step} checked={done.includes(i)} onChange={() => setDone((old) => (old.includes(i) ? old.filter((x) => x !== i) : [...old, i]))} />
        ))}
      </div>
      <div className="flex flex-col gap-1.5">
        <p className="text-xs font-medium text-muted-foreground">{es ? 'Acné leve · zonas' : 'Mild acne · areas'}</p>
        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label={es ? 'Zonas de ejemplo' : 'Sample areas'}>
          {zones.map((zone, i) => (
            <button key={zone} type="button" aria-pressed={picked.includes(i)} onClick={() => setPicked((old) => (old.includes(i) ? old.filter((x) => x !== i) : [...old, i]))} className={`${pill} border-[1.5px] truncate ${picked.includes(i) ? 'border-rosa bg-rosa-soft text-vino' : 'border-transparent bg-muted text-foreground hover:bg-segmented'}`}>
              {zone}
            </button>
          ))}
        </div>
      </div>
      <div className="border-t border-border-separator pt-2.5 flex items-center justify-between gap-2 min-w-0">
        <Row icon="skincare" tone="bg-agua-soft text-agua-ink" label={es ? 'Producto' : 'Product'} value={productActive ? (es ? 'Sérum · 3 nov' : 'Serum · Nov 3') : (es ? 'Pausado' : 'Paused')} />
        <button type="button" onClick={() => setProductActive((v) => !v)} className={`min-h-10 rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer shrink-0 transition-colors ${productActive ? 'bg-verde-soft text-verde-ink' : 'bg-muted text-muted-foreground'}`}>
          {productActive ? (es ? 'Activo' : 'Active') : (es ? 'Pausado' : 'Paused')}
        </button>
      </div>
      <div className="rounded-lg bg-lila-soft/70 px-2.5 py-2 flex items-center gap-2 text-xs text-lila-ink min-w-0">
        <Icon name="lock" size={14} className="shrink-0" />
        <span className="font-medium truncate">{es ? 'Fotos privadas en tu cuenta' : 'Private photos in your account'}</span>
      </div>
      <Note>{es ? 'Tu rutina personal, sin recomendaciones comerciales.' : 'Your personal routine, no product recommendations.'}</Note>
    </Screen>
  );
}

/* ---------- Habits: rings (real TodayRings component) ---------- */
function HabitsDemo({ lang }: { lang: Lang }) {
  const es = lang === 'es';
  const [water, setWater] = useState(5);
  const [sleep, setSleep] = useState(true);
  const [pause, setPause] = useState(false);
  const [custom, setCustom] = useState(true);
  const habits = [
    { key: 'water', label: es ? 'Agua' : 'Water', value: `${water}/8`, color: 'var(--agua)', ratio: water / 8 },
    { key: 'sleep', label: es ? 'Sueño' : 'Sleep', value: sleep ? '7h 30' : '—', color: 'var(--lila)', ratio: sleep ? 1 : 0 },
    { key: 'pause', label: es ? 'Pausa' : 'Break', value: pause ? '1/1' : '0/1', color: 'var(--verde)', ratio: pause ? 1 : 0 },
  ];
  const complete = habits.filter((h) => h.ratio >= 1).length;
  const weekDays = es ? ['L', 'M', 'X', 'J', 'V', 'S', 'D'] : ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const weekFill = [0.85, 0.7, 1, 0.6, 0.9, 0.75, complete / 3];

  return (
    <Screen lang={lang} title={es ? 'Hábitos de hoy' : 'Today’s habits'} subtitle={es ? 'Metas diarias sin rachas punitivas.' : 'Daily goals with no punishing streaks.'}>
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-[116px] shrink-0">
          <Rings rings={habits.map((h) => ({ value: h.ratio, color: h.color }))} size={116} stroke={6} gap={3}>
            <span className="flex flex-col items-center text-center leading-tight">
              <span className="text-sm font-semibold tabular-nums">{complete}<span className="text-muted-foreground font-medium">/3</span></span>
              <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{es ? 'listos' : 'done'}</span>
            </span>
          </Rings>
        </div>
        <ul className="flex-1 min-w-0 flex flex-col gap-1.5" aria-live="polite">
          {habits.map((h) => (
            <li key={h.key} className="flex items-center gap-2 min-w-0">
              <span className="size-2.5 rounded-sm shrink-0" style={{ background: h.color }} aria-hidden="true" />
              <span className="text-xs text-muted-foreground truncate flex-1">{h.label}</span>
              <span className="text-xs font-semibold tabular-nums shrink-0">{h.value}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex items-center justify-between gap-2 rounded-xl bg-agua-soft px-2.5 py-2 min-w-0">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-agua-ink truncate"><Icon name="water_drop" size={16} className="shrink-0" />{es ? 'Agua' : 'Water'}</span>
        <span className="inline-flex items-center gap-1.5 shrink-0">
          <button type="button" aria-label={es ? 'Quitar un vaso' : 'Remove a glass'} disabled={water === 0} onClick={() => setWater((v) => v - 1)} className="size-10 grid place-items-center rounded-lg bg-card text-foreground disabled:opacity-40 cursor-pointer"><Icon name="remove" size={15} /></button>
          <output className="w-5 text-center text-sm font-semibold tabular-nums">{water}</output>
          <button type="button" aria-label={es ? 'Añadir un vaso' : 'Add a glass'} disabled={water === 8} onClick={() => setWater((v) => v + 1)} className="size-10 grid place-items-center rounded-lg bg-card text-foreground disabled:opacity-40 cursor-pointer"><Icon name="add" size={15} /></button>
        </span>
      </div>
      <div className="flex flex-col gap-1.5">
        <CheckRow label={es ? 'Sueño registrado' : 'Sleep logged'} checked={sleep} onChange={() => setSleep((v) => !v)} />
        <CheckRow label={es ? 'Pausa consciente (5 min)' : 'Mindful break (5 min)'} checked={pause} onChange={() => setPause((v) => !v)} />
        <CheckRow label={es ? 'Mi meta: Té de menta' : 'My goal: Spearmint tea'} checked={custom} onChange={() => setCustom((v) => !v)} />
      </div>
      <div className="border-t border-border-separator pt-2.5 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-foreground">{es ? 'Tu semana' : 'This week'}</span>
          <span className="text-muted-foreground">{es ? 'Ritmo amable' : 'Gentle pace'}</span>
        </div>
        <div className="grid grid-cols-7 gap-1.5 items-end h-12" aria-hidden="true">
          {weekDays.map((d, i) => (
            <div key={d} className="flex flex-col items-center gap-1 h-full justify-end">
              <div className="w-full rounded-sm bg-muted h-8 flex items-end overflow-hidden">
                <div className="w-full rounded-sm bg-verde transition-all" style={{ height: `${Math.round(weekFill[i] * 100)}%` }} />
              </div>
              <span className="text-xs text-muted-foreground">{d}</span>
            </div>
          ))}
        </div>
      </div>
      <Note>{es ? 'Metas flexibles: en la app defines las tuyas.' : 'Flexible goals: set your own in the app.'}</Note>
    </Screen>
  );
}

/* ---------- Appointment: observations + PDF sections + number-free mode ---------- */
function ReportDemo({ lang }: { lang: Lang }) {
  const es = lang === 'es';
  const sections = es
    ? ['Ciclo y síntomas', 'Medicación', 'Laboratorio', 'Historial médico', 'Salud mental']
    : ['Cycle & symptoms', 'Medication', 'Lab results', 'Medical history', 'Mental health'];
  const [on, setOn] = useState([true, true, true, false, false]);
  const [noNumbers, setNoNumbers] = useState(false);
  const count = on.filter(Boolean).length;
  return (
    <Screen
      lang={lang}
      title={es ? 'Mi consulta' : 'Appointment'}
      action={
        <button
          type="button"
          aria-pressed={noNumbers}
          onClick={() => setNoNumbers((v) => !v)}
          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium cursor-pointer transition-colors shrink-0 ${noNumbers ? 'bg-lila-soft text-lila-ink' : 'bg-muted text-muted-foreground hover:text-foreground'}`}
        >
          <Icon name={noNumbers ? 'visibility_off' : 'visibility'} size={13} />
          {es ? 'Sin números' : 'No numbers'}
        </button>
      }
    >
      <div className="rounded-xl bg-rosa-soft p-2.5 flex flex-col gap-1 min-w-0">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <p className="text-xs font-medium text-vino inline-flex items-center gap-1 truncate"><Icon name="edit_note" size={14} className="shrink-0" />{es ? '12 nov' : 'Nov 12'}</p>
          <span className="rounded-md bg-card/80 px-2 py-0.5 text-xs font-medium text-vino shrink-0">{es ? 'Ajuste' : 'Treatment'}</span>
        </div>
        <p className="text-xs text-foreground leading-snug">{es ? '«¿Revisamos mis análisis de hierro y glucosa?»' : '“Can we review my iron and glucose labs?”'}</p>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <div className="rounded-xl bg-durazno-soft/65 p-2 min-w-0">
          <p className="text-xs text-durazno-ink font-medium truncate">{es ? 'Energía' : 'Energy'}</p>
          <p className="text-sm font-semibold tabular-nums leading-tight text-foreground truncate">{noNumbers ? (es ? 'Moderada' : 'Moderate') : <>6,4<span className="text-xs text-muted-foreground font-medium"> /10</span></>}</p>
          <p className="text-xs text-muted-foreground tabular-nums truncate">{noNumbers ? (es ? '30 días' : '30 days') : 'n = 21'}</p>
        </div>
        <div className="rounded-xl bg-lila-soft/75 p-2 min-w-0">
          <p className="text-xs text-lila-ink font-medium truncate">{es ? 'Sueño' : 'Sleep'}</p>
          <p className="text-sm font-semibold tabular-nums leading-tight text-foreground truncate">{noNumbers ? (es ? 'Constante' : 'Steady') : <>7,1<span className="text-xs text-muted-foreground font-medium"> h</span></>}</p>
          <p className="text-xs text-muted-foreground tabular-nums truncate">{noNumbers ? (es ? '30 días' : '30 days') : 'n = 18'}</p>
        </div>
      </div>
      <div className="flex flex-col gap-1.5" role="group" aria-label={es ? 'Secciones del PDF' : 'PDF sections'}>
        {sections.map((name, i) => (
          <CheckRow key={name} label={name} checked={on[i]} onChange={() => setOn((old) => old.map((v, n) => (n === i ? !v : v)))} task={false} detail={<Icon name={on[i] ? 'visibility' : 'visibility_off'} size={15} className="text-muted-foreground shrink-0" />} />
        ))}
      </div>
      <div className="flex items-center justify-between gap-2 min-w-0" role="status">
        <span className="text-xs text-muted-foreground truncate"><strong className="text-foreground tabular-nums">{count}</strong> {es ? 'en tu PDF' : 'in PDF'}</span>
        <span className="inline-flex items-center gap-1 rounded-lg bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground shrink-0"><Icon name="description" size={14} />{es ? 'PDF listo' : 'PDF ready'}</span>
      </div>
      <Note>{es ? 'Sin números también oculta cifras en el PDF.' : 'Number-free mode hides figures in the PDF too.'}</Note>
    </Screen>
  );
}

/* ---------- Partner: explicit, directional sharing ---------- */
function PartnerDemo({ lang }: { lang: Lang }) {
  const es = lang === 'es';
  const [shared, setShared] = useState([false, false, false]);
  const [noteIdx, setNoteIdx] = useState(0);
  const [inviteMode, setInviteMode] = useState<'email' | 'code'>('code');
  const notes = es
    ? ['Hoy necesito un día tranquilo.', 'Con poca energía, mejor en casa.', '¡Con buen ánimo hoy!']
    : ['I need a quiet day today.', 'Low energy, staying cozy at home.', 'Feeling good today!'];
  const options = es
    ? [['Tarjeta de bienestar (24 h)', notes[noteIdx]], ['Periodos desde fecha', '12 al 16 de noviembre.'], ['Fechas íntimas', '2 fechas elegidas.']]
    : [['Wellbeing card (24 h)', notes[noteIdx]], ['Periods from date', 'November 12 to 16.'], ['Intimate dates', '2 chosen dates.']];

  return (
    <Screen lang={lang} title={es ? 'Con mi pareja' : 'With my partner'} subtitle={es ? 'Todo empieza apagado.' : 'Everything starts off.'}>
      <div className="flex flex-col gap-1.5">
        {options.map(([label], i) => (
          <button key={label} type="button" role="switch" aria-checked={shared[i]} onClick={() => setShared((old) => old.map((v, n) => (n === i ? !v : v)))} className="flex items-center justify-between gap-2 min-h-9 rounded-lg bg-muted px-2.5 py-1.5 text-left cursor-pointer min-w-0">
            <span className="text-xs text-foreground leading-snug truncate">{label}</span>
            <span className={`relative h-5 w-9 rounded-full shrink-0 transition-colors ${shared[i] ? 'bg-primary' : 'bg-border-empty'}`} aria-hidden="true">
              <span className={`absolute top-0.5 size-4 rounded-full bg-card transition-[left] ${shared[i] ? 'left-[18px]' : 'left-0.5'}`} />
            </span>
          </button>
        ))}
      </div>
      <div className="rounded-xl bg-rosa-soft/75 p-2.5 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-vino">{es ? 'Tarjeta rápida (24 h)' : 'Quick card (24 h)'}</span>
          <button type="button" onClick={() => setNoteIdx((i) => (i + 1) % notes.length)} className="min-h-9 rounded-md bg-card px-2.5 py-1 text-xs font-medium text-foreground cursor-pointer">
            {es ? 'Cambiar frase' : 'Next phrase'}
          </button>
        </div>
        <p className="text-xs text-foreground leading-snug">«{notes[noteIdx]}»</p>
      </div>
      <div className="border-y border-border-separator py-2.5 flex flex-col gap-1.5 min-w-0" aria-live="polite">
        <p className="text-xs font-medium text-muted-foreground">{es ? 'Vista de tu pareja' : 'Partner view'}</p>
        {options.map(([label, preview], i) => (
          <p key={label} className={`flex items-start gap-2 text-xs leading-snug min-w-0 ${shared[i] ? 'text-foreground' : 'text-muted-foreground'}`}>
            <Icon name={shared[i] ? 'check_circle' : 'lock'} size={14} className={`mt-0.5 shrink-0 ${shared[i] ? 'text-verde-ink' : ''}`} />
            <span className="truncate">{shared[i] ? preview : (es ? 'Nada compartido' : 'Nothing shared')}</span>
          </p>
        ))}
      </div>
      <div className="border-t border-border-separator pt-2.5 flex flex-col gap-1.5">
        <div className="flex gap-1.5">
          <button type="button" onClick={() => setInviteMode('code')} className={`flex-1 min-h-10 rounded-md text-xs font-medium cursor-pointer ${inviteMode === 'code' ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground'}`}>
            {es ? 'Código · 24 h' : 'Code · 24 h'}
          </button>
          <button type="button" onClick={() => setInviteMode('email')} className={`flex-1 min-h-10 rounded-md text-xs font-medium cursor-pointer ${inviteMode === 'email' ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground'}`}>
            {es ? 'Correo · 7 d' : 'Email · 7 d'}
          </button>
        </div>
        <p className="text-xs text-muted-foreground tabular-nums">{inviteMode === 'code' ? (es ? 'Código de ejemplo: AZL-4829' : 'Sample code: AZL-4829') : (es ? 'Invitación manual por correo' : 'Manual email invite')}</p>
      </div>
      <button type="button" disabled={!shared.some(Boolean)} onClick={() => setShared([false, false, false])} className={`${pillMuted} w-full flex disabled:opacity-50 disabled:cursor-not-allowed`}>
        <Icon name="link_off" size={15} />{es ? 'Dejar de compartir' : 'Stop sharing'}
      </button>
      <Note>{es ? 'Síntomas y fotos nunca se comparten.' : 'Symptoms and photos are never shared.'}</Note>
    </Screen>
  );
}

export function FeaturePreview({ feature, language }: { feature: Feature; language: Lang }) {
  const demos: Record<Feature, ReactNode> = {
    pmos: <PmosDemo lang={language} />,
    cycle: <CycleDemo lang={language} />,
    nutrition: <NutritionDemo lang={language} />,
    movement: <MovementDemo lang={language} />,
    care: <CareDemo lang={language} />,
    habits: <HabitsDemo lang={language} />,
    report: <ReportDemo lang={language} />,
    partner: <PartnerDemo lang={language} />,
  };
  return <div className="app-surface" data-feature={feature}>{demos[feature]}</div>;
}
