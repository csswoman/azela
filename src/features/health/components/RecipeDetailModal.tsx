'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { LibraryRecipe } from '@/types/recipes';
import { recipeTitle, recipeDescription, recipeIngredients, recipeSteps } from '@/lib/recipes/normalize';
import { countryLabel } from '@/lib/nutrition/countryNames';
import { GlucoseCurveChart } from './GlucoseCurveChart';
import { PmosImpactPills } from './PmosImpactPills';
import { usePmosToolsVisible } from '@/hooks/useOnboardingAnswers';
import { GlycemicScoreBadge } from './GlycemicScoreBadge';
import { glycemicScore, ingredientSwaps } from '@/lib/nutrition/glycemicImpact';
import { findIngredientSubstitutions, scaleIngredientText, type PantryEntryInput } from '@/lib/nutrition/realLife';
import { evaluateRecipeAvailability, formatIngredientQty, type IngredientAvailability } from '@/lib/planner/availability';
import { TagEditor } from './TagEditor';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { useLanguage } from '@/i18n/LanguageContext';
import { tagKey, tagLabel } from '@/lib/nutrition/recipeTags';
import { BUDGET_LABELS, resolveRecipeBudget } from '@/lib/nutrition/recipeBudget';

interface RecipeDetailModalProps {
  recipe: LibraryRecipe;
  onClose: () => void;
  /** Favorite and tag actions are left out in read-only (guest) mode. */
  onToggleFavorite?: (recipe: LibraryRecipe) => void;
  onSetTags?: (recipe: LibraryRecipe, tags: string[]) => void;
  /** Only passed for recipes the user created. */
  onDelete?: (recipe: LibraryRecipe) => Promise<void>;
  suggestions: string[];
  /** Extra buttons shown under the title (e.g. "Change dish" when opened from the planner). */
  actions?: React.ReactNode;
  /** User preferences to filter per-ingredient substitutions safely. */
  avoid?: string[];
  allergies?: string[];
  /** Pantry items for live per-ingredient coverage and deficit calculation. */
  pantryItems?: PantryEntryInput[];
  /** Current local YYYY-MM-DD date to separate expired vs use-soon pantry items. */
  todayIso?: string;
  /** Optional callback to send missing/insufficient ingredients to the shopping list. */
  onAddMissingToShopping?: (items: IngredientAvailability[]) => Promise<void> | void;
  /** Optional callback to save this recipe as a frequent meal. */
  onSaveFrequent?: (recipe: LibraryRecipe) => Promise<void> | void;
}

const Icon: React.FC<{ name: string; className?: string; filled?: boolean }> = ({ name, className = '', filled }) => (
  <span
    aria-hidden="true"
    className={`material-symbols-outlined block ${className}`}
    style={filled ? { fontVariationSettings: "'FILL' 1" } : undefined}
  >
    {name}
  </span>
);

export const RecipeDetailModal: React.FC<RecipeDetailModalProps> = ({
  recipe,
  onClose,
  onToggleFavorite,
  onSetTags,
  onDelete,
  suggestions,
  actions,
  avoid = [],
  allergies = [],
  pantryItems = [],
  todayIso,
  onAddMissingToShopping,
  onSaveFrequent,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [ingredientsOpen, setIngredientsOpen] = useState(true);
  const [desiredServings, setDesiredServings] = useState<number>(recipe.servings && recipe.servings > 0 ? recipe.servings : 1);
  const [chosenSwaps, setChosenSwaps] = useState<Record<number, string>>({});
  const [activeSwapIndex, setActiveSwapIndex] = useState<number | null>(null);
  const [frequentSaved, setFrequentSaved] = useState(false);
  const [checkedBasicKeys, setCheckedBasicKeys] = useState<string[]>([]);
  const [missingNotice, setMissingNotice] = useState<string | null>(null);
  const showPmos = usePmosToolsVisible();
  const { hideNumbers } = useDisplayPrefs();
  const { language } = useLanguage();
  const isEs = language === 'es';
  const baseServings = recipe.servings && recipe.servings > 0 ? recipe.servings : 1;
  const scaleFactor = desiredServings / baseServings;
  const displayTitle = recipeTitle(recipe, isEs ? 'es' : 'en');
  const displayDesc = recipeDescription(recipe, isEs ? 'es' : 'en');
  const displayIngredients = recipeIngredients(recipe, isEs ? 'es' : 'en');
  const displaySteps = recipeSteps(recipe, isEs ? 'es' : 'en');
  const budget = resolveRecipeBudget(recipe);

  const availability = useMemo(
    () =>
      pantryItems.length > 0
        ? evaluateRecipeAvailability(displayIngredients, pantryItems, {
            today: todayIso,
            baseServings,
            desiredServings,
            includeBasicKeys: checkedBasicKeys,
          })
        : null,
    [displayIngredients, pantryItems, todayIso, baseServings, desiredServings, checkedBasicKeys],
  );

  const statusByRaw = useMemo(() => {
    const map = new Map<string, IngredientAvailability>();
    if (!availability) return map;
    for (const item of availability.items) {
      if (!map.has(item.raw)) map.set(item.raw, item);
    }
    return map;
  }, [availability]);

  const missingToBuy = availability ? [...availability.missing, ...availability.insufficient] : [];

  const handleAddMissing = async () => {
    if (missingToBuy.length === 0) return;
    if (onAddMissingToShopping) {
      await onAddMissingToShopping(missingToBuy);
      setMissingNotice(isEs ? 'Faltantes enviados a tu lista de compras.' : 'Missing items sent to your shopping list.');
    } else {
      const lines = missingToBuy.map((item) =>
        item.deficitQty != null && item.unit
          ? `${item.label} (${formatIngredientQty(item.deficitQty, item.unit, isEs)})`
          : item.label,
      );
      navigator.clipboard?.writeText(lines.join('\n')).catch(() => undefined);
      setMissingNotice(
        isEs
          ? `Faltantes copiados (${lines.length}). La lista unificada se conecta en el siguiente paso.`
          : `Missing items copied (${lines.length}). Unified list connects in the next step.`,
      );
    }
    setTimeout(() => setMissingNotice(null), 4000);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const tags = Array.from(new Map(recipe.tags.map((t) => [tagKey(t), tagLabel(t, isEs ? 'es' : 'en')])).values());
  const n = recipe.nutrition;
  const grade = glycemicScore(n?.carbohydrates, n?.fiber, n?.protein, n?.fat);
  const swaps = ingredientSwaps(recipe.ingredients, isEs);
  const macros = n && !hideNumbers
    ? [
        { label: 'kcal', value: n.calories },
        { label: isEs ? 'Proteína' : 'Protein', value: n.protein, unit: 'g' },
        { label: isEs ? 'Carbohidratos' : 'Carbs', value: n.carbohydrates, unit: 'g' },
        { label: isEs ? 'Grasa' : 'Fat', value: n.fat, unit: 'g' },
      ].filter((m) => m.value != null)
    : [];

  const iconBtn = 'size-11 inline-flex items-center justify-center rounded-full border border-border transition-colors';

  // Portal to body so the bottom nav and chat button cannot sit on top of the sheet.
  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={displayTitle}
    >
      <div
        className="bg-card border border-border sm:rounded-3xl rounded-t-3xl shadow-xl w-full max-w-4xl max-h-[92dvh] overflow-y-auto overscroll-contain scroll-hover"
        onClick={(e) => e.stopPropagation()}
      >
        {recipe.imageUrl && <img src={recipe.imageUrl} alt="" className="w-full h-36 sm:h-48 object-cover" />}

        <div className="p-5 sm:p-7 pb-[calc(1.25rem+env(safe-area-inset-bottom))] flex flex-col gap-5">
          <header className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-3 min-w-0">
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground leading-tight text-balance">{displayTitle}</h2>
              <div className="flex flex-wrap gap-2 text-sm text-foreground">
                {recipe.readyInMinutes ? (
                  <span className="inline-flex items-center gap-1.5 px-3 min-h-8 rounded-full bg-secondary">
                    <Icon name="schedule" className="text-[18px]" />
                    {recipe.readyInMinutes} min
                  </span>
                ) : null}
                {recipe.servings ? (
                  <span className="inline-flex items-center gap-1.5 px-3 min-h-8 rounded-full bg-secondary">
                    <Icon name="restaurant" className="text-[18px]" />
                    {recipe.servings} {isEs ? (recipe.servings === 1 ? 'porción' : 'porciones') : recipe.servings === 1 ? 'serving' : 'servings'}
                  </span>
                ) : null}
                {recipe.country && (
                  <span className="inline-flex items-center px-3 min-h-8 rounded-full bg-secondary text-foreground font-medium">
                    {countryLabel(recipe.country, isEs ? 'es' : 'en')}{recipe.region ? ` · ${recipe.region}` : ''}
                  </span>
                )}
                <span className="inline-flex items-center px-3 min-h-8 rounded-full bg-secondary text-foreground">
                  {BUDGET_LABELS[budget][isEs ? 'es' : 'en']}
                </span>
                {tags.slice(0, 4).map((tag) => (
                  <span key={tag} className="inline-flex items-center px-3 min-h-8 rounded-full bg-secondary text-muted-foreground">{tag}</span>
                ))}
              </div>
            </div>
            <div className="flex gap-2 shrink-0">
              {onToggleFavorite && (
                <button
                  type="button"
                  onClick={() => onToggleFavorite(recipe)}
                  className={`${iconBtn} ${recipe.isFavorite ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground hover:text-primary'}`}
                  aria-label={recipe.isFavorite ? (isEs ? 'Quitar de favoritos' : 'Remove from favorites') : (isEs ? 'Añadir a favoritos' : 'Add to favorites')}
                  aria-pressed={recipe.isFavorite}
                >
                  <Icon name="favorite" className="text-[22px]" filled={recipe.isFavorite} />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className={`${iconBtn} bg-secondary text-muted-foreground hover:text-foreground`}
                aria-label={isEs ? 'Cerrar' : 'Close'}
              >
                <Icon name="close" className="text-[22px]" />
              </button>
            </div>
          </header>

          {(actions || onSaveFrequent) && (
            <div className="flex flex-wrap gap-2">
              {actions}
              {onSaveFrequent && (
                <button
                  type="button"
                  disabled={frequentSaved}
                  onClick={async () => {
                    await onSaveFrequent(recipe);
                    setFrequentSaved(true);
                  }}
                  className="inline-flex items-center gap-1.5 min-h-10 px-4 rounded-full bg-secondary hover:bg-accent text-foreground text-sm font-medium transition-colors disabled:opacity-70 cursor-pointer"
                >
                  <Icon name={frequentSaved ? 'check_circle' : 'bookmark_add'} className="text-[18px]" filled={frequentSaved} />
                  {frequentSaved
                    ? (isEs ? 'Guardada como habitual' : 'Saved as frequent')
                    : (isEs ? 'Guardar como habitual' : 'Save as frequent')}
                </button>
              )}
            </div>
          )}

          {displayDesc && <p className="text-base text-muted-foreground leading-relaxed max-w-prose text-pretty">{displayDesc}</p>}

          {macros.length > 0 && (
            <section aria-label={isEs ? 'Nutrición por porción' : 'Nutrition per serving'}>
              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-border rounded-2xl overflow-hidden border border-border">
                {macros.map((m) => (
                  <div key={m.label} className="bg-card px-4 py-3">
                    <dd className="text-xl font-semibold text-foreground tabular-nums">{Math.round(m.value as number)}{m.unit ?? ''}</dd>
                    <dt className="text-sm text-muted-foreground">{m.label}</dt>
                  </div>
                ))}
              </dl>
              <p className="mt-2 text-sm text-muted-foreground">{isEs ? 'Por porción.' : 'Per serving.'}</p>
            </section>
          )}

          {showPmos && (
            <PmosImpactPills isEs={isEs} ingredients={displayIngredients} carbs={n?.carbohydrates} fiber={n?.fiber} sugars={n?.sugars} protein={n?.protein} fat={n?.fat} />
          )}

          {(() => {
            const hasCurve = !hideNumbers && n?.carbohydrates != null && n.fiber != null && n.sugars != null && n.protein != null && n.fat != null;
            const hasSidebar = grade != null || hasCurve || swaps.length > 0;
            return (
              <div className={hasSidebar ? 'grid grid-cols-1 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-8 items-start' : 'flex flex-col gap-6'}>
                {hasSidebar && (
                  <div className="flex flex-col gap-4">
                    {grade != null && <GlycemicScoreBadge scoreValue={grade} isEs={isEs} />}
                    {hasCurve && (
                      <GlucoseCurveChart carbs={n.carbohydrates!} fiber={n.fiber!} sugars={n.sugars!} protein={n.protein!} fat={n.fat!} isEs={isEs} />
                    )}
                    {swaps.length > 0 && (
                      <section className="space-y-2 rounded-xl border border-border bg-card p-4">
                        <h3 className="font-semibold text-sm text-foreground">{isEs ? 'Intercambios y mejoras' : 'Swaps and improvements'}</h3>
                        <ul className="list-disc ps-5 text-sm text-muted-foreground space-y-1">
                          {swaps.map((swap) => <li key={swap.title}>{swap.detail}</li>)}
                        </ul>
                      </section>
                    )}
                  </div>
                )}
                <div className="flex flex-col gap-6">
                  {displayIngredients.length > 0 && (
                    <section>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <h3 className="text-lg font-semibold text-foreground">
                          <button
                            type="button"
                            onClick={() => setIngredientsOpen((v) => !v)}
                            aria-expanded={ingredientsOpen}
                            aria-controls="recipe-ingredients-list"
                            className="inline-flex items-center gap-2 text-left py-1 rounded-lg hover:text-primary transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          >
                            <span>
                              {isEs ? 'Ingredientes' : 'Ingredients'}
                              <span className="ml-2 text-sm font-normal text-muted-foreground tabular-nums">
                                ({displayIngredients.length})
                              </span>
                            </span>
                            <Icon
                              name="expand_more"
                              className={`text-[22px] text-muted-foreground shrink-0 transition-transform duration-200 ${ingredientsOpen ? 'rotate-180' : ''}`}
                            />
                          </button>
                        </h3>
                        <div className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-2 py-1" aria-label={isEs ? 'Raciones' : 'Servings'}>
                          <button
                            type="button"
                            onClick={() => setDesiredServings((v) => Math.max(1, v - 1))}
                            aria-label={isEs ? 'Menos personas' : 'Fewer servings'}
                            className="size-8 inline-flex items-center justify-center rounded-full bg-card text-foreground hover:bg-rosa-soft cursor-pointer"
                          >
                            <Icon name="remove" className="text-[16px]" />
                          </button>
                          <span className="px-2 text-sm font-medium text-foreground tabular-nums">
                            {desiredServings} {isEs ? (desiredServings === 1 ? 'pers.' : 'pers.') : desiredServings === 1 ? 'serv.' : 'serv.'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setDesiredServings((v) => Math.min(12, v + 1))}
                            aria-label={isEs ? 'Más personas' : 'More servings'}
                            className="size-8 inline-flex items-center justify-center rounded-full bg-card text-foreground hover:bg-rosa-soft cursor-pointer"
                          >
                            <Icon name="add" className="text-[16px]" />
                          </button>
                        </div>
                      </div>
                      {ingredientsOpen && availability && availability.hasEvaluableIngredients && (
                        <div className="mb-3 rounded-2xl bg-secondary/70 p-3 flex flex-col gap-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-foreground">
                              {availability.canCookNow
                                ? (isEs ? 'Puedes preparar esta receta ahora' : 'You can cook this now')
                                : availability.hasAllNeedsReview
                                  ? (isEs ? 'Tienes los ingredientes · revisar cantidades' : 'You have ingredients · check quantities')
                                  : isEs
                                    ? `${availability.available.length} disponibles · ${availability.missing.length} faltan${availability.insufficient.length > 0 ? ` · ${availability.insufficient.length} insuficientes` : ''}${availability.toConfirm.length > 0 ? ` · ${availability.toConfirm.length} por confirmar` : ''}`
                                    : `${availability.available.length} ready · ${availability.missing.length} missing${availability.insufficient.length > 0 ? ` · ${availability.insufficient.length} short` : ''}${availability.toConfirm.length > 0 ? ` · ${availability.toConfirm.length} to confirm` : ''}`}
                            </span>
                            {missingToBuy.length > 0 && (
                              <button
                                type="button"
                                onClick={() => void handleAddMissing()}
                                className="inline-flex items-center gap-1 min-h-8 px-3 rounded-full bg-primary text-primary-foreground font-semibold hover:bg-primary-hover transition-colors cursor-pointer"
                              >
                                <Icon name="add_shopping_cart" className="text-[15px]" />
                                {isEs ? `Añadir faltantes (${missingToBuy.length})` : `Add missing (${missingToBuy.length})`}
                              </button>
                            )}
                          </div>
                          {missingNotice && (
                            <p role="status" className="text-xs text-vino font-medium">{missingNotice}</p>
                          )}
                          {availability.assumedBasics.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                              <span>{isEs ? 'Básicos asumidos:' : 'Assumed basics:'}</span>
                              {availability.assumedBasics.map((basic) => (
                                <button
                                  key={basic.key}
                                  type="button"
                                  onClick={() => setCheckedBasicKeys((prev) => (prev.includes(basic.key) ? prev : [...prev, basic.key]))}
                                  className="px-2 py-0.5 rounded-full bg-card border border-border-separator text-foreground hover:bg-rosa-soft cursor-pointer"
                                  title={isEs ? 'Toca para comprobar si lo tienes en casa' : 'Tap to verify whether you have it'}
                                >
                                  {basic.label}
                                </button>
                              ))}
                            </div>
                          )}
                          {checkedBasicKeys.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setCheckedBasicKeys([])}
                              className="self-start text-[11px] font-medium text-vino hover:underline cursor-pointer"
                            >
                              {isEs ? 'Volver a asumir básicos' : 'Assume basics again'}
                            </button>
                          )}
                        </div>
                      )}
                      {ingredientsOpen && (
                        <ul id="recipe-ingredients-list" className="divide-y divide-border border-y border-border text-base text-foreground">
                          {displayIngredients.map((ing, i) => {
                            const scaled = scaleIngredientText(ing, scaleFactor);
                            const options = findIngredientSubstitutions(ing, { avoid, allergies });
                            const replacement = chosenSwaps[i];
                            const open = activeSwapIndex === i;
                            const ingStatus = statusByRaw.get(ing.trim());
                            const statusLabel = ingStatus
                              ? ingStatus.status === 'available'
                                ? (isEs ? 'Disponible' : 'Available')
                                : ingStatus.status === 'insufficient'
                                  ? ingStatus.deficitQty != null && ingStatus.unit
                                    ? (isEs
                                      ? `Faltan ${formatIngredientQty(ingStatus.deficitQty, ingStatus.unit, true)}`
                                      : `Short ${formatIngredientQty(ingStatus.deficitQty, ingStatus.unit, false)}`)
                                    : (isEs ? 'Cantidad insuficiente' : 'Not enough')
                                  : ingStatus.status === 'to_confirm'
                                    ? (isEs ? 'Por confirmar' : 'To confirm')
                                    : ingStatus.expired
                                      ? (isEs ? 'Caducado · revisar' : 'Expired · review')
                                      : (isEs ? 'Falta' : 'Missing')
                              : null;
                            const statusCls = ingStatus
                              ? ingStatus.status === 'available'
                                ? 'bg-verde-soft text-verde-ink'
                                : ingStatus.status === 'insufficient'
                                  ? 'bg-durazno-soft text-durazno-ink'
                                  : ingStatus.status === 'to_confirm'
                                    ? 'bg-agua-soft text-agua-ink'
                                    : 'bg-secondary text-muted-foreground'
                              : '';
                            return (
                              <li key={i} className="py-2.5 flex flex-col gap-2">
                                <div className="flex items-start justify-between gap-3">
                                  <div className="min-w-0 flex-1">
                                    <span className={replacement ? 'line-through text-muted-foreground text-sm block' : ''}>{scaled}</span>
                                    {statusLabel && (
                                      <span className={`inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${statusCls}`}>
                                        {statusLabel}
                                        {ingStatus?.expiring && (
                                          <span>· {isEs ? 'Usar pronto' : 'Use soon'}</span>
                                        )}
                                      </span>
                                    )}
                                    {replacement && (
                                      <span className="text-vino font-medium text-sm inline-flex items-center gap-1 mt-0.5">
                                        <Icon name="swap_horiz" className="text-[16px]" />
                                        {replacement}
                                      </span>
                                    )}
                                  </div>
                                  {options.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => setActiveSwapIndex(open ? null : i)}
                                      className="shrink-0 min-h-8 px-3 rounded-full bg-secondary hover:bg-rosa-soft text-xs font-semibold text-foreground hover:text-vino transition-colors cursor-pointer inline-flex items-center gap-1"
                                    >
                                      <Icon name="swap_horiz" className="text-[15px]" />
                                      {isEs ? 'Sustituir' : 'Swap'}
                                    </button>
                                  )}
                                </div>
                                {open && options.length > 0 && (
                                  <div className="flex flex-wrap gap-2 ps-1">
                                    {replacement && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setChosenSwaps((prev) => {
                                            const copy = { ...prev };
                                            delete copy[i];
                                            return copy;
                                          });
                                          setActiveSwapIndex(null);
                                        }}
                                        className="min-h-8 px-3 rounded-full border border-border text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                                      >
                                        {isEs ? 'Usar original' : 'Use original'}
                                      </button>
                                    )}
                                    {options.map((opt) => {
                                      const label = isEs ? opt.labelEs : opt.labelEn;
                                      const reason = isEs ? opt.reasonEs : opt.reasonEn;
                                      const active = replacement === label;
                                      return (
                                        <button
                                          key={opt.labelEs}
                                          type="button"
                                          onClick={() => {
                                            setChosenSwaps((prev) => ({ ...prev, [i]: label }));
                                            setActiveSwapIndex(null);
                                          }}
                                          title={reason}
                                          className={`min-h-8 px-3 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                                            active
                                              ? 'bg-rosa-soft border-rosa text-vino'
                                              : 'bg-card border-border hover:bg-secondary text-foreground'
                                          }`}
                                        >
                                          {label} · <span className="text-muted-foreground font-normal">{reason}</span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </section>
                  )}
                  {displaySteps.length > 0 && (
                    <section>
                      <h3 className="text-lg font-semibold text-foreground mb-3">{isEs ? 'Preparación' : 'Instructions'}</h3>
                      <ol className="flex flex-col gap-4">
                        {displaySteps.map((step, i) => (
                          <li key={i} className="flex gap-3">
                            <span className="size-8 shrink-0 rounded-full bg-phase-soft text-phase text-sm font-semibold inline-flex items-center justify-center tabular-nums" aria-hidden="true">{i + 1}</span>
                            <p className="text-base text-foreground leading-relaxed pt-0.5 text-pretty">{step}</p>
                          </li>
                        ))}
                      </ol>
                    </section>
                  )}
                </div>
              </div>
            );
          })()}

          {onSetTags && (
            <section>
              <h3 className="text-lg font-semibold text-foreground mb-3">{isEs ? 'Mis etiquetas' : 'My tags'}</h3>
              <TagEditor tags={recipe.myTags} onChange={(t) => onSetTags(recipe, t)} suggestions={suggestions} />
            </section>
          )}

          {onDelete && (
            <div className="pt-4 border-t border-border flex justify-end">
              {confirmDelete ? (
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <span className="text-muted-foreground">{isEs ? '¿Eliminar esta receta?' : 'Delete this recipe?'}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await onDelete(recipe);
                      onClose();
                    }}
                    className="px-4 min-h-10 rounded-full bg-destructive text-destructive-foreground font-semibold"
                  >
                    {isEs ? 'Eliminar' : 'Delete'}
                  </button>
                  <button type="button" onClick={() => setConfirmDelete(false)} className="px-4 min-h-10 rounded-full bg-secondary text-foreground">
                    {isEs ? 'Cancelar' : 'Cancel'}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-10 px-2 text-sm text-muted-foreground hover:text-destructive transition-colors inline-flex items-center gap-1.5"
                >
                  <Icon name="delete" className="text-[18px]" /> {isEs ? 'Eliminar receta' : 'Delete recipe'}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
