'use client';
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { MoodFace } from '@/features/cycle/components/logVisuals';
import { Bottle, categoryVars } from '@/features/skincare/ui';
import { Mood } from '@/types';
import type { FeatureId } from './features';
import { DAYS, ENERGY, GLUCOSE, LEVELS, PHASES, PLATES, ROUTINE, SLEEP, SYMPTOMS, TODAY, phaseOf } from './sample';
import s from './landing.module.css';

type DayProps = { day: number; onDay: (day: number) => void };
const num = (n: number) => String(n).replace('.', ',');
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

/** Width of an element, so charts are drawn at their real size and text never scales. */
function useWidth(start: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(start);
  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setWidth(e.contentRect.width || start));
    watch.observe(ref.current!);
    return () => watch.disconnect();
  }, [start]);
  return [ref, width] as const;
}

export type Point = readonly [number, number];
/** A smooth line through every point. */
export const smooth = (p: Point[]) => p.map(([x, y], i) => {
  if (!i) return `M${x} ${y}`;
  const [a, b, c] = [p[i - 2] ?? p[i - 1], p[i - 1], p[i + 1] ?? p[i]];
  return `C${b[0] + (x - a[0]) / 6} ${b[1] + (y - a[1]) / 6} ${x - (c[0] - b[0]) / 6} ${y - (c[1] - b[1]) / 6} ${x} ${y}`;
}).join('');

/** Stops that paint a horizontal stroke with the colour of each phase, blending at the edges. */
export const PhaseStops = () => <>{PHASES.flatMap((p) => [Math.max(0, p.from - 0.4), Math.min(DAYS, p.to - 0.6)].map((d) => <stop key={`${p.name}${d}`} offset={(d - 1) / (DAYS - 1)} style={{ stopColor: p.color }} />))}</>;

export function Tile({ id, tone, title, body, href, className = '', children }: { id: FeatureId; tone: string; title: string; body: string; href: string; className?: string; children: ReactNode }) {
  return (
    <article id={id} data-tone={tone} className={`${s.tile} ${className}`} aria-labelledby={`${id}-title`}>
      <header>
        <h3 id={`${id}-title`}>{title}</h3>
        <Link href={href} aria-label={`Abrir ${title}`}><Icon name="arrow_forward" size={18} /></Link>
        <p>{body}</p>
      </header>
      {children}
    </article>
  );
}

/* --------------------------------------------- Energy through the cycle */

const moodOf = (e: number) => (e < 3.5 ? Mood.DOWN : e < 5.5 ? Mood.OKAY : e < 7.5 ? Mood.GOOD : Mood.GREAT);

export function EnergyLine({ day, onDay }: DayProps) {
  const [ref, w] = useWidth(640);
  const id = useId();
  const h = 176, left = 48, right = 10, top = 46, base = 146;
  const x = (d: number) => left + ((d - 1) / (DAYS - 1)) * (w - left - right);
  const y = (e: number) => base - ((e - 2) / 7) * (base - top);
  const line = smooth(ENERGY.map((e, i) => [x(i + 1), y(e)] as const));
  const pick = (e: React.PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    onDay(clamp(Math.round(((e.clientX - box.left - left) / (box.width - left - right)) * (DAYS - 1)) + 1, 1, DAYS));
  };
  const key = (e: React.KeyboardEvent) => {
    const to = { ArrowRight: day + 1, ArrowUp: day + 1, ArrowLeft: day - 1, ArrowDown: day - 1, Home: 1, End: DAYS }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    onDay(clamp(to, 1, DAYS));
  };
  const value = ENERGY[day - 1];
  const tipX = clamp(x(day), 92, w - 92);
  return (
    <div ref={ref} className={s.energy} role="slider" tabIndex={0} aria-label="Día del ciclo" aria-valuemin={1} aria-valuemax={DAYS} aria-valuenow={day}
      aria-valuetext={`Día ${day}, ${phaseOf(day).name}. Energía ${num(value)} de 10, sueño ${num(SLEEP[day - 1])} horas.`}
      onPointerMove={pick} onPointerDown={pick} onKeyDown={key}>
      <svg width={w} height={h} aria-hidden="true">
        <defs>
          <linearGradient id={`${id}l`} gradientUnits="userSpaceOnUse" x1={x(1)} x2={x(DAYS)} y1="0" y2="0"><PhaseStops /></linearGradient>
          <linearGradient id={`${id}f`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".2" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
          <mask id={`${id}m`}><rect width={w} height={h} fill={`url(#${id}f)`} /></mask>
        </defs>
        {[[8.5, 'Alta'], [5.5, 'Media'], [2.5, 'Baja']].map(([v, label]) => (
          <g key={label}><line x1={left} x2={w - right} y1={y(+v)} y2={y(+v)} className={s.grid} /><text x="0" y={y(+v) + 4}>{label}</text></g>
        ))}
        <path d={`${line}L${x(DAYS)} ${base + 6}L${x(1)} ${base + 6}Z`} fill={`url(#${id}l)`} mask={`url(#${id}m)`} />
        <path d={line} fill="none" stroke={`url(#${id}l)`} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <line x1={x(day)} x2={x(day)} y1={top - 6} y2={base + 6} className={s.cross} />
        <circle cx={x(day)} cy={y(value)} r="6.5" style={{ fill: phaseOf(day).color, stroke: 'var(--stage)', strokeWidth: 3 }} />
        {PHASES.map((p) => <text key={p.name} x={x((p.from + p.to) / 2)} y={h - 6} textAnchor="middle" data-on={phaseOf(day) === p}>{w < 460 && p.name.length > 5 ? `${p.name.slice(0, p.name === 'Menstrual' ? 5 : 4)}.` : p.name}</text>)}
      </svg>
      <div className={s.tip} style={{ left: tipX }}>
        <MoodFace mood={moodOf(value)} filled className="size-6" /><b>{num(value)}</b><span>Día {day}, {num(SLEEP[day - 1])} h de sueño</span>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------- Cycle ring */

export function CycleBeads({ day, onDay }: DayProps) {
  const at = (d: number, r: number) => { const a = ((d - 1) / DAYS) * 2 * Math.PI - Math.PI / 2; return [100 + r * Math.cos(a), 100 + r * Math.sin(a)] as const; };
  const now = phaseOf(day);
  return (
    <div className={s.cycle}>
      <svg viewBox="0 0 200 200" role="img" aria-label={`Ciclo de ejemplo de ${DAYS} días. Día ${day}, ${now.name}.`}>
        {Array.from({ length: DAYS }, (_, i) => {
          const d = i + 1, on = d === day, [cx, cy] = at(d, 84);
          return (
            <g key={d} onPointerEnter={() => onDay(d)} onClick={() => onDay(d)}>
              <circle cx={cx} cy={cy} r="10" fill="transparent" />
              <circle cx={cx} cy={cy} r={on ? 9 : 5.4} style={{ fill: d > TODAY && !on ? `color-mix(in srgb, ${phaseOf(d).color} 34%, var(--stage))` : phaseOf(d).color, transition: 'r .2s' }} />
            </g>
          );
        })}
        <text x="100" y="82" textAnchor="middle" fontSize="13">Día</text>
        <text x="100" y="118" textAnchor="middle" fontSize="40" className={s.big}>{day}</text>
        <text x="100" y="138" textAnchor="middle" fontSize="13">de {DAYS}</text>
      </svg>
      <ul>
        {PHASES.map((p) => (
          <li key={p.name}><button type="button" aria-pressed={p === now} onClick={() => onDay(Math.round((p.from + p.to) / 2))}><i style={{ background: p.color }} /><b>{p.name}</b><span>{p.from} a {p.to}</span></button></li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------- Symptom matrix */

export function SymptomDots({ day, onDay }: DayProps) {
  const [ref, w] = useWidth(420);
  const left = 78, row = 27, h = SYMPTOMS.length * row + 4;
  const step = (w - left) / DAYS;
  const x = (d: number) => left + (d - 0.5) * step;
  const felt = SYMPTOMS.filter((v) => v.days[day - 1]).map((v) => `${v.name.toLowerCase()} (${LEVELS[v.days[day - 1]]})`);
  return (
    <div>
      <div ref={ref} className={s.symptoms} onPointerMove={(e) => { const box = e.currentTarget.getBoundingClientRect(); if (e.clientX > box.left + left) onDay(clamp(Math.ceil((e.clientX - box.left - left) / step), 1, DAYS)); }}>
        <svg width={w} height={h} role="img" aria-label="Síntomas por día del ciclo. Antojos, cansancio y acné aumentan en la fase lútea; los cólicos se concentran en la regla.">
          <rect x={x(day) - step / 2 - 1} y="0" width={step + 2} height={h} rx={step / 2 + 1} className={s.column} />
          {SYMPTOMS.map((v, r) => (
            <g key={v.name}>
              <text x="0" y={r * row + 20}>{v.name}</text>
              {v.days.map((n, i) => <circle key={i} cx={x(i + 1)} cy={r * row + 15.5} r={n ? Math.min(step / 2 - 0.4, 2 + n * 1.45) : 1.1} style={{ fill: n ? `color-mix(in srgb, var(--lila) ${[0, 48, 74, 100][n]}%, var(--stage))` : 'color-mix(in srgb, var(--lila) 45%, var(--stage))' }} />)}
            </g>
          ))}
        </svg>
      </div>
      <p className={s.note}><b>Día {day}:</b> {felt.length ? felt.join(', ') : 'sin síntomas'}.</p>
    </div>
  );
}

/* --------------------------------------------------------------- Meals */

export function Plates() {
  const [on, setOn] = useState(0);
  return (
    <div className={s.plates}>
      <img src={PLATES[on].img} alt="" />
      <div>
        <p aria-live="polite"><span>{PLATES[on].day}</span><b>{PLATES[on].name}</b></p>
        <div role="group" aria-label="Tu semana">
          {PLATES.map((p, i) => <button key={p.day} type="button" aria-pressed={i === on} aria-label={`${p.day}: ${p.name}`} onClick={() => setOn(i)} onPointerEnter={(e) => e.pointerType === 'mouse' && setOn(i)}><img src={p.img} alt="" /></button>)}
        </div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------- Intensity */

const EFFORT = [
  { name: 'Suave', upTo: 4.5, detail: '15 min de movilidad', color: 'var(--verde)' },
  { name: 'Moderada', upTo: 7, detail: '30 min de fuerza', color: 'var(--agua)' },
  { name: 'Intensa', upTo: 10, detail: '40 min de circuito', color: 'var(--lila)' },
];

export function EffortDial({ day }: { day: number }) {
  const energy = ENERGY[day - 1];
  const now = EFFORT.find((e) => energy <= e.upTo)!;
  const at = (v: number, r = 80) => { const a = Math.PI * (1 - (v - 1) / 9); return [100 + r * Math.cos(a), 94 - r * Math.sin(a)]; };
  return (
    <div className={s.effort}>
      <svg viewBox="0 0 200 112" role="img" aria-label={`Con energía ${num(energy)}, sesión ${now.name.toLowerCase()}: ${now.detail}.`}>
        {EFFORT.map((e, i) => {
          const a = at((EFFORT[i - 1]?.upTo ?? 1) + (i ? 0.32 : 0)), b = at(e.upTo - (i < 2 ? 0.32 : 0));
          return <path key={e.name} d={`M${a.join(' ')}A80 80 0 0 1 ${b.join(' ')}`} fill="none" strokeWidth="12" strokeLinecap="round" style={{ stroke: e === now ? e.color : `color-mix(in srgb, ${e.color} 32%, var(--stage))`, transition: 'stroke .25s' }} />;
        })}
        <circle cx={at(energy)[0]} cy={at(energy)[1]} r="9" style={{ fill: 'var(--foreground)', stroke: 'var(--stage)', strokeWidth: 3 }} />
        <text x="100" y="82" textAnchor="middle" fontSize="23" className={s.big}>{now.name}</text>
        <text x="100" y="101" textAnchor="middle" fontSize="12.5">{now.detail}</text>
      </svg>
      <img src="/landing/model-stretch.webp" alt="" />
    </div>
  );
}

/* ---------------------------------------------------------------- Skin */

export function Shelf() {
  const [time, setTime] = useState<keyof typeof ROUTINE>('Mañana');
  const [done, setDone] = useState<string[]>(['Mañana0']);
  return (
    <div className={s.skin}>
      <ul>
        {ROUTINE[time].map((p, i) => {
          const key = time + i, on = done.includes(key);
          return (
            <li key={key}>
              <button type="button" aria-pressed={on} onClick={() => setDone((v) => (on ? v.filter((x) => x !== key) : [...v, key]))} style={categoryVars(p.category)}>
                <Bottle product={{ category: p.category, remaining_amount: p.remaining_amount, custom_icon: null } as never} className={s.bottle} />
                {on && <i aria-hidden="true"><Icon name="check" size={11} weight="bold" /></i>}
                <span>{p.name}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div role="group" aria-label="Momento del día">
        {(['Mañana', 'Noche'] as const).map((t) => <button key={t} type="button" aria-pressed={t === time} onClick={() => setTime(t)}><Icon name={t === 'Mañana' ? 'light_mode' : 'dark_mode'} size={15} />{t}</button>)}
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- Visit */

export function VisitGraph() {
  const [ref, w] = useWidth(380);
  const [on, setOn] = useState(GLUCOSE.length - 1);
  const h = 122;
  const x = (i: number) => 26 + (i / (GLUCOSE.length - 1)) * (w - 52);
  const y = (v: number) => 24 + ((108 - v) / 20) * 72;
  return (
    <div className={s.visit}>
      <div ref={ref}>
        <p>Glucosa en ayunas, mg/dL</p>
        <svg width={w} height={h} role="img" aria-label={`Glucosa en ayunas, en miligramos por decilitro: ${GLUCOSE.map((g) => `${g.when} ${g.value}`).join(', ')}. Referencia: hasta 99.`}>
          <rect x="0" y={y(99)} width={w} height={96 - y(99)} rx="10" className={s.band} />
          <text x={w - 10} y="91" textAnchor="end" fontSize="12">Rango de referencia</text>
          <path d={smooth(GLUCOSE.map((g, i) => [x(i), y(g.value)] as const))} fill="none" strokeWidth="2.5" strokeLinecap="round" style={{ stroke: 'var(--vino)' }} />
          {GLUCOSE.map((g, i) => (
            <g key={g.when} onPointerEnter={() => setOn(i)} onClick={() => setOn(i)}>
              <rect x={x(i) - 26} y="0" width="52" height={h} fill="transparent" />
              <circle cx={x(i)} cy={y(g.value)} r={i === on ? 7 : 4.5} style={{ fill: 'var(--vino)', stroke: 'var(--stage)', strokeWidth: 2.5 }} />
              {i === on && <text x={x(i)} y={y(g.value) - 14} textAnchor="middle" fontSize="16" className={s.big}>{g.value}</text>}
              <text x={x(i)} y={h - 6} textAnchor="middle" fontSize="13">{g.when}</text>
            </g>
          ))}
        </svg>
      </div>
      <ul>
        <li><Icon name="sync" size={17} />Ciclos y fechas</li>
        <li><Icon name="mood" size={17} />Síntomas del periodo</li>
        <li><Icon name="medication" size={17} />Medicación</li>
        <li><Icon name="chat" size={17} />2 preguntas guardadas</li>
      </ul>
    </div>
  );
}

/* ----------------------------------------------- One graph that fills up */

/** The same energy line with 1 day, 7 days and a whole cycle, and then on paper. */
export function Growing({ days, paper = false }: { days: number; paper?: boolean }) {
  const id = useId();
  const pts = ENERGY.map((e, i) => [16 + (i / (DAYS - 1)) * 208, 104 - ((e - 1) / 9) * 84] as const);
  const shown = pts.slice(0, days);
  const last = shown[shown.length - 1];
  return (
    <svg viewBox="0 0 240 120" aria-hidden="true" style={{ '--stage': paper ? '#fff' : 'transparent' } as CSSProperties}>
      <defs><linearGradient id={id} gradientUnits="userSpaceOnUse" x1="16" x2="224" y1="0" y2="0"><PhaseStops /></linearGradient></defs>
      {pts.map(([x], i) => i >= days && <circle key={i} cx={x} cy="104" r="1.3" className={s.empty} />)}
      {days > 1 && <path d={smooth(shown)} fill="none" stroke={`url(#${id})`} strokeWidth="3" strokeLinecap="round" />}
      {days <= 7 && shown.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={days === 1 ? 8 : 4} style={{ fill: phaseOf(i + 1).color }} />)}
      {days === DAYS && !paper && <circle cx={last[0]} cy={last[1]} r="6" style={{ fill: 'var(--durazno)' }} />}
    </svg>
  );
}
