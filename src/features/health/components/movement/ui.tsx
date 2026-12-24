'use client';

import React, { useEffect, useState } from 'react';
import type { Exercise } from '@/types/exercises';
import type { HistoryItem } from '@/lib/exercise/trainingStats';
import { activityCategory } from '@/lib/exercise/activityCategory';
import { BODY_ZONES, stillOf, zoneImage, type BodyZone } from '@/lib/exercise/bodyParts';

export const card = 'bg-card rounded-card p-5 sm:p-6';
export const primaryBtn = 'inline-flex items-center justify-center gap-2 min-h-11 px-5 rounded-full bg-primary text-primary-foreground text-sm font-semibold whitespace-nowrap hover:bg-primary-hover transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-default';
export const softBtn = 'inline-flex items-center justify-center gap-2 min-h-11 px-5 rounded-full bg-secondary text-foreground text-sm font-semibold whitespace-nowrap hover:bg-segmented transition-colors cursor-pointer disabled:opacity-50';
export const roundBtn = 'size-11 shrink-0 rounded-full grid place-items-center bg-secondary text-foreground hover:bg-segmented transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-default';
export const linkBtn = 'inline-flex items-center gap-1 min-h-11 text-sm font-semibold text-vino hover:underline underline-offset-4 cursor-pointer';
export const pill = (on: boolean) => `inline-flex items-center gap-1.5 min-h-11 px-4 rounded-full text-sm font-semibold transition-colors cursor-pointer ${on ? 'bg-foreground text-background' : 'bg-card text-foreground hover:bg-segmented'}`;
export const softPill = (on: boolean) => `inline-flex items-center gap-1.5 min-h-11 px-4 rounded-full text-sm font-semibold transition-colors cursor-pointer ${on ? 'bg-foreground text-background' : 'bg-secondary text-foreground hover:bg-segmented'}`;
export const selectCls = 'min-h-11 rounded-full bg-card pl-4 pr-3 text-sm font-semibold text-foreground cursor-pointer focus-visible:outline-2 focus-visible:outline-primary';
/** Exercise pictures have a white background; on this pink, in both themes, they blend in. */
export const stage = 'bg-[#F8DCE5] dark:bg-[#E9CBD6]';
/** On phones, a row of cards that slides sideways instead of a long column. */
export const slideRow = 'max-sm:flex max-sm:gap-3 max-sm:overflow-x-auto max-sm:snap-x max-sm:snap-mandatory max-sm:-mx-4 max-sm:px-4 max-sm:scroll-px-4 max-sm:pb-1 scrollbar-hide max-sm:[&>*]:shrink-0 max-sm:[&>*]:w-[84%] max-sm:[&>*]:snap-start';

export type Tint = 'rosa' | 'verde' | 'durazno' | 'lila' | 'agua' | 'plain';
export const TINT: Record<Tint, { soft: string; ink: string; solid: string; stroke: string; ring: string }> = {
  rosa: { soft: 'bg-rosa-soft', ink: 'text-vino', solid: 'bg-rosa', stroke: 'stroke-rosa', ring: 'ring-rosa' },
  verde: { soft: 'bg-verde-soft-alt', ink: 'text-verde-ink', solid: 'bg-verde', stroke: 'stroke-verde', ring: 'ring-verde' },
  durazno: { soft: 'bg-durazno-soft', ink: 'text-durazno-ink', solid: 'bg-durazno', stroke: 'stroke-durazno', ring: 'ring-durazno' },
  lila: { soft: 'bg-lila-soft', ink: 'text-lila-ink', solid: 'bg-lila', stroke: 'stroke-lila', ring: 'ring-lila' },
  agua: { soft: 'bg-agua-soft', ink: 'text-agua-ink', solid: 'bg-agua', stroke: 'stroke-agua', ring: 'ring-agua' },
  plain: { soft: 'bg-secondary', ink: 'text-muted-foreground', solid: 'bg-foreground', stroke: 'stroke-foreground', ring: 'ring-foreground' },
};
/** Text that stays readable on the solid tints: dark on light pastel fills. */
export const onSolid = 'text-white dark:text-[#2A1A22]';

export const Glyph: React.FC<{ name: string; className?: string }> = ({ name, className = '!text-xl' }) => (
  <span aria-hidden className={`material-symbols-outlined ${className}`}>{name}</span>
);

export const TintIcon: React.FC<{ icon: string; tint: Tint; className?: string }> = ({ icon, tint, className = 'size-12' }) => (
  <span aria-hidden className={`shrink-0 rounded-full grid place-items-center ${TINT[tint].soft} ${TINT[tint].ink} ${className}`}><Glyph name={icon} className="!text-2xl" /></span>
);

/** Progress ring with content in the middle. `extra` previews what would be added. */
export const ProgressRing: React.FC<{ value: number; goal: number; extra?: number; stroke?: string; width?: number; className?: string; children?: React.ReactNode }> = ({ value, goal, extra = 0, stroke = 'stroke-rosa', width = 9, className = 'size-28', children }) => {
  const r = 50 - width / 2;
  const pct = (n: number) => Math.min(100, Math.max(0, (n / goal) * 100));
  const arc = (n: number, cls: string) => (n > 0 ? <circle cx="50" cy="50" r={r} fill="none" strokeWidth={width} strokeLinecap="round" pathLength={100} strokeDasharray={`${n} 100`} className={cls} /> : null);
  return (
    <span className={`relative grid place-items-center shrink-0 ${className}`}>
      <svg aria-hidden viewBox="0 0 100 100" className="absolute inset-0 size-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth={width} className="stroke-border-separator" />
        {extra > 0 && arc(pct(value + extra), `${stroke} opacity-40`)}
        {arc(pct(value), stroke)}
      </svg>
      <span className="relative flex flex-col items-center text-center leading-none">{children}</span>
    </span>
  );
};

/** True while the person asked their device for less motion. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const q = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(q.matches);
    update();
    q.addEventListener('change', update);
    return () => q.removeEventListener('change', update);
  }, []);
  return reduced;
}

type Media = Pick<Exercise, 'gifUrl' | 'videoUrl'>;

/** Picture of an exercise: still by default, moving when `animated`. Fills its parent. */
export const ExercisePicture: React.FC<{ exercise: Media; alt?: string; animated?: boolean; contain?: boolean }> = ({ exercise, alt = '', animated, contain }) => {
  const gif = exercise.gifUrl || null;
  const wanted = (animated ? gif : stillOf(gif) ?? gif);
  const [failed, setFailed] = useState<string[]>([]);
  const [loaded, setLoaded] = useState<string | null>(null);
  const src = wanted && !failed.includes(wanted) ? wanted : gif && !failed.includes(gif) ? gif : null;
  const fit = contain ? 'object-contain' : 'object-cover';
  if (src) {
    return (
      <span className={`relative block size-full overflow-hidden rounded-[inherit] ${stage} ${loaded ? '' : 'animate-pulse'}`}>
        <img
          key={src}
          src={src}
          alt={alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(src)}
          onError={() => setFailed((f) => [...f, src])}
          className={`block size-full mix-blend-multiply transition-opacity duration-200 ${fit} ${loaded ? 'opacity-100' : 'opacity-0'}`}
        />
      </span>
    );
  }
  if (exercise.videoUrl) return <ProgramStill src={exercise.videoUrl} alt={alt} animated={animated} />;
  return <span className={`grid place-items-center size-full rounded-[inherit] text-[#4A1B30] ${stage}`}><Glyph name="fitness_center" className="!text-2xl" /></span>;
};

/** First frame of a program video, for exercises that have no picture. */
const ProgramStill: React.FC<{ src: string; alt: string; animated?: boolean }> = ({ src, alt, animated }) => (
  <span className={`relative grid place-items-center size-full overflow-hidden rounded-[inherit] text-[#4A1B30] ${stage}`}>
    <Glyph name="fitness_center" className="!text-2xl" />
    <video src={animated ? src : `${src}#t=0.1`} autoPlay={animated} loop={animated} muted playsInline preload="metadata" aria-label={alt || undefined} aria-hidden={alt ? undefined : true} className="absolute inset-0 size-full object-cover" />
  </span>
);

/** Body parts as pictures. With `counts`, shows how many exercises the routine has for each. */
export const BodyZonePicker: React.FC<{
  value: BodyZone | null;
  onChange: (zone: BodyZone | null) => void;
  isEs: boolean;
  counts?: Partial<Record<BodyZone, number>>;
  className?: string;
}> = ({ value, onChange, isEs, counts = {}, className = 'grid-cols-3 sm:grid-cols-5 lg:grid-cols-3' }) => (
  <div role="group" aria-label={isEs ? 'Parte del cuerpo' : 'Body part'} className={`grid gap-x-2.5 gap-y-3 ${className}`}>
    {BODY_ZONES.map((z) => {
      const on = value === z.id;
      const n = counts[z.id] ?? 0;
      const name = isEs ? z.es : z.en;
      return (
        <button
          key={z.id}
          type="button"
          aria-pressed={on}
          aria-label={n ? `${name}, ${n} ${isEs ? 'en tu rutina' : 'in your routine'}` : undefined}
          onClick={() => onChange(on ? null : z.id)}
          className={`group flex flex-col items-center gap-1.5 rounded-3xl text-sm font-semibold cursor-pointer ${on ? 'text-vino' : 'text-foreground'}`}
        >
          <span className={`relative block w-full aspect-square rounded-3xl transition-shadow ${on ? 'ring-[3px] ring-rosa ring-offset-[3px] ring-offset-card' : ''}`}>
            <ZonePicture zone={z.id} />
            {n > 0 && <span className={`absolute top-1.5 right-1.5 min-w-6 h-6 px-1.5 rounded-full grid place-items-center bg-verde text-xs tabular-nums ${onSolid}`}>{n}</span>}
          </span>
          {name}
        </button>
      );
    })}
  </div>
);

export const ZonePicture: React.FC<{ zone: BodyZone }> = ({ zone }) => {
  const z = BODY_ZONES.find((b) => b.id === zone)!;
  return (
    <span className={`block size-full overflow-hidden rounded-[inherit] ${stage}`}>
      <img src={zoneImage(z.media)} alt="" loading="lazy" referrerPolicy="no-referrer" className={`block size-full object-cover mix-blend-multiply ${z.zoom ?? ''}`} />
    </span>
  );
};

/** Icon and color of a logged workout. */
export function historyStyle(item: HistoryItem): { icon: string; tint: Tint } {
  const t = item.title;
  if (/camin|walk/i.test(t)) return { icon: 'directions_walk', tint: 'verde' };
  if (/bici|bike|cicl/i.test(t)) return { icon: 'directions_bike', tint: 'agua' };
  if (/nata|swim/i.test(t)) return { icon: 'pool', tint: 'agua' };
  if (/bail|danza|dance/i.test(t)) return { icon: 'music_note', tint: 'rosa' };
  const cat = activityCategory([...(item.session ? [item.session] : []), ...item.exercises], t);
  if (cat === 'strength') return { icon: 'fitness_center', tint: 'lila' };
  if (cat === 'yoga') return { icon: 'self_improvement', tint: 'rosa' };
  return { icon: 'directions_run', tint: 'durazno' };
}
