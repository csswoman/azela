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
}

interface Props<R extends PickRecipe> {
  matches: RecipeMatch<R>[];
  onOpen: (recipe: R) => void;
  /** Smaller rows for the dashboard. */
  compact?: boolean;
}

/** Recipes ranked for the current phase, each with the reasons it fits (nutrients/foods). */
export function PhaseRecipePicks<R extends PickRecipe>({ matches, onOpen, compact = false }: Props<R>) {
  const { language } = useLanguage();
  const isEs = language === 'es';

  return (
    <ul className={compact ? 'flex gap-2.5 overflow-x-auto snap-x snap-mandatory scrollbar-hide -mx-4 px-4 scroll-px-4 sm:mx-0 sm:px-0 sm:overflow-visible sm:grid sm:grid-cols-3 sm:gap-4' : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3'}>
      {matches.map(({ recipe, reasons }) => {
        const title = recipeTitle(recipe, isEs ? 'es' : 'en');
        return (
        <li key={recipe.id} className={compact ? 'max-sm:w-[44%] max-sm:shrink-0 snap-start' : undefined}>
          <button
            type="button"
            onClick={() => onOpen(recipe)}
            className={`w-full h-full text-left flex gap-3 rounded-xl border border-border bg-card hover:border-primary/50 transition-colors p-2 pr-3 ${compact ? 'flex-col gap-2.5 sm:p-2.5 sm:rounded-2xl' : 'items-center'}`}
          >
            <div className={`${compact ? 'w-full aspect-[4/3]' : 'size-14'} shrink-0 rounded-lg overflow-hidden garden-wash wash-leaf`}>
              {recipe.imageUrl && <img src={recipe.imageUrl} alt="" loading="lazy" className="w-full h-full object-cover" />}
            </div>
            <div className={`min-w-0 flex-1 ${compact ? 'flex flex-col gap-1 px-0.5' : ''}`}>
              <p className="text-foreground text-sm font-semibold leading-snug line-clamp-2 text-pretty">{title}</p>
              {reasons.length > 0 && (
                <p className={compact ? 'text-sm text-muted-foreground line-clamp-1 first-letter:uppercase' : 'text-xs text-phase truncate'}>{(compact ? reasons.slice(0, 2) : reasons).join(' · ')}</p>
              )}
            </div>
          </button>
        </li>
      );
      })}
    </ul>
  );
}
