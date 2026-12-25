'use client';

import React from 'react';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { RoundPhoto } from '@/components/ui/RoundPhoto';
import { card } from '@/components/ui/classes';
import { parseMealAnalysis, shortFoodName, type MealAnalysis } from '@/lib/nutrition/mealAnalysis';
import type { SavedMealAnalysis } from '@/hooks/useMealAnalyses';
import { ScoreRing } from './MealAnalysisResult';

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
    <section aria-labelledby="saved-analyses-title" className={`${card} flex flex-col gap-2`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="saved-analyses-title" className="text-xl sm:text-[22px] font-semibold tracking-tight text-foreground text-balance">
          {isEs ? 'Mis análisis guardados' : 'My saved analyses'}
        </h2>
        {count > 0 && <span className="text-sm text-muted-foreground tabular-nums">{count}</span>}
      </div>

      {count === 0 ? (
        <p className="text-sm text-muted-foreground text-pretty">
          {isEs ? 'Tus análisis de comidas y productos aparecen aquí.' : 'Your meal and product analyses appear here.'}
        </p>
      ) : (
        <ul className="-mx-2 flex flex-col gap-1">
          {items.map((item) => {
            const r = savedResult(item);
            const title = r?.foods.length
              ? r.foods.map((f) => shortFoodName(f.name)).join(', ')
              : hideNumbers ? (isEs ? 'Análisis guardado' : 'Saved analysis') : r?.summary || item.raw || item.title || '';
            const selected = item.id === selectedId;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onSelect(item.id)}
                  aria-current={selected ? 'true' : undefined}
                  className={`w-full text-left flex items-center gap-3.5 p-2 pr-3 rounded-[26px] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-primary ${selected ? 'bg-secondary' : 'hover:bg-secondary/60'}`}
                >
                  <RoundPhoto src={item.thumbnail} className="size-16" iconSize={24} />
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15px] font-semibold leading-snug text-foreground line-clamp-2 text-pretty">{title}</span>
                    <span className="block text-sm text-muted-foreground">{formatAnalysisWhen(item.created_at, isEs)}</span>
                  </span>
                  {!hideNumbers && r?.score && <ScoreRing value={r.score.value} label={isEs ? 'Puntaje' : 'Score'} />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
