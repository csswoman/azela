'use client';

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { PRODUCT_CATEGORIES, SKIN_ZONES, type ProductCategory, type SkinProduct, type SkinZone } from '@/lib/skincare/skincare';
import { BOTTLE_LEVEL } from '@/lib/skincare/changes';

export type Lang = 'es' | 'en';

export const card = 'rounded-card bg-card p-5 sm:p-6 min-w-0';
export const title = 'text-xl font-semibold tracking-tight text-foreground';
export const primaryBtn = 'cta-bloom inline-flex items-center justify-center gap-2 min-h-11 px-5 rounded-full text-sm font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-default';
export const softBtn = 'inline-flex items-center justify-center gap-2 min-h-11 px-5 rounded-full bg-secondary text-foreground text-sm font-semibold whitespace-nowrap hover:bg-segmented transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-default';
export const roundBtn = 'size-11 shrink-0 rounded-full grid place-items-center bg-card text-foreground hover:bg-segmented transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-default';
export const field = 'block min-h-12 w-full min-w-0 rounded-2xl border border-transparent bg-secondary px-3.5 py-2.5 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50';
/** Choice chip: pink when chosen. */
export const chip = (on: boolean) => `inline-flex items-center gap-1.5 min-h-11 px-3.5 rounded-full text-sm transition-colors cursor-pointer ${on ? 'bg-rosa-soft text-vino font-semibold ring-[1.5px] ring-inset ring-rosa' : 'bg-secondary text-foreground font-medium hover:bg-segmented'}`;
/** Filter chip: dark when chosen. */
export const filterChip = (on: boolean) => `shrink-0 inline-flex items-center min-h-11 px-4 rounded-full text-sm font-medium transition-colors cursor-pointer ${on ? 'bg-foreground text-background' : 'bg-secondary text-foreground hover:bg-segmented'}`;
export const dashed = 'border-2 border-dashed border-muted-foreground/40 text-muted-foreground hover:text-foreground hover:border-muted-foreground transition-colors cursor-pointer';
export const tag = 'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap';

/* ------------------------------------------------------------------ Tones */

export type Tone = 'agua' | 'rosa' | 'durazno' | 'lila' | 'verde';
/** Sets `--c` (solid), `--c1` (soft) and `--ct` (text) for the element and its children. */
export const toneVars = (tone: Tone) => ({
  '--c': `var(--${tone})`,
  '--c1': `var(--${tone}-soft)`,
  '--ct': tone === 'rosa' ? 'var(--vino)' : `var(--${tone}-ink)`,
}) as React.CSSProperties;
export const softTone = 'bg-[var(--c1)]';

export const CATEGORY_TONE: Record<ProductCategory, Tone> = {
  cleanser: 'agua', treatment: 'verde', exfoliant: 'rosa', hydration: 'rosa', sunscreen: 'durazno', night: 'lila', other: 'lila',
};
export const categoryVars = (c: ProductCategory) => toneVars(CATEGORY_TONE[c]);

/* ------------------------------------------------------------------ Dates */

export const shortDate = (iso: string, lang: Lang) => {
  const thisYear = iso.slice(0, 4) === String(new Date().getFullYear());
  return new Date(`${iso}T12:00:00`)
    .toLocaleDateString(lang === 'es' ? 'es-ES' : 'en-US', { day: 'numeric', month: 'short', ...(thisYear ? {} : { year: 'numeric' }) })
    .replace('.', '');
};

/* ---------------------------------------------------------------- Bottles */

type Shape = { body: string; top: number; label: number; cap: React.ReactNode };
const ink = 'var(--muted-foreground)';
/** The shape says the type of product; the liquid says how much is left. 70 × 110 box. */
const SHAPES: Record<ProductCategory, Shape> = {
  cleanser: {
    body: 'M9 36a12 12 0 0 1 12-12h28a12 12 0 0 1 12 12v62a11 11 0 0 1-11 11H20A11 11 0 0 1 9 98z', top: 24, label: 50,
    cap: <><path d="M38 5H20a4 4 0 0 0-4 4v5h12v-2h10z" fill={ink} /><rect x="30" y="8" width="10" height="17" rx="2" fill={ink} /></>,
  },
  hydration: {
    body: 'M5 66h60v31a12 12 0 0 1-12 12H17A12 12 0 0 1 5 97z', top: 66, label: 74,
    cap: <rect x="2" y="46" width="66" height="20" rx="7" fill={ink} />,
  },
  sunscreen: {
    body: 'M8 11h54l-7 82H15z', top: 11, label: 36,
    cap: <><rect x="6" y="5" width="58" height="10" rx="4" fill="var(--c)" /><rect x="17" y="91" width="36" height="18" rx="5" fill={ink} /></>,
  },
  night: {
    body: 'M12 52a14 14 0 0 1 14-14h18a14 14 0 0 1 14 14v47a10 10 0 0 1-10 10H22a10 10 0 0 1-10-10z', top: 38, label: 60,
    cap: <><rect x="26" y="7" width="18" height="18" rx="5" fill={ink} /><rect x="22" y="23" width="26" height="15" rx="4" fill={ink} /></>,
  },
  treatment: {
    body: 'M15 58a11 11 0 0 1 11-11h18a11 11 0 0 1 11 11v41a10 10 0 0 1-10 10H25a10 10 0 0 1-10-10z', top: 47, label: 64,
    cap: <><path d="M28 10a7 7 0 0 1 14 0v18H28z" fill="var(--rosa)" /><rect x="24" y="26" width="22" height="21" rx="4" fill={ink} /></>,
  },
  exfoliant: {
    body: 'M17 38l8-9h20l8 9v61a10 10 0 0 1-10 10H27a10 10 0 0 1-10-10z', top: 29, label: 56,
    cap: <rect x="24" y="6" width="22" height="22" rx="4" fill={ink} />,
  },
  other: {
    body: 'M10 40a9 9 0 0 1 9-9h32a9 9 0 0 1 9 9v60a9 9 0 0 1-9 9H19a9 9 0 0 1-9-9z', top: 31, label: 56,
    cap: <rect x="14" y="15" width="42" height="16" rx="5" fill={ink} />,
  },
};

type BottleProduct = Pick<SkinProduct, 'category' | 'custom_icon' | 'remaining_amount'>;

export function Bottle({ product, className = '' }: { product: BottleProduct; className?: string }) {
  const clip = `b${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const { body, top, label, cap } = SHAPES[product.category];
  const level = 109 - (109 - top) * BOTTLE_LEVEL[product.remaining_amount ?? ''];
  const jar = product.category === 'hydration';
  return (
    <svg viewBox="0 0 70 110" aria-hidden="true" className={`block w-auto ${className}`} style={categoryVars(product.category)}>
      <clipPath id={clip}><path d={body} /></clipPath>
      {cap}
      <path d={body} fill="color-mix(in srgb, var(--c) 32%, var(--card))" />
      <rect clipPath={`url(#${clip})`} x="0" y={level} width="70" height="110" fill="var(--c)" className="transition-[y] duration-500 motion-reduce:transition-none" />
      <rect x="22" y={label} width="26" height={jar ? 24 : 28} rx="7" fill="var(--card)" />
      <Icon name={product.custom_icon || PRODUCT_CATEGORIES[product.category].icon} size={18} x={26} y={label + (jar ? 3 : 5)} weight="bold" color="var(--c)" />
    </svg>
  );
}

/* --------------------------------------------------------------- Body map */

const ZONE_SHAPES: { zone: SkinZone; shape: React.ReactNode }[] = [
  { zone: 'scalp', shape: <><path d="M54 60C48 20 68 10 84 10S120 20 114 60C116 70 116 78 110 82H58C52 78 52 70 54 60Z" /><path d="M206 60C200 20 220 10 236 10S272 20 266 60C268 74 268 84 262 90H210C204 84 204 74 206 60Z" /></> },
  { zone: 'neck', shape: <path d="M73 76H95V98C90 104 78 104 73 98Z" /> },
  { zone: 'face', shape: <path d="M60 50C62 36 74 30 84 30S106 36 108 50C109 72 96 88 84 88S59 72 60 50Z" /> },
  { zone: 'chest', shape: <path d="M54 120C62 112 106 112 114 120C116 140 108 152 98 152C90 152 88 146 84 146S78 152 70 152C60 152 52 140 54 120Z" /> },
  { zone: 'armpits', shape: <><circle className="!fill-transparent" cx="38" cy="142" r="18" /><circle className="!fill-transparent" cx="130" cy="142" r="18" /><ellipse cx="39" cy="140" rx="7" ry="12" transform="rotate(14 39 140)" /><ellipse cx="129" cy="140" rx="7" ry="12" transform="rotate(-14 129 140)" /></> },
  { zone: 'folds', shape: <><circle className="!fill-transparent" cx="60" cy="226" r="18" /><circle className="!fill-transparent" cx="108" cy="226" r="18" /><ellipse cx="62" cy="228" rx="6" ry="16" transform="rotate(-38 62 228)" /><ellipse cx="106" cy="228" rx="6" ry="16" transform="rotate(38 106 228)" /></> },
  { zone: 'back', shape: <path d="M200 122C212 110 260 110 272 122C270 148 258 160 258 184C258 196 262 204 262 212H210C210 204 214 196 214 184C214 160 202 148 200 122Z" /> },
];
const TRACK = 'var(--border-separator)';

/** Front and back figure. A shortcut for pointers: the chips beside it do the same from the keyboard. */
export function BodyMap({ lang, isOn, isMarked = () => false, onPick }: {
  lang: Lang; isOn: (z: SkinZone) => boolean; isMarked?: (z: SkinZone) => boolean; onPick: (z: SkinZone) => void;
}) {
  const es = lang === 'es';
  const figure = (x: number) => (
    <g transform={`translate(${x} 0)`}>
      <path d="M-43 124L-55 178L-59 232M43 124L55 178L59 232" fill="none" stroke={TRACK} strokeWidth="21" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="-12" y="74" width="24" height="32" fill={TRACK} />
      <path d="M0 98C-20 104-46 100-54 118C-50 148-34 158-34 182C-34 206-44 218-45 246H45C44 218 34 206 34 182C34 158 50 148 54 118C46 100 20 104 0 98Z" fill={TRACK} />
    </g>
  );
  return (
    <svg viewBox="4 6 312 264" role="img" className="block w-full max-w-[320px] mx-auto"
      aria-label={es ? 'Zonas del cuerpo, de frente y de espalda. Los botones de zona hacen lo mismo.' : 'Body areas, front and back. The area buttons do the same.'}>
      {figure(84)}{figure(236)}
      {ZONE_SHAPES.map(({ zone, shape }) => (
        <React.Fragment key={zone}>
          <g onClick={() => onPick(zone)} data-zone={zone}
            className="cursor-pointer transition-[fill,opacity] duration-200 hover:opacity-80 motion-reduce:transition-none"
            style={{ fill: isOn(zone) ? 'var(--rosa)' : isMarked(zone) ? `color-mix(in srgb, var(--verde) 60%, ${TRACK})` : `color-mix(in srgb, var(--muted-foreground) 24%, ${TRACK})` }}>
            <title>{SKIN_ZONES[zone][lang]}</title>
            {shape}
          </g>
          {zone === 'face' && <path d="M74 58h.01M94 58h.01M78 71c4 3 8 3 12 0" stroke="var(--card)" strokeWidth="3.5" strokeLinecap="round" fill="none" pointerEvents="none" />}
        </React.Fragment>
      ))}
      <path d="M236 130V200" stroke="var(--card)" strokeWidth="3" strokeLinecap="round" opacity=".6" pointerEvents="none" />
      <text x="84" y="265" textAnchor="middle" fontSize="12.5" fill={ink}>{es ? 'De frente' : 'Front'}</text>
      <text x="236" y="265" textAnchor="middle" fontSize="12.5" fill={ink}>{es ? 'De espalda' : 'Back'}</text>
    </svg>
  );
}

/* --------------------------------------------------------------- Controls */

export function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { id: T; label: string; icon?: string }[]; onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex gap-1 rounded-full bg-segmented p-1 max-sm:w-full">
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}
          className={`max-sm:flex-1 inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-full text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${value === o.id ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'}`}>
          {o.icon && <Icon name={o.icon} size={18} />}{o.label}
        </button>
      ))}
    </div>
  );
}

export function Stars({ lang, value, onChange }: { lang: Lang; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <div role="group" aria-label={lang === 'es' ? 'Valoración' : 'Rating'} className="flex -ml-2.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" aria-pressed={value === n} aria-label={lang === 'es' ? `${n} de 5` : `${n} of 5`} onClick={() => onChange(value === n ? null : n)}
          className={`size-11 grid place-items-center rounded-full cursor-pointer ${(value ?? 0) >= n ? 'text-rosa' : 'text-muted-foreground hover:text-foreground'}`}>
          <Icon name="star" size={26} weight={(value ?? 0) >= n ? 'fill' : 'regular'} />
        </button>
      ))}
    </div>
  );
}

/* ----------------------------------------------------------------- Toasts */

export type Notify = (text: string, undo?: () => unknown) => void;

export function useToast(lang: Lang) {
  const [message, setMessage] = useState<{ text: string; undo?: () => unknown } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const notify = useCallback<Notify>((text, undo) => {
    window.clearTimeout(timer.current);
    setMessage({ text, undo });
    timer.current = window.setTimeout(() => setMessage(null), undo ? 7000 : 4500);
  }, []);
  const toast = (
    <div role="status" className="fixed bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 z-[56] w-max max-w-[calc(100vw-2rem)]">
      {message && (
        <div className="flex items-center gap-3 rounded-3xl bg-foreground text-background pl-5 pr-3 py-1.5 min-h-12 text-sm font-medium">
          <span className="pr-2">{message.text}</span>
          {message.undo && (
            <button type="button" onClick={() => { const undo = message.undo; setMessage(null); void undo?.(); }}
              className="min-h-11 px-3 rounded-full font-semibold underline underline-offset-4 cursor-pointer">
              {lang === 'es' ? 'Deshacer' : 'Undo'}
            </button>
          )}
        </div>
      )}
    </div>
  );
  return { notify, toast };
}
