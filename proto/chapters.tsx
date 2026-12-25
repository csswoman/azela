'use client';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { primaryBtn, softBtn } from '@/components/ui/classes';
import { MoodSelector } from '@/features/cycle/components/MoodSelector';
import { EnergyPicker, SleepDial, StressPicker, type SleepQuality } from '@/features/cycle/components/VitalsInputs';
import { SymptomGrid } from '@/features/cycle/components/SymptomGrid';
import { SymptomBubblesCard } from '@/features/cycle/patterns/SymptomBubblesCard';
import { PATTERNS_TEXT } from '@/features/cycle/patterns/patternsText';
import { CycleHero } from '@/features/dashboard/components/CycleHero';
import { WeekBoard } from '@/features/planner/board/WeekBoard';
import RoutineShelf from '@/features/skincare/RoutineShelf';
import { ReportSheet } from '@/features/health/visit/ReportSheet';
import { REPORT_PARTS } from '@/features/health/visit/useReport';
import { BOARD_SLOTS, entryOn } from '@/lib/planner/weekBoard';
import type { SymptomStat } from '@/lib/cycle/patterns';
import type { SymptomScores } from '@/lib/pmos/symptomCatalog';
import { weekDates, type RoutineTime } from '@/lib/skincare/skincare';
import type { Mood } from '@/types';
import { useActive, type ChapterId } from './features';
import { BLANK_WEEK_FILL, PLAN_START, PRODUCTS, SYMPTOM_STATS, WEEK_MENU, demoDays, today } from './sample';
import s from './landing.module.css';

const LANG = 'es' as const;
const tile = 'min-w-0 rounded-card p-5 sm:p-6';

function Chapter({ id, title, body, cta, href, photo, focus, alt, cut, tone, children }: {
  id: ChapterId; title: string; body: string; cta: string; href: string; photo?: string; focus?: string; alt?: string; cut?: boolean;
  tone: string; children: ReactNode;
}) {
  const { active } = useActive();
  return (
    <div role="tabpanel" id={`panel-${id}`} data-id={id} className={s.chapter} data-tone={tone} aria-labelledby={`tab-${id}`} hidden={active !== id}>
      <div className={s.chapterCopy}>
        <h3>{title}</h3>
        <p>{body}</p>
        <Link href={href} className={s.textLink}>{cta}<Icon name="arrow_forward" size={17} /></Link>
        {photo && <figure className={s.chapterPhoto} data-cut={cut}><Image src={photo} alt={alt ?? ''} fill style={{ objectPosition: focus }} /></figure>}
      </div>
      <div className={`app-surface ${s.demo}`}>{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------- Daily log */

export function LogChapter() {
  const [mood, setMood] = useState<Mood | null>(null);
  const [energy, setEnergy] = useState<number | null>(null);
  const [sleep, setSleep] = useState<number | null>(null);
  const [quality, setQuality] = useState<SleepQuality | null>(null);
  const [stress, setStress] = useState<number | null>(null);
  return (
    <Chapter id="registro" tone="blush" title="Tu día, anotado con unos toques."
      body="Una carita para el ánimo, rayos para la energía, un dial para el sueño. Anota lo que quieras: lo que dejas en blanco queda sin registrar, no como cero."
      cta="Crear mi cuenta" href="/register" photo="/landing/explorer/pmos.webp" focus="50% 24%" alt="Mujer de cabello rubio ondulado, sentada con las piernas cruzadas, mirando su teléfono.">
      <div className={`grid gap-3 lg:grid-cols-12 ${s.swipe}`}>
        <div className="flex min-w-0 flex-col gap-3 lg:col-span-7">
          <div className={`${tile} bg-rosa-soft-solid`}><MoodSelector lang={LANG} selectedMood={mood} onMoodSelect={setMood} /></div>
          <div className={`${tile} bg-durazno-soft-solid`}><EnergyPicker lang={LANG} level={energy ?? 5} recorded={energy != null} onChange={setEnergy} /></div>
        </div>
        <div className="flex min-w-0 flex-col gap-3 lg:contents">
          <div className={`${tile} bg-[#6B4C99] dark:bg-[#41335a] lg:col-span-5`}>
            <SleepDial lang={LANG} hours={sleep ?? 7.5} recorded={sleep != null} imported={false} onHoursChange={setSleep} quality={quality} onQualityChange={setQuality} />
          </div>
          <div className={`${tile} bg-agua-soft-solid max-sm:hidden lg:col-span-12`}><StressPicker lang={LANG} stress={stress} onChange={setStress} /></div>
        </div>
      </div>
    </Chapter>
  );
}

/* -------------------------------------------------------------- Symptoms */

export function SymptomsChapter() {
  const [scores, setScores] = useState<SymptomScores>({ fatigue: 2, cravings: 3, acne: 1 });
  const [configured, setConfigured] = useState<string[]>(['fatigue', 'sleep_difficulty', 'cravings', 'bloating', 'acne', 'cramps']);
  const days = useMemo(demoDays, []);
  return (
    <Chapter id="sintomas" tone="lavender" title="Tus síntomas, con su intensidad."
      body="Toca una burbuja y dile cuánto lo sentiste. Con los días, Azela te muestra cuáles se repiten y en qué momento del ciclo."
      cta="Conocer la sección SOMP" href="/pmos" photo="/landing/model-lilac.webp" cut>
      <div className={`grid gap-3 lg:grid-cols-2 ${s.swipe}`}>
        <div className={`${tile} bg-card`}>
          <SymptomGrid lang={LANG} scores={scores} configured={configured} onConfiguredChange={setConfigured}
            onScoreChange={(k, v) => setScores((p) => { const n = { ...p }; if (v == null) delete n[k]; else n[k] = v; return n; })} />
        </div>
        <SymptomBubblesCard tx={PATTERNS_TEXT[LANG]} lang={LANG} symptoms={SYMPTOM_STATS} week={[] as SymptomStat[]} weekPrev={[]} userId="" from={days[0].iso} to={today} range={30} hideNumbers={false} />
      </div>
    </Chapter>
  );
}

/* ----------------------------------------------------------------- Cycle */

export function CycleChapter() {
  return (
    <Chapter id="ciclo" tone="peach" title="Tu ciclo como contexto, no como regla."
      body="Mira en qué fase podrías estar y cuándo podría llegar tu regla. Si tus ciclos varían mucho, la app te lo dice en lugar de adivinar."
      cta="Ver el inicio de ejemplo" href="/dashboard" photo="/landing/explorer/ciclo.webp" focus="50% 48%" alt="Mujer de cabello afro con sudadera rosa y una manta, abrazando sus rodillas con los ojos cerrados.">
      <CycleHero overview={{ loading: false } as never} />
    </Chapter>
  );
}

/* ----------------------------------------------------------------- Meals */

export function MealsChapter() {
  const [plan, setPlan] = useState(PLAN_START);
  const [calm, setCalm] = useState(false);
  const timers = useRef<number[]>([]);
  const days = weekDates(today);
  const free = days.some((d) => BOARD_SLOTS.some((slot) => !entryOn(plan, d, slot)));
  const put = (keys: string[]) => setPlan((p) => ({
    meals: [...p.meals, ...BLANK_WEEK_FILL.meals.filter((m) => keys.includes(`${m.date}|${m.slot}`) && !entryOn(p, m.date, m.slot))],
    workouts: [...p.workouts, ...BLANK_WEEK_FILL.workouts.filter((w) => keys.includes(`${w.date}|workout`) && !entryOn(p, w.date, 'workout'))],
  }));
  const fill = () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { put(days.flatMap((d) => BOARD_SLOTS.map((x) => `${d}|${x}`))); return; }
    timers.current = days.map((d, i) => window.setTimeout(() => put(BOARD_SLOTS.map((x) => `${d}|${x}`)), i * 130));
  };
  const reset = () => { timers.current.forEach(clearTimeout); setPlan(PLAN_START); };
  const planner = {
    t: (es: string) => es, days, plan, today, busy: false,
    dayProtein: (d: string) => { const g = plan.meals.filter((m) => m.date === d).reduce((n, m) => n + (WEEK_MENU[m.title]?.protein ?? 0), 0); return g || null; },
    moveTo: (entry: { id: string; date: string }, to: { date: string; slot: string }) => setPlan((p) => {
      const other = entryOn(p, to.date, to.slot as never);
      const swap = <T extends { id: string; date: string }>(x: T): T => {
        const from = entry as T & { slot?: string };
        if (x.id === entry.id) return { ...x, date: to.date, ...(to.slot === 'workout' ? {} : { slot: to.slot }) };
        if (other && x.id === other.id) return { ...x, date: entry.date, ...(from.slot ? { slot: from.slot } : {}) };
        return x;
      };
      return { meals: p.meals.map(swap), workouts: p.workouts.map(swap) };
    }),
  };
  const info = (iso: string) => {
    const d = new Date(`${iso}T12:00`);
    const weekday = d.toLocaleDateString('es', { weekday: 'long' });
    const label = `${weekday} ${d.getDate()}`;
    return { iso, short: weekday.slice(0, 3).replace(/^./, (c) => c.toUpperCase()), weekday, label, date: label, number: d.getDate(), isToday: iso === today, summary: label, tone: null };
  };
  const toggle = ({ date, slot }: { date: string; slot: string }) => setPlan((p) => {
    const id = entryOn(p, date, slot as never)?.id;
    const flip = <T extends { id: string; done: boolean }>(x: T): T => (x.id === id ? { ...x, done: !x.done } : x);
    return { meals: p.meals.map(flip), workouts: p.workouts.map(flip) };
  });
  return (
    <Chapter id="comidas" tone="leaf" title="Menos «¿qué cocino?». Más comida que disfrutas."
      body="Recetas con ingredientes que conoces, repartidas en tu semana. Cada día es una flor: sus pétalos se llenan con lo que planeas y con lo que ya hiciste."
      cta="Ver las recetas" href="/nutrition" photo="/recipes/thumbs/bowl-de-lentejas-y-aguacate.webp" focus="50% 50%">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {free
            ? <button type="button" onClick={fill} className={primaryBtn}><Icon name="auto_awesome" size={18} />Llenar la semana</button>
            : <button type="button" onClick={reset} className={`${softBtn} !bg-card`}><Icon name="undo" size={18} />Volver a empezar</button>}
          <button type="button" aria-pressed={calm} onClick={() => setCalm(!calm)} className={`${softBtn} ${calm ? '!bg-foreground !text-background' : '!bg-card'}`}><Icon name={calm ? 'visibility_off' : 'visibility'} size={18} />Sin números</button>
          <p className="basis-full text-sm text-muted-foreground sm:basis-auto sm:pl-2">Toca un «+» para añadir y una foto para marcarla como hecha.</p>
        </div>
        <WeekBoard isEs p={planner as never} info={info} showProtein={!calm} habits={null} onMoveHabit={() => {}} onDay={() => {}}
          pictureOf={(e) => WEEK_MENU[e.title]?.img ?? null} onOpen={toggle} onAdd={({ date, slot }) => put([`${date}|${slot}`])} />
      </div>
    </Chapter>
  );
}

/* -------------------------------------------------------------- Movement */

const SESSIONS = [
  { id: 'suave', name: 'Suave', icon: 'eco', tone: 'verde', title: 'Sesión suave', minutes: 15, dose: '2 × 10', photo: '/landing/explorer/movimiento.webp', cut: false,
    body: 'Movilidad, estiramientos o una caminata. Para los días en que con poco basta.', list: [['Gato y vaca', 'person_simple'], ['Puente de glúteos', 'person_simple'], ['Giro de espalda', 'person_simple'], ['Respiración lenta', 'waves']] },
  { id: 'moderada', name: 'Moderada', icon: 'bolt', tone: 'rosa', title: 'Sesión moderada', minutes: 30, dose: '3 × 12', photo: '/landing/model-stretch.webp', cut: true,
    body: 'Fuerza con pesos cómodos, pilates o cardio conversacional. Elige según cómo te sientas.', list: [['Zancada larga', 'person_simple'], ['Sentadilla con peso', 'fitness_center'], ['Remo con mancuerna', 'fitness_center'], ['Caminata', 'directions_walk']] },
  { id: 'intensa', name: 'Intensa', icon: 'local_fire_department', tone: 'durazno', title: 'Sesión intensa', minutes: 40, dose: '4 × 10', photo: '/landing/explorer/habitos.webp', cut: false,
    body: 'Fuerza con más carga, intervalos o un circuito. Elige según cómo te sientas.', list: [['Peso muerto', 'fitness_center'], ['Sentadilla', 'fitness_center'], ['Press de hombros', 'fitness_center'], ['Intervalos', 'timelapse']] },
] as const;

export function MovementChapter() {
  const [picked, setPicked] = useState(1);
  const [done, setDone] = useState<string[]>([]);
  const now = SESSIONS[picked];
  const ready = now.list.filter(([n]) => done.includes(n)).length;
  return (
    <Chapter id="movimiento" tone="sky" title="Hay días para dar más. Y días para ir despacio."
      body="Dile a la app cómo está tu energía y la sesión cambia contigo. En casa o en el gimnasio."
      cta="Encontrar una rutina" href="/routines" photo="/landing/model-sport.webp" cut>
      <div className="grid overflow-hidden rounded-card bg-card lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        <div className="relative min-h-[200px] overflow-hidden bg-[#F8DCE5] dark:bg-[#E9CBD6] lg:order-2 lg:min-h-0">
          <img key={now.id} src={now.photo} alt="" className={`absolute inset-0 size-full ${now.cut ? 'object-contain object-bottom px-4 pt-6' : 'object-cover object-[50%_70%]'}`} />
        </div>
        <div className="flex min-w-0 flex-col justify-center gap-4 p-5 sm:p-6">
          <div aria-live="polite">
            <h4 className="text-2xl font-semibold leading-tight tracking-tight text-foreground">{now.title}</h4>
            <p className="mt-1.5 text-[15px] text-muted-foreground">{now.body}</p>
          </div>
          <div role="group" aria-label="Intensidad de la sesión" className="grid grid-cols-3 gap-2">
            {SESSIONS.map((e, i) => (
              <button key={e.id} type="button" aria-pressed={i === picked} onClick={() => setPicked(i)}
                style={{ '--c': `var(--${e.tone})`, '--ct': e.tone === 'rosa' ? 'var(--vino)' : `var(--${e.tone}-ink)` } as React.CSSProperties}
                className={`flex cursor-pointer flex-col items-center gap-0.5 rounded-3xl px-1 py-3 text-[15px] font-semibold text-foreground transition-colors ${i === picked ? 'bg-[color-mix(in_srgb,var(--c)_16%,var(--card))] ring-2 ring-inset ring-[var(--c)]' : 'bg-secondary hover:bg-segmented'}`}>
                <Icon name={e.icon} size={26} className="text-[var(--ct)]" />{e.name}
                <span className="text-[13px] font-normal tabular-nums text-muted-foreground">{e.dose}</span>
              </button>
            ))}
          </div>
          <ul className="grid gap-2 sm:grid-cols-2">
            {now.list.map(([name, icon]) => {
              const on = done.includes(name);
              return (
                <li key={name}>
                  <button type="button" aria-pressed={on} onClick={() => setDone((p) => (on ? p.filter((x) => x !== name) : [...p, name]))}
                    className={`flex min-h-[48px] w-full cursor-pointer items-center gap-3 rounded-full py-2 pl-2 pr-4 text-left text-[15px] font-semibold leading-tight text-foreground transition-colors ${on ? 'bg-verde-soft-alt' : 'bg-secondary hover:bg-segmented'}`}>
                    <span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-full ${on ? 'bg-verde text-white dark:text-[#2A1A22]' : 'bg-card'}`}><Icon name={on ? 'check' : icon} size={20} weight={on ? 'bold' : undefined} /></span>{name}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="text-sm text-muted-foreground">Unos {now.minutes} minutos. {ready === now.list.length ? 'Sesión completa.' : ready ? `Llevas ${ready} de ${now.list.length}.` : 'Toca cada ejercicio cuando lo termines.'}</p>
        </div>
      </div>
    </Chapter>
  );
}

/* ------------------------------------------------------------------ Skin */

export function SkinChapter() {
  const [time, setTime] = useState<RoutineTime>('morning');
  const [done, setDone] = useState<Record<RoutineTime, string[]>>({ morning: ['p1'], evening: [] });
  const week = weekDates(today);
  const log = (t: RoutineTime) => {
    const key = t === 'morning' ? 'morning_position' : 'evening_position';
    const steps = PRODUCTS.filter((p) => p.routine_times.includes(t)).sort((a, b) => (a[key] ?? 0) - (b[key] ?? 0));
    const ids = done[t];
    const state = ids.length === 0 ? 'none' : ids.length >= steps.length ? 'done' : 'partial';
    return {
      steps, habit: { id: t }, doneIds: new Set(ids), today, legacy: false, state, candidates: [],
      stateOn: (d: string) => (d === today ? state : d > today ? 'none' : (week.indexOf(d) + (t === 'morning' ? 0 : 1)) % 3 === 2 ? 'partial' : 'done'),
      toggleStep: (id: string) => setDone((p) => ({ ...p, [t]: p[t].includes(id) ? p[t].filter((x) => x !== id) : [...p[t], id] })),
      toggleAll: () => setDone((p) => ({ ...p, [t]: state === 'done' ? [] : steps.map((x) => x.id) })),
    };
  };
  const nothing = async () => true;
  return (
    <Chapter id="piel" tone="blush" title="Tu piel también forma parte de tu historia."
      body="Tus productos en su repisa, en el orden en que los usas. Toca cada frasco al aplicarlo y cambia entre mañana y noche."
      cta="Crear mi rutina" href="/register" photo="/landing/explorer/piel.webp" focus="50% 30%" alt="Mujer de cabello rosa aplicándose crema en la mejilla, con el frasco en la otra mano.">
      <RoutineShelf lang={LANG} time={time} onTime={setTime} routines={{ morning: log('morning'), evening: log('evening') } as never}
        habits={{ loading: false } as never} skin={{ products: PRODUCTS, loading: false, patchProduct: nothing, setPositions: nothing } as never} notify={() => {}} onNewProduct={() => {}} />
    </Chapter>
  );
}

/* ----------------------------------------------------------------- Visit */

export function VisitChapter() {
  const [on, setOn] = useState<string[]>(['cycle', 'symptoms', 'meds', 'questions']);
  const [range, setRange] = useState<number>(90);
  const [asked, setAsked] = useState(false);
  const report = {
    parts: REPORT_PARTS.slice(0, 5).map((p) => ({ ...p, locked: false, on: on.includes(p.id) })), count: on.length, range, setRange, since: null,
    toggle: (id: string) => setOn((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id])),
    generating: false, error: null, ready: true, generate: () => setAsked(true),
  };
  const visit = {
    lang: LANG, today, upcoming: { specialty: 'ginecología' }, lastVisit: null, hideNumbers: false, observations: { items: [] },
    pending: [{ question: '¿Conviene repetir la prueba de glucosa?' }, { question: 'Los antojos aumentan antes de la regla' }],
  };
  return (
    <Chapter id="consulta" tone="lavender" title="Llega a tu consulta con tu historia a mano."
      body="Guarda lo que quieres comentar y elige qué partes van en el PDF. Se descarga en tu dispositivo y no se envía a nadie."
      cta="Preparar mi consulta" href="/register" photo="/landing/explorer/consulta.webp" focus="50% 34%" alt="Mujer con lentes y suéter granate, sentada en el suelo escribiendo en un cuaderno.">
      <ReportSheet visit={visit as never} report={report as never} />
      {asked && <p role="status" className="mt-3 text-sm text-muted-foreground">Aquí es solo una muestra. Con tu cuenta, el PDF se arma con tus registros.</p>}
    </Chapter>
  );
}
