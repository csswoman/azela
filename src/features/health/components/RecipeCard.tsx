'use client';

import React from 'react';
import type { LibraryRecipe } from '@/types/recipes';
import { tagKey, tagLabel } from '@/lib/nutrition/recipeTags';
import { recipeTitle, recipeDescription } from '@/lib/recipes/normalize';
import { countryLabel } from '@/lib/nutrition/countryNames';
import { useLanguage } from '@/i18n/LanguageContext';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { evaluatePmosImpact } from '@/lib/nutrition/pmosImpact';
import { Icon } from '@/components/ui/Icon';

export interface RecipeAvailabilityBadge {
  label: string;
  tone: 'ready' | 'review' | 'almost' | 'partial' | 'soon';
}

interface RecipeCardProps {
  recipe: LibraryRecipe;
  /** Visible first-row images should not wait for lazy-loading layout checks. */
  eagerImage?: boolean;
  /** Optional pantry coverage badge computed by the shared availability engine. */
  availabilityBadge?: RecipeAvailabilityBadge | null;
  /** Left out in read-only (guest) mode, which hides the favorite button. */
  onToggleFavorite?: (recipe: LibraryRecipe) => void;
  onOpen: (recipe: LibraryRecipe) => void;
}

const BADGE_CLASSES: Record<RecipeAvailabilityBadge['tone'], string> = {
  ready: 'bg-verde-soft text-verde-ink border-verde/30',
  review: 'bg-agua-soft text-agua-ink border-agua/30',
  almost: 'bg-durazno-soft text-durazno-ink border-durazno/40',
  soon: 'bg-durazno-soft text-durazno-ink border-durazno/40',
  partial: 'bg-secondary text-foreground border-border-separator',
};

// Local catalog photos have a 400px copy made by `npm run recipes:thumbs`; other URLs are used as they are.
export const thumbOf = (url: string) => (/^\/recipes\/[^/]+\.[a-z]+$/i.test(url) ? url.replace(/^\/recipes\/(.+)\.[a-z]+$/i, '/recipes/thumbs/$1.webp') : null);

export const RecipeCard: React.FC<RecipeCardProps> = ({ recipe: r, eagerImage = false, availabilityBadge = null, onToggleFavorite, onOpen }) => {
  const { language } = useLanguage();
  const { hideNumbers } = useDisplayPrefs();
  const isEs = language === 'es';
  const displayTitle = recipeTitle(r, isEs ? 'es' : 'en');
  const displayDesc = recipeDescription(r, isEs ? 'es' : 'en');
  const allTags = Array.from(new Map([...r.tags, ...r.myTags].map((t) => [tagKey(t), tagLabel(t, isEs ? 'es' : 'en')])).values());
  const tags = allTags.slice(0, r.country ? 2 : 3);
  const hiddenTags = allTags.length - tags.length;
  const n = r.nutrition;
  const macros = n && !hideNumbers
    ? [
        n.calories != null && { key: 'kcal', value: `${Math.round(n.calories)}`, label: 'kcal', accent: false },
        n.protein != null && { key: 'protein', value: `${Math.round(n.protein)} g`, label: isEs ? 'proteína' : 'protein', accent: true },
        n.carbohydrates != null && { key: 'carbs', value: `${Math.round(n.carbohydrates)} g`, label: 'carbs', accent: false },
      ].filter((m): m is { key: string; value: string; label: string; accent: boolean } => !!m)
    : [];
  const qualitativeCues = hideNumbers
    ? (() => {
        const impact = evaluatePmosImpact({
          ingredients: r.ingredients,
          carbs: n?.carbohydrates,
          fiber: n?.fiber,
          sugars: n?.sugars,
          protein: n?.protein,
          fat: n?.fat,
        });
        return [
          n?.protein != null && n.protein >= 20 && { key: 'protein', label: isEs ? 'Buena proteína' : 'Good protein', accent: true },
          impact.glucose === 'balanced' && { key: 'glucose', label: isEs ? 'Glucosa estable' : 'Steady glucose', accent: false },
          impact.inflammation === 'sources' && { key: 'inflammation', label: isEs ? 'Antiinflamatoria' : 'Anti-inflammatory', accent: false },
          impact.hormones !== 'unknown' && { key: 'hormones', label: isEs ? 'Apoyo hormonal' : 'Hormone support', accent: false },
        ]
          .filter((c): c is { key: string; label: string; accent: boolean } => !!c)
          .slice(0, 3);
      })()
    : [];
  const thumb = r.imageUrl ? thumbOf(r.imageUrl) : null;

  return (
    <article
      className="group relative bg-card rounded-[28px] overflow-hidden border border-border-separator/60 motion-safe:hover:-translate-y-0.5 transition-transform duration-300 ease-out tab-panel-in flex flex-col h-full focus-within:ring-2 focus-within:ring-primary"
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
          <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 bg-rosa-soft/50 text-vino/45">
            <Icon name="restaurant" size={44} />
          </div>
        )}
      </div>
      <div className="p-5 flex flex-col flex-1 gap-3">
        <h3 className="text-lg font-semibold leading-snug text-foreground text-balance line-clamp-2">
          <button
            type="button"
            onClick={() => onOpen(r)}
            className="text-left focus:outline-none after:absolute after:inset-0 after:rounded-[28px] cursor-pointer"
          >
            {displayTitle}
          </button>
        </h3>
        {displayDesc && <p className="text-sm text-muted-foreground leading-relaxed line-clamp-3 text-pretty">{displayDesc}</p>}
        {availabilityBadge && (
          <p className={`self-start inline-flex items-center gap-1.5 min-h-7 px-2.5 rounded-full border text-xs font-semibold ${BADGE_CLASSES[availabilityBadge.tone]}`}>
            <Icon
              name={
                availabilityBadge.tone === 'ready'
                  ? 'check_circle'
                  : availabilityBadge.tone === 'soon'
                    ? 'schedule'
                    : availabilityBadge.tone === 'review'
                      ? 'help'
                      : 'shopping_basket'
              }
              size={14}
            />
            <span>{availabilityBadge.label}</span>
          </p>
        )}
        {macros.length > 0 && (
          <dl className="mt-auto pt-1 grid grid-cols-3 gap-1.5">
            {macros.map((m) => (
              <div key={m.key} className={`rounded-xl px-2 py-2 min-w-0 ${m.accent ? 'bg-rosa-soft' : 'bg-secondary'}`}>
                <dt className="sr-only">{m.label}</dt>
                <dd className={`text-sm sm:text-base font-semibold leading-tight tabular-nums truncate ${m.accent ? 'text-vino' : 'text-foreground'}`}>{m.value}</dd>
                <dd aria-hidden="true" className={`text-[11px] sm:text-xs truncate ${m.accent ? 'text-vino/80' : 'text-muted-foreground'}`}>{m.label}</dd>
              </div>
            ))}
          </dl>
        )}
        {qualitativeCues.length > 0 && (
          <div className="mt-auto pt-1 flex flex-wrap gap-1.5">
            {qualitativeCues.map((cue) => (
              <span
                key={cue.key}
                className={`inline-flex items-center min-h-8 px-2.5 rounded-xl text-xs font-medium ${cue.accent ? 'bg-rosa-soft text-vino font-semibold' : 'bg-secondary text-foreground/85'}`}
              >
                {cue.label}
              </span>
            ))}
          </div>
        )}
        {(tags.length > 0 || r.country) && (
          <div className={`${macros.length > 0 || qualitativeCues.length > 0 ? '' : 'mt-auto'} pt-1 flex flex-wrap gap-2 items-center`}>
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
