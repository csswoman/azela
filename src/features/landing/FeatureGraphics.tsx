'use client';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { MoodFace } from '@/features/cycle/components/logVisuals';
import { Bottle, categoryVars } from '@/features/skincare/ui';
import { Mood } from '@/types';
import { landingContent, type LandingFeature } from './landingContent';
import { DAYS, EFFORT, ENERGY, GLUCOSE, PHASES, PLATES, ROUTINE, SLEEP, SYMPTOM_DAYS, TODAY, phaseOf } from './landingSample';
import s from './Sections.module.css';

type Lang = 'es' | 'en';
type LangProps = { language: Lang };
type DayProps = LangProps & { day: number; onDay: (day: number) => void };
const decimal = (n: number, language: Lang) => (language === 'es' ? String(n).replace('.', ',') : String(n));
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

type Point = readonly [number, number];
/** A smooth line through every point. */
const smooth = (p: Point[]) => p.map(([x, y], i) => {
  if (!i) return `M${x} ${y}`;
  const [a, b, c] = [p[i - 2] ?? p[i - 1], p[i - 1], p[i + 1] ?? p[i]];
  return `C${b[0] + (x - a[0]) / 6} ${b[1] + (y - a[1]) / 6} ${x - (c[0] - b[0]) / 6} ${y - (c[1] - b[1]) / 6} ${x} ${y}`;
}).join('');

/** Stops that paint a horizontal stroke with the colour of each phase, blending at the edges. */
const PhaseStops = () => <>{PHASES.flatMap((p) => [Math.max(0, p.from - 0.4), Math.min(DAYS, p.to - 0.6)].map((d) => <stop key={`${p.key}${d}`} offset={(d - 1) / (DAYS - 1)} style={{ stopColor: p.color }} />))}</>;

export const tileId = (feature: LandingFeature) => `feature-${feature}`;

export function Tile({ feature, tone, href, language, children }: LangProps & { feature: LandingFeature; tone: string; href: string; children: ReactNode }) {
  const t = landingContent[language].explorer;
  const { title, body } = t.tiles[feature];
  const id = tileId(feature);
  return (
    <article id={id} data-tone={tone} className={s.tile} aria-labelledby={`${id}-title`}>
      <header>
        <h3 id={`${id}-title`}>{title}</h3>
        <Link href={href} aria-label={`${t.open}: ${title}`}><Icon name="arrow_forward" size={18} /></Link>
        <p>{body}</p>
      </header>
      {children}
    </article>
  );
}

/* --------------------------------------------- Energy through the cycle */

const moodOf = (e: number) => (e < 3.5 ? Mood.DOWN : e < 5.5 ? Mood.OKAY : e < 7.5 ? Mood.GOOD : Mood.GREAT);

export function EnergyLine({ day, onDay, language }: DayProps) {
  const t = landingContent[language].explorer;
  const num = (n: number) => decimal(n, language);
  const [ref, w] = useWidth(640);
  const id = useId();
  const h = 176, left = 56, right = 10, top = 46, base = 146;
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
    <div ref={ref} className={s.energy} role="slider" tabIndex={0} aria-label={t.energy.slider} aria-valuemin={1} aria-valuemax={DAYS} aria-valuenow={day}
      aria-valuetext={`${t.day} ${day}, ${t.phases[phaseOf(day).key]}. ${t.energy.name} ${num(value)} ${t.energy.outOf}, ${num(SLEEP[day - 1])} ${t.energy.sleep}.`}
      onPointerMove={pick} onPointerDown={pick} onKeyDown={key}>
      <svg width={w} height={h} aria-hidden="true">
        <defs>
          <linearGradient id={`${id}l`} gradientUnits="userSpaceOnUse" x1={x(1)} x2={x(DAYS)} y1="0" y2="0"><PhaseStops /></linearGradient>
          <linearGradient id={`${id}f`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".2" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
          <mask id={`${id}m`}><rect width={w} height={h} fill={`url(#${id}f)`} /></mask>
        </defs>
        {[8.5, 5.5, 2.5].map((v, i) => (
          <g key={v}><line x1={left} x2={w - right} y1={y(v)} y2={y(v)} className={s.grid} /><text x="0" y={y(v) + 4}>{t.energy.levels[i]}</text></g>
        ))}
        <path d={`${line}L${x(DAYS)} ${base + 6}L${x(1)} ${base + 6}Z`} fill={`url(#${id}l)`} mask={`url(#${id}m)`} />
        <path d={line} fill="none" stroke={`url(#${id}l)`} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <line x1={x(day)} x2={x(day)} y1={top - 6} y2={base + 6} className={s.cross} />
        <circle cx={x(day)} cy={y(value)} r="6.5" style={{ fill: phaseOf(day).color, stroke: 'var(--stage)', strokeWidth: 3 }} />
        {PHASES.map((p) => <text key={p.key} x={x((p.from + p.to) / 2)} y={h - 6} textAnchor="middle" data-on={phaseOf(day) === p}>{(w < 460 ? t.phasesShort : t.phases)[p.key]}</text>)}
      </svg>
      <div className={s.tip} style={{ left: tipX }}>
        <MoodFace mood={moodOf(value)} filled className="size-6" /><b>{num(value)}</b><span>{t.day} {day}, {num(SLEEP[day - 1])} {t.energy.sleep}</span>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------- Cycle ring */

export function CycleBeads({ day, onDay, language }: DayProps) {
  const t = landingContent[language].explorer;
  const at = (d: number, r: number) => { const a = ((d - 1) / DAYS) * 2 * Math.PI - Math.PI / 2; return [100 + r * Math.cos(a), 100 + r * Math.sin(a)] as const; };
  const now = phaseOf(day);
  return (
    <div className={s.cycle}>
      <svg viewBox="0 0 200 200" role="img" aria-label={`${t.tiles.cycle.title}. ${t.day} ${day} ${t.ofDays} ${DAYS}, ${t.phases[now.key]}.`}>
        {Array.from({ length: DAYS }, (_, i) => {
          const d = i + 1, on = d === day, [cx, cy] = at(d, 84);
          return (
            <g key={d} onPointerEnter={() => onDay(d)} onClick={() => onDay(d)}>
              <circle cx={cx} cy={cy} r="10" fill="transparent" />
              <circle cx={cx} cy={cy} r={on ? 9 : 5.4} style={{ fill: d > TODAY && !on ? `color-mix(in srgb, ${phaseOf(d).color} 34%, var(--stage))` : phaseOf(d).color, transition: 'r .2s' }} />
            </g>
          );
        })}
        <text x="100" y="82" textAnchor="middle">{t.day}</text>
        <text x="100" y="118" textAnchor="middle" className={`${s.big} ${s.day}`}>{day}</text>
        <text x="100" y="138" textAnchor="middle">{t.ofDays} {DAYS}</text>
      </svg>
      <ul>
        {PHASES.map((p) => (
          <li key={p.key}><button type="button" aria-pressed={p === now} onClick={() => onDay(Math.round((p.from + p.to) / 2))}><i style={{ background: p.color }} /><b>{t.phases[p.key]}</b><span>{p.from} {t.range} {p.to}</span></button></li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------- Symptom matrix */

export function SymptomDots({ day, onDay, language }: DayProps) {
  const { symptoms: t, day: dayLabel } = landingContent[language].explorer;
  const [ref, w] = useWidth(420);
  const left = 78, row = 27, h = SYMPTOM_DAYS.length * row + 4;
  const step = (w - left) / DAYS;
  const x = (d: number) => left + (d - 0.5) * step;
  const felt = SYMPTOM_DAYS.flatMap((days, i) => (days[day - 1] ? [`${t.names[i].toLowerCase()} (${t.levels[days[day - 1]]})`] : []));
  return (
    <div>
      <div ref={ref} className={s.symptoms} onPointerMove={(e) => { const box = e.currentTarget.getBoundingClientRect(); if (e.clientX > box.left + left) onDay(clamp(Math.ceil((e.clientX - box.left - left) / step), 1, DAYS)); }}>
        <svg width={w} height={h} role="img" aria-label={t.alt}>
          <rect x={x(day) - step / 2 - 1} y="0" width={step + 2} height={h} rx={step / 2 + 1} className={s.column} />
          {SYMPTOM_DAYS.map((days, r) => (
            <g key={r}>
              <text x="0" y={r * row + 20}>{t.names[r]}</text>
              {days.map((n, i) => <circle key={i} cx={x(i + 1)} cy={r * row + 15.5} r={n ? Math.min(step / 2 - 0.4, 2 + n * 1.45) : 1.1} style={{ fill: n ? `color-mix(in srgb, var(--lila) ${[0, 48, 74, 100][n]}%, var(--stage))` : 'color-mix(in srgb, var(--lila) 45%, var(--stage))' }} />)}
            </g>
          ))}
        </svg>
      </div>
      <p className={s.note}><b>{dayLabel} {day}:</b> {felt.length ? felt.join(', ') : t.none}.</p>
    </div>
  );
}

/* --------------------------------------------------------------- Meals */

export function Plates({ language }: LangProps) {
  const t = landingContent[language].explorer.meals;
  const [on, setOn] = useState(0);
  return (
    <div className={s.plates}>
      <Image src={PLATES[on]} alt="" width={132} height={132} />
      <div>
        <p aria-live="polite"><span>{t.days[on]}</span><b>{t.names[on]}</b></p>
        <div role="group" aria-label={t.week}>
          {PLATES.map((src, i) => (
            <button key={src} type="button" aria-pressed={i === on} aria-label={`${t.days[i]}: ${t.names[i]}`} onClick={() => setOn(i)} onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOn(i); }}>
              <Image src={src} alt="" width={40} height={40} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------- Intensity */

export function EffortDial({ day, language }: LangProps & { day: number }) {
  const t = landingContent[language].explorer;
  const energy = ENERGY[day - 1];
  const picked = EFFORT.findIndex((e) => energy <= e.upTo);
  const now = t.movement.sessions[picked];
  const at = (v: number, r = 80) => { const a = Math.PI * (1 - (v - 1) / 9); return [100 + r * Math.cos(a), 94 - r * Math.sin(a)]; };
  return (
    <div className={s.effort}>
      <svg viewBox="0 0 200 112" role="img" aria-label={`${t.energy.name} ${decimal(energy, language)} ${t.energy.outOf}. ${now.name}: ${now.detail}.`}>
        {EFFORT.map((e, i) => {
          const a = at((EFFORT[i - 1]?.upTo ?? 1) + (i ? 0.32 : 0)), b = at(e.upTo - (i < 2 ? 0.32 : 0));
          return <path key={e.color} d={`M${a.join(' ')}A80 80 0 0 1 ${b.join(' ')}`} fill="none" strokeWidth="12" strokeLinecap="round" style={{ stroke: i === picked ? e.color : `color-mix(in srgb, ${e.color} 32%, var(--stage))`, transition: 'stroke .25s' }} />;
        })}
        <circle cx={at(energy)[0]} cy={at(energy)[1]} r="9" style={{ fill: 'var(--foreground)', stroke: 'var(--stage)', strokeWidth: 3 }} />
        <text x="100" y="82" textAnchor="middle" className={`${s.big} ${s.session}`}>{now.name}</text>
        <text x="100" y="101" textAnchor="middle">{now.detail}</text>
      </svg>
      <Image src="/landing/model-stretch.webp" alt="" width={360} height={360} />
    </div>
  );
}

/* ---------------------------------------------------------------- Skin */

export function Shelf({ language }: LangProps) {
  const t = landingContent[language].explorer.skin;
  const [time, setTime] = useState<keyof typeof ROUTINE>('morning');
  const [done, setDone] = useState<string[]>(['morning0']);
  return (
    <div className={s.skin}>
      <ul>
        {ROUTINE[time].map((p, i) => {
          const key = time + i, on = done.includes(key);
          return (
            <li key={key}>
              <button type="button" aria-pressed={on} onClick={() => setDone((v) => (on ? v.filter((x) => x !== key) : [...v, key]))} style={categoryVars(p.category)}>
                <Bottle product={{ ...p, custom_icon: null }} className={s.bottle} />
                {on && <i aria-hidden="true"><Icon name="check" size={11} weight="bold" /></i>}
                <span>{t[time].steps[i]}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div role="group" aria-label={t.moment}>
        {(['morning', 'evening'] as const).map((m) => <button key={m} type="button" aria-pressed={m === time} onClick={() => setTime(m)}><Icon name={m === 'morning' ? 'light_mode' : 'dark_mode'} size={15} />{t[m].label}</button>)}
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- Visit */

const PART_ICONS = ['sync', 'mood', 'medication', 'chat'];

export function VisitGraph({ language }: LangProps) {
  const t = landingContent[language].explorer.visit;
  const [ref, w] = useWidth(380);
  const [on, setOn] = useState(GLUCOSE.length - 1);
  const h = 122;
  const x = (i: number) => 26 + (i / (GLUCOSE.length - 1)) * (w - 52);
  const y = (v: number) => 24 + ((108 - v) / 20) * 72;
  return (
    <div className={s.visit}>
      <div ref={ref}>
        <p>{t.glucose}</p>
        <svg width={w} height={h} role="img" aria-label={`${t.glucose}: ${GLUCOSE.map((v, i) => `${t.months[i]} ${v}`).join(', ')}. ${t.reference}: 70-99.`}>
          <rect x="0" y={y(99)} width={w} height={96 - y(99)} rx="10" className={s.band} />
          <text x={w - 10} y="91" textAnchor="end">{t.reference}</text>
          <path d={smooth(GLUCOSE.map((v, i) => [x(i), y(v)] as const))} fill="none" strokeWidth="2.5" strokeLinecap="round" style={{ stroke: 'var(--vino)' }} />
          {GLUCOSE.map((v, i) => (
            <g key={t.months[i]} onPointerEnter={() => setOn(i)} onClick={() => setOn(i)}>
              <rect x={x(i) - 26} y="0" width="52" height={h} fill="transparent" />
              <circle cx={x(i)} cy={y(v)} r={i === on ? 7 : 4.5} style={{ fill: 'var(--vino)', stroke: 'var(--stage)', strokeWidth: 2.5 }} />
              {i === on && <text x={x(i)} y={y(v) - 14} textAnchor="middle" className={`${s.big} ${s.value}`}>{v}</text>}
              <text x={x(i)} y={h - 6} textAnchor="middle">{t.months[i]}</text>
            </g>
          ))}
        </svg>
      </div>
      <ul>{t.parts.map((part, i) => <li key={part}><Icon name={PART_ICONS[i]} size={17} />{part}</li>)}</ul>
    </div>
  );
}
