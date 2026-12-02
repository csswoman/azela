'use client';

import React from 'react';
import type { RecipeMatch } from '@/lib/cycle/phaseSuggestions';
import { recipeTitle } from '@/lib/recipes/normalize';
import { useLanguage } from '@/i18n/LanguageContext';

interface PickRecipe {
  id: string;
  title: string;
  titleEn?: string;
  imageUrl: string | null;
  readyInMinutes?: number | null;
  nutrition?: { protein?: number };
}

interface Props<R extends PickRecipe> {
  matches: RecipeMatch<R>[];
  onOpen: (recipe: R) => void;
  /** Photo-on-top tiles for the dashboard; on sm+ the list grows to fill its card and the photos take the extra height. */
  compact?: boolean;
  /** Two columns at most, so a short list spans the full width. */
  twoCols?: boolean;
  /** Photo-on-top cards in a horizontal snap carousel with arrows. */
  carousel?: boolean;
  /** Carousel scroll position, 0 to 1, so a sibling row can scroll along with it. */
  onScrollProgress?: (progress: number) => void;
}

/** Recipes ranked for the current phase, each with the reasons it fits (nutrients/foods). */
export function PhaseRecipePicks<R extends PickRecipe>({ matches, onOpen, compact = false, carousel = false, twoCols = false, onScrollProgress }: Props<R>) {
  const { language } = useLanguage();
  const isEs = language === 'es';
  const listRef = React.useRef<HTMLUListElement>(null);
  const scrollBy = (dir: 1 | -1) => listRef.current?.scrollBy({ left: dir * listRef.current.clientWidth * 0.8, behavior: 'smooth' });
  const tall = compact;
  /** Short lists show one specific reason; "antiinflamatorio" fits almost every recipe, so it only appears when nothing else does. */
  const shown = (reasons: string[]) => {
    if (!(tall || twoCols)) return carousel ? reasons.slice(0, 2) : reasons;
    const specific = reasons.filter((r) => !/anti-?inflam/i.test(r));
    return (specific.length ? specific : reasons).slice(0, 1);
  };
  /** "15 min · 22 g proteína" when the recipe has the data. */
  const meta = (r: PickRecipe) => [r.readyInMinutes ? `${r.readyInMinutes} min` : '', r.nutrition?.protein ? `${Math.round(r.nutrition.protein)} g ${isEs ? 'proteína' : 'protein'}` : ''].filter(Boolean).join(' · ');
  const list = (
    <ul ref={listRef} onScroll={onScrollProgress && ((e) => { const el = e.currentTarget; const max = el.scrollWidth - el.clientWidth; onScrollProgress(max > 0 ? el.scrollLeft / max : 0); })} className={carousel ? 'flex gap-3 overflow-x-auto snap-x snap-mandatory scrollbar-hide scroll-px-1 pb-1' : compact ? 'flex gap-2.5 overflow-x-auto snap-x snap-mandatory scrollbar-hide -mx-4 px-4 scroll-px-4 sm:mx-0 sm:px-0 sm:overflow-visible sm:grid sm:grid-cols-3 sm:gap-4 sm:flex-1' : `grid grid-cols-1 sm:grid-cols-2 ${twoCols ? '' : 'lg:grid-cols-3'} gap-3`}>
      {matches.map(({ recipe, reasons }) => {
        const title = recipeTitle(recipe, isEs ? 'es' : 'en');
        return (
        <li key={recipe.id} className={carousel ? 'w-56 sm:w-64 shrink-0 snap-start' : compact ? 'max-sm:w-[44%] max-sm:shrink-0 snap-start' : undefined}>
          <button
            type="button"
            onClick={() => onOpen(recipe)}
            className={carousel
              ? 'w-full h-full text-left flex items-center gap-3 rounded-2xl bg-card/90 hover:bg-card shadow-sm hover:shadow-md transition-[box-shadow,background-color] p-2 pr-4'
              : `w-full h-full text-left flex gap-3 transition-colors ${tall ? 'flex-col gap-2' : 'rounded-xl border border-border bg-card hover:border-primary/50 p-2 pr-3 items-center'}`}
          >
            <div className={`${tall ? 'w-full aspect-[4/3] sm:aspect-auto sm:flex-1 sm:min-h-40 sm:max-h-72 rounded-xl' : carousel ? 'size-14 rounded-xl' : 'size-14 rounded-lg'} shrink-0 overflow-hidden garden-wash wash-leaf`}>
              {recipe.imageUrl && <img src={recipe.imageUrl} alt="" loading="lazy" className="w-full h-full object-cover" />}
            </div>
            <div className={`min-w-0 flex-1 ${tall ? 'flex flex-col gap-1 px-0.5' : ''}`}>
              <p className="text-foreground text-sm font-semibold leading-snug line-clamp-2 text-pretty">{title}</p>
              {shown(reasons).length > 0 && (
                <p className={tall ? 'text-sm text-foreground/80 line-clamp-2 first-letter:uppercase' : 'text-xs text-phase truncate'}>{shown(reasons).join(' · ')}</p>
              )}
              {meta(recipe) && <p className="text-xs text-muted-foreground tabular-nums">{meta(recipe)}</p>}
            </div>
          </button>
        </li>
      );
      })}
    </ul>
  );
  if (!carousel) return list;
  const arrow = 'hidden sm:flex absolute top-1/2 -translate-y-1/2 size-9 items-center justify-center rounded-full bg-card shadow-sm text-foreground hover:bg-accent';
  return (
    <div className="relative sm:px-11">
      {list}
      <button type="button" onClick={() => scrollBy(-1)} aria-label={isEs ? 'Anteriores' : 'Previous'} className={`${arrow} left-0`}>‹</button>
      <button type="button" onClick={() => scrollBy(1)} aria-label={isEs ? 'Siguientes' : 'Next'} className={`${arrow} right-0`}>›</button>
    </div>
  );
}
