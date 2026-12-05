'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Image from 'next/image';
import { Icon } from '@/components/ui/Icon';
import { Logo } from '@/components/ui/Logo';
import { CycleSummary } from '@/features/dashboard/components/CycleHero';
import { Rings } from '@/features/dashboard/components/TodayRings';
import { dashboardText } from '@/features/dashboard/dashboardText';
import type { ShowcaseFeature } from './landingContent';

export type Feature = ShowcaseFeature;
type Lang = 'es' | 'en';

/*
 * Landing demos rendered with the app's own Tailwind tokens (inside .app-surface,
 * which restores the app palette over the landing campaign palette). The cycle card
 * is the real dashboard component fed with the same sample cycle guests see.
 */

const pill = 'inline-flex items-center justify-center gap-1.5 min-h-10 px-3.5 rounded-full text-xs font-semibold transition-colors cursor-pointer';
const pillMuted = `${pill} bg-muted text-foreground hover:bg-segmented`;

function Screen({ children, lang, title, subtitle }: { children: ReactNode; lang: Lang; title: string; subtitle?: string }) {
  return (
    <div className="bg-card rounded-[28px] border border-border p-3.5 md:p-5 flex flex-col gap-2.5 md:gap-4 text-foreground">
      <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5 font-semibold text-foreground"><Logo size={18} />Azela</span>
        <span>{lang === 'es' ? 'Vista de ejemplo' : 'Sample view'}</span>
      </div>
      <div>
        <h3 className="text-foreground text-base md:text-lg font-semibold tracking-tight leading-tight">{title}</h3>
        {subtitle && <p className="hidden md:block text-xs text-muted-foreground mt-1 leading-snug">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

function Row({ icon, tone, label, value, action }: { icon: string; tone: string; label: string; value: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 min-w-0">
      <div className="flex items-center gap-3 min-w-0">
        <span className={`size-10 rounded-full flex items-center justify-center shrink-0 ${tone}`} aria-hidden="true"><Icon name={icon} size={18} /></span>
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground leading-snug">{label}</p>
          <p className="text-sm font-semibold text-foreground leading-snug">{value}</p>
        </div>
      </div>
      {action}
    </div>
  );
}

function Segmented<T extends string | number>({ label, options, value, onChange }: { label: string; options: { value: T; label: string; icon?: string }[]; value: T; onChange: (value: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 rounded-full bg-muted p-1">
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 min-h-9 px-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${value === option.value ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'}`}
        >
          {option.icon && <Icon name={option.icon} size={15} />}{option.label}
        </button>
      ))}
    </div>
  );
}

/** `task` rows strike through when done; selection rows (PDF sections) just stay checked. */
function CheckRow({ checked, onChange, label, detail, task = true, className = '' }: { checked: boolean; onChange: () => void; label: string; detail?: ReactNode; task?: boolean; className?: string }) {
  return (
    <label className={`flex items-center gap-2.5 md:gap-3 min-h-10 md:min-h-11 rounded-xl md:rounded-2xl bg-muted px-2.5 md:px-3 py-1.5 md:py-2 cursor-pointer ${className}`}>
      <input type="checkbox" checked={checked} onChange={onChange} className="sr-only peer" />
      <span className={`size-5 md:size-6 rounded-full grid place-items-center shrink-0 transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-foreground ${checked ? (task ? 'bg-verde text-white dark:text-[#2A1A22]' : 'bg-primary text-primary-foreground') : 'border-[1.5px] border-border-empty bg-card'}`} aria-hidden="true">
        {checked && <Icon name="check" size={14} weight="bold" />}
      </span>
      <span className={`flex-1 min-w-0 text-xs md:text-sm leading-snug ${checked && task ? 'text-muted-foreground line-through decoration-1' : 'text-foreground'}`}>{label}</span>
      {detail}
    </label>
  );
}

function Note({ children }: { children: ReactNode }) {
  return <p className="hidden md:flex gap-1.5 text-xs text-muted-foreground leading-snug"><Icon name="info" size={14} className="mt-px" />{children}</p>;
}

/* ---------- PMOS: today's status (mirrors PmosTodayBar + symptom grid) ---------- */
const SEVERITY = {
  es: ['Sin marcar', 'Leve', 'Moderada', 'Intensa'],
  en: ['Not rated', 'Mild', 'Moderate', 'Severe'],
};
const SEVERITY_TONE = ['bg-muted text-muted-foreground', 'bg-rosa-soft text-vino', 'bg-durazno-soft text-durazno-ink', 'bg-vino text-white dark:text-[#2A1A22]'];

function PmosDemo({ lang }: { lang: Lang }) {
  const es = lang === 'es';
  const symptoms = es ? ['Fatiga', 'Acné', 'Antojos', 'Hinchazón', 'Caída del cabello', 'Ánimo bajo'] : ['Fatigue', 'Acne', 'Cravings', 'Bloating', 'Hair shedding', 'Low mood'];
  const [levels, setLevels] = useState([1, 0, 2, 0, 0, 0]);
  const [taken, setTaken] = useState(false);
  const active = levels.map((level, i) => ({ level, name: symptoms[i] })).filter((s) => s.level > 0).sort((a, b) => b.level - a.level);
  const summary = active.length === 0
    ? (es ? 'Síntomas sin evaluar' : 'Symptoms not rated')
    : active.slice(0, 2).map((s) => `${s.name} (${SEVERITY[lang][s.level].toLowerCase()})`).join(' · ') + (active.length > 2 ? ` +${active.length - 2}` : '');
  return (
    <Screen lang={lang} title={es ? 'Estado diario de SOMP' : 'Daily PMOS status'} subtitle={es ? 'Toca un síntoma para cambiar su intensidad.' : 'Tap a symptom to change its intensity.'}>
      <div className="rounded-2xl border border-border p-2.5 md:p-3 flex flex-col gap-2 md:gap-3">
        <Row icon="monitor_heart" tone="bg-rosa-soft text-vino" label={es ? 'Síntomas y piel hoy' : 'Symptoms & skin today'} value={<span aria-live="polite">{summary}</span>} />
        <div className="h-px bg-border-separator" />
        <Row
          icon="medication"
          tone="bg-verde-soft text-verde-ink"
          label={es ? 'Medicación de hoy' : 'Today’s medication'}
          value={<span className="tabular-nums" aria-live="polite">{taken ? (es ? 'Todas las tomas de hoy listas' : 'All doses taken today') : (es ? '1 de 2 tomas' : '1 of 2 doses')}</span>}
          action={
            <button type="button" onClick={() => setTaken((v) => !v)} aria-pressed={taken} className={`${pill} ${taken ? 'bg-muted text-foreground hover:bg-segmented' : 'bg-verde-soft text-verde-ink hover:opacity-90'}`}>
              <Icon name={taken ? 'remove' : 'check'} size={15} />{taken ? (es ? 'Deshacer' : 'Undo') : (es ? 'Toma 20:00' : '8 pm dose')}
            </button>
          }
        />
      </div>
      <div className="grid grid-cols-2 gap-1.5 md:gap-2" role="group" aria-label={es ? 'Síntomas de ejemplo' : 'Sample symptoms'}>
        {symptoms.map((name, i) => (
          <button
            key={name}
            type="button"
            onClick={() => setLevels((old) => old.map((v, n) => (n === i ? (v + 1) % 4 : v)))}
            aria-label={`${name}: ${SEVERITY[lang][levels[i]]}`}
            className={`min-h-10 md:min-h-12 rounded-xl md:rounded-2xl px-3 py-1.5 md:py-2 text-left flex flex-col justify-center transition-colors cursor-pointer ${i >= 4 ? 'hidden md:flex' : ''} ${SEVERITY_TONE[levels[i]]}`}
          >
            <span className="text-[13px] font-semibold leading-tight">{name}</span>
            <span className="text-[11px] leading-tight opacity-90">{SEVERITY[lang][levels[i]]}</span>
          </button>
        ))}
      </div>
      <Note>{es ? 'Un síntoma sin marcar no cuenta como cero en tus promedios.' : 'An unrated symptom does not count as zero in your averages.'}</Note>
    </Screen>
  );
}

/* ---------- Cycle: the real dashboard card with the guest sample cycle ---------- */
function CycleDemo({ lang }: { lang: Lang }) {
  const text = dashboardText[lang];
  const es = lang === 'es';
  return (
    <div className="flex flex-col gap-2">
      <div className="rounded-[28px] border border-border overflow-hidden">
        <CycleSummary
          lang={lang} cycleDay={16} cycleLength={28} periodLength={5} ovulationDay={14}
          phase="Luteal" tone="luteal" possible periodText="~13 d" stacked
          confidence={`${text.confidence} ${text.confidenceLevels.low.toLowerCase()} · ${es ? 'tus ciclos van de 29 a 41 días' : 'your cycles range from 29 to 41 days'}`}
        />
      </div>
      <p className="hidden md:block rounded-2xl border border-border bg-card px-3 py-2 text-xs text-muted-foreground leading-snug">{es ? 'Toca una fase para ver sus sugerencias. Las fases son estimaciones: si tu ciclo es irregular, guíate por cómo te sientes.' : 'Tap a phase to preview its suggestions. Phases are estimates: if your cycle is irregular, follow how you feel.'}</p>
    </div>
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
  const [day, setDay] = useState(2);
  const [swaps, setSwaps] = useState<Record<string, number>>({});
  const [list, setList] = useState<number[]>([0]);
  const menuOf = (d: number) => MEALS.map((_, m) => dishFor(m, d, swaps[`${d}-${m}`] ?? 0));
  const menu = menuOf(day);
  const protein = menu.reduce((sum, dish) => sum + dish.protein, 0);
  const inList = list.includes(day);
  const listCount = list.reduce((sum, d) => sum + menuOf(d).reduce((n, dish) => n + dish.ingredients, 0), 0);
  return (
    <Screen lang={lang} title={es ? 'Mi menú de la semana' : 'My weekly menu'} subtitle={es ? 'Cada día, un menú distinto. Toca un día o cambia un plato.' : 'A different menu every day. Tap a day or swap a dish.'}>
      <div className="grid grid-cols-7 gap-1" role="group" aria-label={es ? 'Días de la semana' : 'Days of the week'}>
        {WEEKDAYS[lang].short.map((label, i) => (
          <button
            key={label}
            type="button"
            aria-pressed={day === i}
            aria-label={WEEKDAYS[lang].long[i]}
            onClick={() => setDay(i)}
            className={`flex flex-col items-center justify-center gap-1 min-h-10 md:min-h-12 rounded-xl text-[11px] font-semibold transition-[background-color,color,transform] duration-300 cursor-pointer active:scale-95 ${day === i ? 'bg-foreground text-background' : 'bg-muted text-foreground hover:bg-segmented'}`}
          >
            {label}
            <span className="flex gap-0.5" aria-hidden="true">
              {MEALS.map((m) => <span key={m.key} className={`size-1 rounded-full ${day === i ? 'bg-background' : list.includes(i) ? 'bg-verde' : 'bg-rosa'}`} />)}
            </span>
          </button>
        ))}
      </div>
      <div className="flex items-baseline justify-between gap-3">
        <p key={day} className="text-sm font-semibold motion-safe:animate-fade-in">{WEEKDAYS[lang].long[day]}</p>
        <p className="text-[11px] text-muted-foreground tabular-nums" aria-live="polite">{es ? `${protein} g de proteína en el día` : `${protein} g protein today`}</p>
      </div>
      <ul className="flex flex-col gap-1 md:gap-1.5 p-0 m-0 list-none">
        {MEALS.map((meal, m) => {
          const dish = menu[m];
          const turns = swaps[`${day}-${m}`] ?? 0;
          return (
            <li key={`${day}-${meal.key}-${dish.img}`} className="flex items-center gap-2.5 md:gap-3 rounded-2xl bg-muted p-1 md:p-1.5 pr-2 motion-safe:animate-rise" style={{ animationDelay: `${m * 70}ms` }}>
              <span className="relative size-10 md:size-14 rounded-xl overflow-hidden shrink-0 bg-card">
                <Image src={`/recipes/thumbs/${dish.img}.webp`} alt="" fill sizes="56px" className="object-cover" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground"><Icon name={meal.icon} size={13} />{meal[lang]}</span>
                <span className="block text-[13px] font-semibold leading-tight text-foreground truncate md:whitespace-normal md:line-clamp-2">{dish[lang]}</span>
                <span className="block text-[11px] text-muted-foreground tabular-nums">{dish.protein} g {es ? 'proteína' : 'protein'} · {dish.ingredients} {es ? 'ingredientes' : 'ingredients'}</span>
              </span>
              <button
                type="button"
                aria-label={es ? `Cambiar ${meal.es.toLowerCase()}: ${dish.es}` : `Swap ${meal.en.toLowerCase()}: ${dish.en}`}
                onClick={() => setSwaps((old) => ({ ...old, [`${day}-${m}`]: turns + 1 }))}
                className="size-10 grid place-items-center rounded-full bg-card text-foreground shrink-0 cursor-pointer hover:bg-segmented transition-colors"
              >
                <span className="grid place-items-center motion-safe:transition-transform motion-safe:duration-500" style={{ transform: `rotate(${turns * 180}deg)` }}><Icon name="sync" size={16} /></span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-border p-2 pl-3">
        <span className="text-xs text-muted-foreground leading-snug" role="status">
          <Icon name="task_alt" size={14} className="inline -mt-0.5 mr-1" />
          {es ? 'Lista de compras' : 'Shopping list'}: <strong className="text-foreground tabular-nums">{listCount}</strong> {es ? 'ingredientes' : 'ingredients'}
        </span>
        <button
          type="button"
          aria-pressed={inList}
          onClick={() => setList((old) => (inList ? old.filter((d) => d !== day) : [...old, day]))}
          className={`${pill} shrink-0 ${inList ? 'bg-verde-soft text-verde-ink' : 'bg-primary text-primary-foreground hover:bg-primary/90'}`}
        >
          <Icon name={inList ? 'check' : 'add'} size={15} />{inList ? (es ? 'En la lista' : 'On the list') : (es ? 'Añadir día' : 'Add day')}
        </button>
      </div>
      <Note>{es ? 'Recetas del catálogo, valores por porción. Es un ejemplo, no un plan nutricional.' : 'Catalog recipes, values per serving. A sample, not a nutrition plan.'}</Note>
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
  const mode = { 1: { es: 'Suave', en: 'Gentle' }, 2: { es: 'Moderado', en: 'Moderate' }, 3: { es: 'Intenso', en: 'Intense' } }[energy];
  const now = routine.exercises[Math.min(current, routine.exercises.length - 1)];
  const set = Math.min(now.sets, Math.floor(progress * now.sets) + 1);
  const choose = (next: () => void) => { session.reset(); next(); };

  return (
    <Screen lang={lang} title={es ? 'Tu rutina de hoy' : 'Your routine today'} subtitle={es ? 'Elige según tu energía y sigue la sesión paso a paso.' : 'Pick by your energy and follow the session step by step.'}>
      <Segmented
        label={es ? 'Mi energía hoy' : 'My energy today'}
        value={energy}
        onChange={(v) => choose(() => { setEnergy(v); setPick(0); })}
        options={[{ value: 1, label: es ? 'Baja' : 'Low', icon: 'bolt' }, { value: 2, label: es ? 'Media' : 'Medium', icon: 'bolt' }, { value: 3, label: es ? 'Alta' : 'High', icon: 'bolt' }]}
      />
      <div className="grid grid-cols-2 gap-2" role="group" aria-label={es ? `Rutinas en modo ${mode.es.toLowerCase()}` : `${mode.en} routines`}>
        {ROUTINES[energy].map((item, i) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={pick === i}
            onClick={() => choose(() => setPick(i))}
            className={`flex items-center gap-2 rounded-2xl p-1.5 pr-2 text-left cursor-pointer border-[1.5px] transition-colors motion-safe:animate-rise ${pick === i ? 'border-rosa bg-rosa-soft' : 'border-transparent bg-muted hover:bg-segmented'}`}
            style={{ animationDelay: `${i * 60}ms` }}
          >
            <span className="relative size-11 rounded-xl overflow-hidden shrink-0 bg-card"><Image src={item.img} alt="" fill sizes="44px" className="object-cover" /></span>
            <span className="min-w-0">
              <span className="block text-[12px] font-semibold leading-tight text-foreground line-clamp-2">{item[lang]}</span>
              <span className="block text-[11px] text-muted-foreground tabular-nums">{item.minutes} min · {item.exercises.length} {es ? 'ejercicios' : 'exercises'}</span>
            </span>
          </button>
        ))}
      </div>

      <div className="flex items-center gap-3 rounded-2xl bg-lila-soft p-2.5">
        <TimerRing value={finished ? 1 : (current + progress) / routine.exercises.length}>
          {finished ? <Icon name="check" size={18} weight="bold" /> : `${current + 1}/${routine.exercises.length}`}
        </TimerRing>
        <div className="min-w-0 flex-1" role="status">
          <p className="text-[11px] font-medium text-lila-ink">{finished ? (es ? 'Sesión completa' : 'Session complete') : running ? (es ? 'Ahora' : 'Now') : (es ? `Modo ${mode.es.toLowerCase()}` : `${mode.en} mode`)}</p>
          <p key={finished ? 'done' : current} className="text-sm font-semibold text-foreground leading-tight truncate motion-safe:animate-rise">
            {finished ? (es ? '¡Bien hecho! Anótala en tu diario.' : 'Well done! Add it to your log.') : now[lang]}
          </p>
          {!finished && <p className="text-[11px] text-muted-foreground tabular-nums">{es ? `Serie ${set} de ${now.sets}` : `Set ${set} of ${now.sets}`} · {now.reps[lang]}</p>}
        </div>
        <button
          type="button"
          onClick={() => (finished ? session.reset() : session.setRunning(!running))}
          aria-label={finished ? (es ? 'Repetir sesión' : 'Restart session') : running ? (es ? 'Pausar sesión' : 'Pause session') : (es ? 'Empezar sesión' : 'Start session')}
          className="size-11 grid place-items-center rounded-full bg-foreground text-background shrink-0 cursor-pointer transition-transform active:scale-90"
        >
          <Icon name={finished ? 'sync' : running ? 'pause' : 'play_arrow'} size={18} weight="fill" />
        </button>
      </div>

      <ol className="flex flex-col gap-1 md:gap-1.5 p-0 m-0 list-none" aria-label={routine[lang]}>
        {routine.exercises.map((item, i) => {
          const done = i < current;
          const active = i === current && !finished;
          const showMobile = finished ? i < 2 : (i === current || i === (current >= routine.exercises.length - 1 ? current - 1 : current + 1));
          return (
            <li key={`${routine.id}-${i}`} className={`relative overflow-hidden items-center gap-2.5 md:gap-3 min-h-9 md:min-h-11 rounded-xl md:rounded-2xl px-2.5 md:px-3 py-1.5 md:py-2 motion-safe:animate-rise transition-colors bg-muted ${showMobile ? 'flex' : 'hidden md:flex'} ${active ? 'ring-[1.5px] ring-inset ring-rosa' : ''}`} style={{ animationDelay: `${120 + i * 60}ms` }}>
              {active && <span className="absolute inset-y-0 left-0 bg-rosa-soft transition-[width] duration-100 ease-linear" style={{ width: `${progress * 100}%` }} aria-hidden="true" />}
              <span className={`relative size-6 rounded-full grid place-items-center shrink-0 text-[11px] font-semibold transition-colors ${done ? 'bg-verde text-white dark:text-[#2A1A22]' : active ? 'bg-vino text-white dark:text-[#2A1A22]' : 'border-[1.5px] border-border-empty bg-card text-muted-foreground'}`} aria-hidden="true">
                {done ? <Icon name="check" size={13} weight="bold" /> : i + 1}
              </span>
              <span className={`relative flex-1 min-w-0 text-[13px] leading-snug truncate ${done ? 'text-muted-foreground line-through decoration-1' : 'text-foreground font-medium'}`}>{item[lang]}</span>
              <span className="relative inline-flex items-center gap-1 text-[11px] text-muted-foreground tabular-nums shrink-0">{item.sets} × {item.reps[lang]}<span aria-hidden="true">·</span><Icon name="hourglass_empty" size={11} /><span className="sr-only">{es ? 'descanso ' : 'rest '}</span>{item.rest} s</span>
            </li>
          );
        })}
      </ol>
      <Note>{es ? 'Sesión acelerada de ejemplo. En la app cada ejercicio tiene su video guiado y su descanso.' : 'Sped-up sample session. In the app every exercise has its guided video and rest.'}</Note>
    </Screen>
  );
}

/* ---------- Skin: routine + zone notes ---------- */
function CareDemo({ lang }: { lang: Lang }) {
  const es = lang === 'es';
  const [evening, setEvening] = useState(false);
  const [done, setDone] = useState<number[]>([0]);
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
          <CheckRow key={step} label={step} checked={done.includes(i)} className={i === 2 ? 'hidden md:flex' : ''} onChange={() => setDone((old) => (old.includes(i) ? old.filter((x) => x !== i) : [...old, i]))} />
        ))}
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium text-muted-foreground">{es ? 'Acné leve · zonas' : 'Mild acne · areas'}</p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={es ? 'Zonas de ejemplo' : 'Sample areas'}>
          {zones.map((zone, i) => (
            <button key={zone} type="button" aria-pressed={picked.includes(i)} onClick={() => setPicked((old) => (old.includes(i) ? old.filter((x) => x !== i) : [...old, i]))} className={`${pill} border-[1.5px] ${picked.includes(i) ? 'border-rosa bg-rosa-soft text-vino' : 'border-transparent bg-muted text-foreground hover:bg-segmented'}`}>
              {zone}
            </button>
          ))}
        </div>
      </div>
      <div className="hidden md:block">
        <Row icon="skincare" tone="bg-agua-soft text-agua-ink" label={es ? 'Producto en uso' : 'Product in use'} value={es ? 'Sérum habitual · desde el 3 nov' : 'Usual serum · since Nov 3'} />
      </div>
      <Note>{es ? 'Organiza tu rutina personal. No es una recomendación de productos.' : 'Organize your personal routine. This is not a product recommendation.'}</Note>
    </Screen>
  );
}

/* ---------- Habits: rings (real TodayRings component) ---------- */
function HabitsDemo({ lang }: { lang: Lang }) {
  const es = lang === 'es';
  const [water, setWater] = useState(5);
  const [sleep, setSleep] = useState(true);
  const [pause, setPause] = useState(false);
  const habits = [
    { key: 'water', label: es ? 'Agua' : 'Water', value: `${water} / 8`, color: 'var(--agua)', ratio: water / 8, icon: 'water_drop', tone: 'bg-agua-soft text-agua-ink' },
    { key: 'sleep', label: es ? 'Sueño registrado' : 'Sleep logged', value: sleep ? '7 h 30' : '—', color: 'var(--lila)', ratio: sleep ? 1 : 0, icon: 'bedtime', tone: 'bg-lila-soft text-lila-ink' },
    { key: 'pause', label: es ? 'Pausa consciente' : 'Mindful break', value: pause ? '1 / 1' : '0 / 1', color: 'var(--verde)', ratio: pause ? 1 : 0, icon: 'self_improvement', tone: 'bg-verde-soft text-verde-ink' },
  ];
  const complete = habits.filter((h) => h.ratio >= 1).length;
  return (
    <Screen lang={lang} title={es ? 'Hábitos de hoy' : 'Today’s habits'}>
      <div className="flex items-center gap-3 sm:gap-4">
        <div className="w-24 md:w-32 shrink-0">
          {/* Thin strokes keep a ~68px hole in the middle so the count never collides with the inner ring. */}
          <Rings rings={habits.map((h) => ({ value: h.ratio, color: h.color }))} size={128} stroke={8} gap={3}>
            <span className="flex flex-col items-center gap-0.5 text-center">
              <span className="text-lg font-semibold leading-none tabular-nums">{complete}<span className="text-muted-foreground font-medium">/3</span></span>
              <span className="text-[10px] font-medium uppercase tracking-wide leading-none text-muted-foreground">{es ? 'listos' : 'done'}</span>
            </span>
          </Rings>
        </div>
        <ul className="flex-1 min-w-0 flex flex-col gap-2" aria-live="polite">
          {habits.map((h) => (
            <li key={h.key} className="flex items-center gap-2 min-w-0">
              <span className="size-2.5 rounded-full shrink-0" style={{ background: h.color }} aria-hidden="true" />
              <span className="text-xs text-muted-foreground truncate flex-1">{h.label}</span>
              <span className="text-xs font-semibold tabular-nums">{h.value}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-agua-soft px-3 py-2">
        <span className="inline-flex items-center gap-2 text-sm font-semibold text-agua-ink"><Icon name="water_drop" size={18} />{es ? 'Vasos de agua' : 'Glasses of water'}</span>
        <span className="inline-flex items-center gap-1.5">
          <button type="button" aria-label={es ? 'Quitar un vaso' : 'Remove a glass'} disabled={water === 0} onClick={() => setWater((v) => v - 1)} className="size-10 grid place-items-center rounded-full bg-card text-foreground disabled:opacity-40 cursor-pointer"><Icon name="remove" size={16} /></button>
          <output className="w-6 text-center text-sm font-semibold tabular-nums">{water}</output>
          <button type="button" aria-label={es ? 'Añadir un vaso' : 'Add a glass'} disabled={water === 8} onClick={() => setWater((v) => v + 1)} className="size-10 grid place-items-center rounded-full bg-card text-foreground disabled:opacity-40 cursor-pointer"><Icon name="add" size={16} /></button>
        </span>
      </div>
      <div className="grid grid-cols-2 md:flex md:flex-col gap-1.5">
        <CheckRow label={habits[1].label} checked={sleep} onChange={() => setSleep((v) => !v)} />
        <CheckRow label={habits[2].label} checked={pause} onChange={() => setPause((v) => !v)} />
      </div>
      <Note>{es ? 'Metas de ejemplo: en la app defines las tuyas.' : 'Sample goals: in the app you set your own.'}</Note>
    </Screen>
  );
}

/* ---------- Appointment: observations + PDF sections ---------- */
function ReportDemo({ lang }: { lang: Lang }) {
  const es = lang === 'es';
  const sections = es
    ? ['Ciclo y síntomas', 'Medicación', 'Resultados de laboratorio', 'Historial médico', 'Chequeo de salud mental']
    : ['Cycle and symptoms', 'Medication', 'Lab results', 'Medical history', 'Mental-health check'];
  const [on, setOn] = useState([true, true, true, false, false]);
  const count = on.filter(Boolean).length;
  return (
    <Screen lang={lang} title={es ? 'Preparar mi consulta' : 'Prepare my appointment'}>
      <div className="rounded-2xl bg-rosa-soft p-2.5 md:p-3 flex flex-col gap-1">
        <p className="text-xs font-medium text-vino inline-flex items-center gap-1.5"><Icon name="edit_note" size={15} />{es ? 'Observación guardada · 12 nov' : 'Saved observation · Nov 12'}</p>
        <p className="text-xs md:text-sm text-foreground leading-snug line-clamp-2 md:line-clamp-none">{es ? '«Más cansancio la semana antes de la regla. ¿Revisamos mis análisis de hierro?»' : '“More tired the week before my period. Can we review my iron labs?”'}</p>
      </div>
      <div className="grid grid-cols-2 gap-1.5 md:gap-2">
        <div className="rounded-2xl bg-muted p-2.5 md:p-3"><p className="text-[11px] text-muted-foreground">{es ? 'Energía media' : 'Average energy'}</p><p className="text-base md:text-lg font-semibold tabular-nums leading-tight">6,4<span className="text-xs text-muted-foreground font-medium"> /10</span></p><p className="text-[11px] text-muted-foreground tabular-nums">{es ? 'n = 21 registros' : 'n = 21 entries'}</p></div>
        <div className="rounded-2xl bg-muted p-2.5 md:p-3"><p className="text-[11px] text-muted-foreground">{es ? 'Sueño medio' : 'Average sleep'}</p><p className="text-base md:text-lg font-semibold tabular-nums leading-tight">7,1<span className="text-xs text-muted-foreground font-medium"> h</span></p><p className="text-[11px] text-muted-foreground tabular-nums">{es ? 'n = 18 registros' : 'n = 18 entries'}</p></div>
      </div>
      <div className="grid grid-cols-2 md:flex md:flex-col gap-1.5" role="group" aria-label={es ? 'Secciones del PDF' : 'PDF sections'}>
        {sections.map((name, i) => (
          <CheckRow key={name} label={name} checked={on[i]} onChange={() => setOn((old) => old.map((v, n) => (n === i ? !v : v)))} task={false} className={i === 4 ? 'hidden md:flex' : ''} detail={<Icon name={on[i] ? 'visibility' : 'visibility_off'} size={17} className="hidden md:block text-muted-foreground" />} />
        ))}
      </div>
      <div className="flex items-center justify-between gap-3" role="status">
        <span className="text-xs text-muted-foreground"><strong className="text-foreground tabular-nums">{count}</strong> {es ? (count === 1 ? 'sección en tu PDF' : 'secciones en tu PDF') : (count === 1 ? 'section in your PDF' : 'sections in your PDF')}</span>
        <span className={`${pill} bg-primary text-primary-foreground cursor-default`} aria-hidden="true"><Icon name="download" size={15} />PDF</span>
      </div>
      <Note>{es ? 'Tú revisas y compartes el PDF. No se envía automáticamente a tu profesional.' : 'You review and share the PDF. It is never sent to your clinician automatically.'}</Note>
    </Screen>
  );
}

/* ---------- Partner: explicit, directional sharing ---------- */
function PartnerDemo({ lang }: { lang: Lang }) {
  const es = lang === 'es';
  const [shared, setShared] = useState([false, false, false]);
  const options = es
    ? [['Tarjeta de bienestar (24 h)', 'Hoy necesito un día tranquilo.'], ['Periodos desde una fecha', 'Periodo del 12 al 16 de noviembre.'], ['Fechas íntimas elegidas', '2 fechas, sin más detalles.']]
    : [['Wellbeing card (24 h)', 'I need a quiet day today.'], ['Periods from a date', 'Period from November 12 to 16.'], ['Chosen intimate dates', '2 dates, no other details.']];
  return (
    <Screen lang={lang} title={es ? 'Compartir con mi pareja' : 'Sharing with my partner'} subtitle={es ? 'Todo empieza apagado. Activa solo lo que quieras.' : 'Everything starts off. Turn on only what you want.'}>
      <div className="flex flex-col gap-1.5">
        {options.map(([label], i) => (
          <button key={label} type="button" role="switch" aria-checked={shared[i]} onClick={() => setShared((old) => old.map((v, n) => (n === i ? !v : v)))} className={`items-center justify-between gap-3 min-h-10 md:min-h-11 rounded-xl md:rounded-2xl bg-muted px-2.5 md:px-3 py-1.5 md:py-2 text-left cursor-pointer ${i === 2 ? 'hidden md:flex' : 'flex'}`}>
            <span className="text-xs md:text-sm text-foreground leading-snug">{label}</span>
            <span className={`relative h-6 w-10 rounded-full shrink-0 transition-colors ${shared[i] ? 'bg-primary' : 'bg-border-empty'}`} aria-hidden="true">
              <span className={`absolute top-0.5 size-5 rounded-full bg-card transition-[left] ${shared[i] ? 'left-[18px]' : 'left-0.5'}`} />
            </span>
          </button>
        ))}
      </div>
      <div className="rounded-2xl border border-border p-2.5 md:p-3 flex flex-col gap-1.5 md:gap-2.5" aria-live="polite">
        <p className="text-xs font-medium text-muted-foreground">{es ? 'Lo que ve tu pareja' : 'What your partner sees'}</p>
        {options.map(([label, preview], i) => (
          <p key={label} className={`items-start gap-2 text-xs md:text-sm leading-snug ${i === 2 ? 'hidden md:flex' : 'flex'} ${shared[i] ? 'text-foreground' : 'text-muted-foreground'}`}>
            <Icon name={shared[i] ? 'check_circle' : 'lock'} size={15} className={`mt-0.5 ${shared[i] ? 'text-verde-ink' : ''}`} />
            {shared[i] ? preview : (es ? 'Nada compartido' : 'Nothing shared')}
          </p>
        ))}
      </div>
      <button type="button" disabled={!shared.some(Boolean)} onClick={() => setShared([false, false, false])} className={`${pillMuted} w-full disabled:opacity-50 disabled:cursor-not-allowed ${shared.some(Boolean) ? 'flex' : 'hidden md:flex'}`}>
        <Icon name="link_off" size={16} />{es ? 'Dejar de compartir' : 'Stop sharing'}
      </button>
      <Note>{es ? 'No se comparten síntomas, fotos, protección ni número de encuentros.' : 'Symptoms, photos, protection and number of encounters are never shared.'}</Note>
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
