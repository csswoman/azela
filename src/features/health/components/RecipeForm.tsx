'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import type { NewRecipe, NutritionInfo, RecipeBudget, RecipeLanguage } from '@/types/recipes';
import { BUDGET_LABELS, RECIPE_BUDGETS } from '@/lib/nutrition/recipeBudget';
import { TagEditor } from './TagEditor';

interface RecipeFormProps {
  onSubmit: (input: NewRecipe) => Promise<void>;
  onClose: () => void;
  language: RecipeLanguage;
  suggestions: string[];
}

const inputClass =
  'w-full px-4 py-2.5 bg-secondary border border-transparent rounded-2xl text-sm text-foreground placeholder:text-muted-foreground focus:border-rosa focus:bg-card focus:outline-none';

const FORM_MEALS = [
  { id: 'desayuno', es: 'Desayuno', en: 'Breakfast' },
  { id: 'almuerzo', es: 'Almuerzo', en: 'Lunch' },
  { id: 'cena', es: 'Cena', en: 'Dinner' },
  { id: 'snack', es: 'Snacks', en: 'Snacks' },
  { id: 'postre', es: 'Postres', en: 'Desserts' },
] as const;

export const RecipeForm: React.FC<RecipeFormProps> = ({ onSubmit, onClose, language, suggestions }) => {
  const { hideNumbers } = useDisplayPrefs();
  const [nutrition, setNutrition] = useState<NutritionInfo>({});
  const fields = [
    ['calories', 'Calorías', 'Calories', 'kcal'],
    ['carbohydrates', 'Carbohidratos', 'Carbs', 'g'],
    ['fiber', 'Fibra', 'Fiber', 'g'],
    ['protein', 'Proteína', 'Protein', 'g'],
    ['fat', 'Grasas', 'Fat', 'g'],
    ['sugars', 'Azúcares', 'Sugars', 'g'],
  ] as const;
  const isEn = language === 'en';
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [minutes, setMinutes] = useState('');
  const [servings, setServings] = useState('');
  const [ingredients, setIngredients] = useState('');
  const [steps, setSteps] = useState('');
  const [meal, setMeal] = useState<string | null>(null);
  const [budget, setBudget] = useState<RecipeBudget | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const isDirty = Boolean(
    title.trim() || description.trim() || ingredients.trim() || steps.trim() || tags.length > 0 || minutes.trim() || servings.trim() || budget !== null || meal !== null,
  );

  const requestClose = () => {
    if (saving) return;
    if (isDirty && !confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  };

  const requestCloseRef = useRef(requestClose);
  requestCloseRef.current = requestClose;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') requestCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toPositiveInt = (v: string) => {
    const n = parseInt(v, 10);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError(isEn ? 'Title is required.' : 'El título es obligatorio.');
      return;
    }
    setSaving(true);
    setError(null);
    const combinedTags = meal && !tags.some((t) => t.toLowerCase() === meal) ? [meal, ...tags] : tags;
    try {
      await onSubmit({
        title,
        description,
        language,
        readyInMinutes: toPositiveInt(minutes),
        servings: toPositiveInt(servings),
        ingredients: ingredients.split('\n').map((l) => l.trim()).filter(Boolean),
        steps: steps.split('\n').map((l) => l.trim()).filter(Boolean),
        budget,
        tags: combinedTags,
        nutrition: !hideNumbers && Object.values(nutrition).some((value) => value != null) ? nutrition : undefined,
      });
      onClose();
    } catch (err) {
      console.error('Error saving recipe:', err);
      setError(isEn ? 'Could not save recipe. Please try again.' : 'No se pudo guardar la receta. Intenta de nuevo.');
      setSaving(false);
    }
  };

  const modal = (
    <div
      className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      onClick={requestClose}
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'New recipe' : 'Nueva receta'}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="bg-card border border-border rounded-t-[28px] sm:rounded-[28px] shadow-xl w-full max-w-xl max-h-[90dvh] flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between px-6 pt-5 pb-3 border-b border-border shrink-0">
          <h2 className="text-xl font-semibold text-foreground">{isEn ? 'New recipe' : 'Nueva receta'}</h2>
          <button type="button" onClick={requestClose} className="size-10 -mr-2 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer" aria-label={isEn ? 'Close' : 'Cerrar'}>
            <span className="material-symbols-outlined block" aria-hidden="true">close</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-hide px-6 py-4 flex flex-col gap-4">

        <label className="flex flex-col gap-1 text-sm font-semibold text-foreground">
          {isEn ? 'Title' : 'Título'}
          <input value={title} onChange={(e) => { setConfirmDiscard(false); setTitle(e.target.value); }} className={inputClass} maxLength={150} required placeholder={isEn ? 'e.g., Yogurt bowl with berries' : 'ej., Bowl de yogur con frutos rojos'} />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-sm font-semibold text-foreground">
            {isEn ? 'Minutes' : 'Minutos'}
            <input value={minutes} onChange={(e) => { setConfirmDiscard(false); setMinutes(e.target.value); }} className={inputClass} inputMode="numeric" placeholder="15" />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold text-foreground">
            {isEn ? 'Servings' : 'Porciones'}
            <input value={servings} onChange={(e) => { setConfirmDiscard(false); setServings(e.target.value); }} className={inputClass} inputMode="numeric" placeholder="1" />
          </label>
        </div>

        <label className="flex flex-col gap-1 text-sm font-semibold text-foreground">
          {isEn ? 'Description (optional)' : 'Descripción (opcional)'}
          <input value={description} onChange={(e) => { setConfirmDiscard(false); setDescription(e.target.value); }} className={inputClass} maxLength={500} placeholder={isEn ? 'Quick high-protein breakfast' : 'Desayuno rápido alto en proteína'} />
        </label>

        <label className="flex flex-col gap-1 text-sm font-semibold text-foreground">
          {isEn ? 'Ingredients (one per line)' : 'Ingredientes (uno por línea)'}
          <textarea value={ingredients} onChange={(e) => { setConfirmDiscard(false); setIngredients(e.target.value); }} className={`${inputClass} resize-none`} rows={4} placeholder={isEn ? '200 g Greek yogurt\n50 g berries' : '200 g yogur griego\n50 g frutos rojos'} />
        </label>

        <label className="flex flex-col gap-1 text-sm font-semibold text-foreground">
          {isEn ? 'Instructions (one per line)' : 'Instrucciones (una por línea)'}
          <textarea value={steps} onChange={(e) => { setConfirmDiscard(false); setSteps(e.target.value); }} className={`${inputClass} resize-none`} rows={4} placeholder={isEn ? 'Mix yogurt with berries and seeds.' : 'Mezcla el yogur con los frutos rojos y semillas.'} />
        </label>

        {!hideNumbers && (
          <fieldset className="grid grid-cols-2 gap-3">
            <legend className="mb-2 text-sm font-semibold">{isEn ? 'Nutrition per serving (optional)' : 'Nutrición por porción (opcional)'}</legend>
            {fields.map(([key, es, en, unit]) => (
              <label key={key} className="text-sm">
                {isEn ? en : es} ({unit})
                <input type="number" min={0} step="any" value={nutrition[key] ?? ''}
                  onChange={(e) => setNutrition({ ...nutrition, [key]: e.target.value === '' ? undefined : e.target.valueAsNumber })}
                  className={inputClass} />
              </label>
            ))}
          </fieldset>
        )}
        <div>
          <span className="block text-sm font-bold text-foreground mb-2">{isEn ? 'Meal (optional)' : 'Comida (opcional)'}</span>
          <div className="flex flex-wrap gap-2">
            {FORM_MEALS.map((m) => {
              const active = meal === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setMeal(active ? null : m.id)}
                  className={`min-h-10 px-4 rounded-full text-sm border transition-colors cursor-pointer ${
                    active ? 'bg-rosa-soft border-[1.5px] border-rosa text-vino font-semibold' : 'bg-secondary border-transparent text-foreground hover:border-border'
                  }`}
                >
                  {isEn ? m.en : m.es}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span className="block text-sm font-bold text-foreground mb-2">{isEn ? 'Budget (optional)' : 'Presupuesto (opcional)'}</span>
          <div className="flex flex-wrap gap-2">
            {RECIPE_BUDGETS.map((b) => {
              const active = budget === b;
              return (
                <button
                  key={b}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setBudget(active ? null : b)}
                  className={`min-h-10 px-4 rounded-full text-sm border transition-colors cursor-pointer ${
                    active ? 'bg-rosa-soft border-[1.5px] border-rosa text-vino font-semibold' : 'bg-secondary border-transparent text-foreground hover:border-border'
                  }`}
                >
                  {BUDGET_LABELS[b][language]}
                </button>
              );
            })}
          </div>
        </div>
        <div>
          <span className="block text-sm font-bold text-foreground mb-2">{isEn ? 'Tags' : 'Etiquetas'}</span>
          <TagEditor tags={tags} onChange={setTags} suggestions={suggestions} />
        </div>
        </div>

        <div className="shrink-0 border-t border-border bg-card px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] flex flex-col gap-2">
          {confirmDiscard && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-durazno-soft px-3.5 py-2 text-xs font-semibold text-durazno-ink">
              <span>{isEn ? 'Discard unsaved recipe?' : '¿Descartar cambios sin guardar?'}</span>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setConfirmDiscard(false)} className="px-3 py-1 rounded-full bg-card text-foreground cursor-pointer">
                  {isEn ? 'Keep editing' : 'Seguir editando'}
                </button>
                <button type="button" onClick={onClose} className="px-3 py-1 rounded-full bg-destructive text-destructive-foreground cursor-pointer">
                  {isEn ? 'Discard' : 'Descartar'}
                </button>
              </div>
            </div>
          )}
          {error && <p className="text-sm text-destructive">{error}</p>}
          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-11 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold rounded-full transition-all disabled:opacity-50 cursor-pointer"
          >
            {saving ? (isEn ? 'Saving...' : 'Guardando...') : (isEn ? 'Save recipe' : 'Guardar receta')}
          </button>
        </div>
      </form>
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
};
