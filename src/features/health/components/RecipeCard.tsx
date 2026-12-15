'use client';

import React from 'react';
import type { LibraryRecipe } from '@/types/recipes';
import { tagKey, tagLabel } from '@/lib/nutrition/recipeTags';
import { recipeTitle, recipeDescription } from '@/lib/recipes/normalize';
import { countryLabel } from '@/lib/nutrition/countryNames';
import { useLanguage } from '@/i18n/LanguageContext';
import { Icon } from '@/components/ui/Icon';

interface RecipeCardProps {
  recipe: LibraryRecipe;
  /** Visible first-row images should not wait for lazy-loading layout checks. */
  eagerImage?: boolean;
  /** Left out in read-only (guest) mode, which hides the favorite button. */
  onToggleFavorite?: (recipe: LibraryRecipe) => void;
  onOpen: (recipe: LibraryRecipe) => void;
}

// Local catalog photos have a 400px copy made by `npm run recipes:thumbs`; other URLs are used as they are.
export const thumbOf = (url: string) => (/^\/recipes\/[^/]+\.[a-z]+$/i.test(url) ? url.replace(/^\/recipes\/(.+)\.[a-z]+$/i, '/recipes/thumbs/$1.webp') : null);

export const RecipeCard: React.FC<RecipeCardProps> = ({ recipe: r, eagerImage = false, onToggleFavorite, onOpen }) => {
  const { language } = useLanguage();
  const isEs = language === 'es';
  const displayTitle = recipeTitle(r, isEs ? 'es' : 'en');
  const displayDesc = recipeDescription(r, isEs ? 'es' : 'en');
  const allTags = Array.from(new Map([...r.tags, ...r.myTags].map((t) => [tagKey(t), tagLabel(t, isEs ? 'es' : 'en')])).values());
  const tags = allTags.slice(0, r.country ? 2 : 3);
  const hiddenTags = allTags.length - tags.length;
  const n = r.nutrition;
  const macros = n
    ? [
        n.calories != null && { key: 'kcal', value: `${Math.round(n.calories)}`, label: 'kcal', accent: false },
        n.protein != null && { key: 'protein', value: `${Math.round(n.protein)} g`, label: isEs ? 'proteína' : 'protein', accent: true },
        n.carbohydrates != null && { key: 'carbs', value: `${Math.round(n.carbohydrates)} g`, label: 'carbs', accent: false },
      ].filter((m): m is { key: string; value: string; label: string; accent: boolean } => !!m)
    : [];
  const thumb = r.imageUrl ? thumbOf(r.imageUrl) : null;

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={() => onOpen(r)}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(r); }
      }}
      aria-label={displayTitle}
      className="group bg-card rounded-3xl overflow-hidden shadow-sm hover:shadow-lg motion-safe:hover:-translate-y-1 motion-safe:active:scale-[0.985] transition-[transform,box-shadow] duration-300 ease-out tab-panel-in flex flex-col h-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-secondary">
        <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5">
          {r.readyInMinutes ? (
            <span className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-black/55 backdrop-blur-sm text-white text-sm font-semibold tabular-nums">
              <Icon name="schedule" size={15} weight="bold" />
              {r.readyInMinutes} min
            </span>
          ) : null}
          {r.ownerId && (
            <span className="inline-flex items-center h-8 px-3 rounded-full bg-vino text-white text-sm font-semibold">{isEs ? 'Mía' : 'Mine'}</span>
          )}
        </div>
        {onToggleFavorite && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(r);
            }}
            className="absolute top-3 right-3 z-10 size-11 flex items-center justify-center rounded-full bg-white/95 shadow-sm motion-safe:hover:scale-110 motion-safe:active:scale-90 transition-transform duration-200 ease-out"
            aria-label={r.isFavorite ? (isEs ? 'Quitar de favoritos' : 'Remove from favorites') : (isEs ? 'Añadir a favoritos' : 'Add to favorites')}
            aria-pressed={r.isFavorite}
          >
            <Icon name="favorite" size={22} weight={r.isFavorite ? 'fill' : 'regular'} className={`transition-transform duration-200 ${r.isFavorite ? 'text-rosa motion-safe:scale-110' : 'text-[#2A1A22]'}`} />
          </button>
        )}
        {r.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            src={r.imageUrl}
            srcSet={thumb ? `${thumb} 400w, ${r.imageUrl} 1200w` : undefined}
            sizes="(min-width: 1280px) 360px, (min-width: 640px) 50vw, 100vw"
            alt=""
            loading={eagerImage ? 'eager' : 'lazy'}
            decoding="async"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-primary/40">
            <Icon name="restaurant" size={56} />
          </div>
        )}
      </div>
      <div className="p-5 flex flex-col flex-1 gap-3">
        <h3 className="text-lg font-semibold leading-snug text-foreground text-balance">{displayTitle}</h3>
        {displayDesc && <p className="text-sm text-muted-foreground leading-relaxed line-clamp-3 text-pretty">{displayDesc}</p>}
        {macros.length > 0 && (
          <dl className="mt-auto pt-1 grid grid-cols-3 gap-2">
            {macros.map((m) => (
              <div key={m.key} className={`rounded-lg px-3 py-2 ${m.accent ? 'bg-rosa-soft' : 'bg-secondary'}`}>
                <dt className="sr-only">{m.label}</dt>
                <dd className={`text-lg font-semibold leading-tight tabular-nums ${m.accent ? 'text-vino' : 'text-foreground'}`}>{m.value}</dd>
                <dd aria-hidden="true" className={`text-xs ${m.accent ? 'text-vino/80' : 'text-muted-foreground'}`}>{m.label}</dd>
              </div>
            ))}
          </dl>
        )}
        {(tags.length > 0 || r.country) && (
          <div className={`${macros.length > 0 ? '' : 'mt-auto'} pt-1 flex flex-wrap gap-2 items-center`}>
            {r.country && (
              <span className="inline-flex items-center h-8 px-3 rounded-full border border-border-separator text-foreground/80 text-sm">
                {countryLabel(r.country, isEs ? 'es' : 'en')}
              </span>
            )}
            {tags.map((tag) => (
              <span key={tag} className="inline-flex items-center h-8 px-3 rounded-full border border-border-separator text-foreground/80 text-sm">{tag}</span>
            ))}
            {hiddenTags > 0 && <span className="px-1 text-sm text-muted-foreground">+{hiddenTags}</span>}
          </div>
        )}
      </div>
    </article>
  );
};
