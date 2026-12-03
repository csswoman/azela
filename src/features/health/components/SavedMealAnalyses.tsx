'use client';

import React from 'react';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { Icon } from '@/components/ui/Icon';
import { parseMealAnalysis, shortFoodName, type MealAnalysis } from '@/lib/nutrition/mealAnalysis';
import type { SavedMealAnalysis } from '@/hooks/useMealAnalyses';
import { scoreTone } from './MealAnalysisResult';

interface SavedMealAnalysesProps {
  items: SavedMealAnalysis[];
  isEs: boolean;
  /** The analysis shown in the detail panel. */
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export const formatAnalysisWhen = (iso: string, isEs: boolean) =>
  new Date(iso).toLocaleString(isEs ? 'es-MX' : 'en-US', {
    day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
  });

/** The stored result, or the raw reply parsed again for older rows. */
export const savedResult = (item: SavedMealAnalysis): MealAnalysis | null =>
  item.result ?? (item.raw ? parseMealAnalysis(item.raw) : null);

/** History of saved meal analyses; picking one shows it in the detail panel. */
export const SavedMealAnalyses: React.FC<SavedMealAnalysesProps> = ({ items, isEs, selectedId, onSelect }) => {
  const { hideNumbers } = useDisplayPrefs();
  const count = items.length;

  return (
    <section aria-labelledby="saved-analyses-title" className="bg-card rounded-2xl sm:rounded-3xl border border-border p-4 sm:p-7 flex flex-col gap-4">
      <div className="flex items-baseline justify-between gap-3">
        <h3 id="saved-analyses-title" className="text-foreground text-lg sm:text-xl font-semibold text-balance">
          {isEs ? 'Mis análisis guardados' : 'My saved analyses'}
        </h3>
        {count > 0 && (
          <span className="text-sm text-muted-foreground whitespace-nowrap">
            {isEs ? `${count} análisis` : `${count} ${count === 1 ? 'analysis' : 'analyses'}`}
          </span>
        )}
      </div>

      {count === 0 ? (
        <p className="text-sm text-muted-foreground text-pretty">
          {isEs ? 'Tus análisis de comidas y productos aparecen aquí.' : 'Your meal and product analyses appear here.'}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((item) => {
            const r = savedResult(item);
            const title = r?.foods.length
              ? r.foods.map((f) => shortFoodName(f.name)).join(' · ')
              : hideNumbers ? (isEs ? 'Análisis guardado' : 'Saved analysis') : r?.summary || item.raw || '';
            const selected = item.id === selectedId;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onSelect(item.id)}
                  aria-current={selected ? 'true' : undefined}
                  className={`w-full text-left flex items-center gap-3 sm:gap-4 p-2.5 rounded-2xl border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-primary ${
                    selected ? 'border-foreground' : 'border-border hover:border-foreground/40'
                  }`}
                >
                  {item.thumbnail ? (
                    <img src={item.thumbnail} alt="" className="size-16 sm:size-20 rounded-xl object-cover shrink-0 bg-secondary" />
                  ) : (
                    <span className="size-16 sm:size-20 rounded-xl bg-secondary inline-flex items-center justify-center shrink-0">
                      <Icon name="meal_ideas" size={24} className="text-muted-foreground" />
                    </span>
                  )}
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm text-muted-foreground">{formatAnalysisWhen(item.created_at, isEs)}</span>
                    <span className="block text-sm sm:text-base font-semibold text-foreground line-clamp-2 text-pretty">{title}</span>
                  </span>
                  {!hideNumbers && r?.score && (
                    <span className={`shrink-0 text-sm font-semibold tabular-nums rounded-full px-3 py-1.5 ${scoreTone(r.score.value).chip}`}>
                      {r.score.value}/10
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
