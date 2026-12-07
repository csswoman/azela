'use client';

import React, { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { getFoodImageUrl } from '@/data/nutritionFoods';
import {
  ALLERGEN_CATALOG,
  FOOD_CATALOG,
  FOOD_CATEGORIES,
  FOOD_CATEGORY_LABELS,
  foodLabel,
  foodState,
  getCatalogFood,
  nextFoodState,
  type ActivityLevel,
  type FoodPreferences,
  type FoodState,
  type SunExposure,
} from '@/lib/nutrition/foodPreferences';
import { getDishTips } from '@/lib/nutrition/dishTips';
import {
  MEASURE_GUIDE,
  MIN_LIKES_FOR_DIET_GAPS,
  SUPPLEMENT_DISCLAIMER,
  getSupplementSuggestions,
} from '@/lib/nutrition/supplementSuggestions';

interface Props {
  prefs: FoodPreferences;
  language: 'es' | 'en';
  onSetFood: (entry: string, state: FoodState) => void;
  onSetAllergy?: (entry: string, active?: boolean) => void;
  onSetSun: (sun: SunExposure | null) => void;
  onSetActivity: (activity: ActivityLevel | null) => void;
  onClearFoods: () => void;
  onSeeRecipes: () => void;
  onGenerate: () => void;
}

const TIPS_PREVIEW = 5;
/** Liked foods shown before the "+N more" chip. */
const LIKES_PREVIEW = 12;

/** Drops parenthetical asides so amounts fit one or two lines; the full text goes in a tooltip. */
const shortAmount = (a: string) => a.replace(/\s*\([^)]*\)/g, '');

const SUN_OPTIONS: { id: SunExposure; es: string; en: string }[] = [
  { id: 'daily', es: 'Casi a diario', en: 'Almost daily' },
  { id: 'sometimes', es: 'A veces', en: 'Sometimes' },
  { id: 'rarely', es: 'Casi nunca', en: 'Rarely' },
];

const ACTIVITY_OPTIONS: { id: ActivityLevel; es: string; en: string }[] = [
  { id: 'sedentary', es: 'Sedentaria', en: 'Sedentary' },
  { id: 'light', es: 'Algo activa', en: 'Lightly active' },
  { id: 'active', es: 'Activa', en: 'Active' },
];

/** Catalog id -> photo id in /public/foods. Entries without a photo get an icon tile. */
const PHOTO: Record<string, string> = {
  pollo: 'pechuga-pollo', res: 'ternera-magra', pescado: 'salmon-cocinado', mariscos: 'camaron-gamba', huevo: 'huevo-cocido',
  tofu: 'tofu-firme', lentejas: 'lentejas-cocidas', garbanzos: 'garbanzos-cocidos', frijoles: 'frijoles-negros',
  yogur: 'yogur-griego', queso: 'queso-cottage', espinaca: 'espinaca-cruda', brocoli: 'brocoli-cocido', coliflor: 'coliflor',
  zanahoria: 'zanahoria', tomate: 'tomate', cebolla: 'cebolla', calabacin: 'calabacin', berenjena: 'berenjena',
  champinones: 'champinones', aguacate: 'aguacate', remolacha: 'remolacha', banano: 'platano-banana', manzana: 'manzana',
  'frutos-rojos': 'frambuesa', mango: 'mango', citricos: 'naranja', 'papaya-pina': 'pina', avena: 'avena', arroz: 'arroz-blanco',
  quinoa: 'quinoa', 'papa-camote': 'camote-batata', pan: 'pan-integral', almendras: 'almendras', nueces: 'nueces',
  chia: 'semillas-chia', linaza: 'semillas-lino', 'semillas-calabaza': 'semillas-calabaza', mani: 'cacahuetes', cacao: 'chocolate-negro',
  arepa: 'arepa', cachapa: 'cachapa', empanada: 'empanada', tequenos: 'tequenos', patacon: 'patacon',
  pabellon: 'pabellon', taco: 'taco', pizza: 'pizza', hamburguesa: 'hamburguesa', panqueques: 'panqueques',
  cerdo: 'cerdo',
};
const FoodPhoto: React.FC<{ id: string; dish: boolean }> = ({ id, dish }) => {
  const [failed, setFailed] = useState(false);
  const photo = PHOTO[id];
  if (!photo || failed) {
    return (
      <span className="w-full h-full bg-leaf-soft text-leaf flex items-center justify-center">
        <Icon name={dish ? 'restaurant' : 'plant'} size={16} weight="regular" />
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={getFoodImageUrl(photo)} alt="" loading="lazy" onError={() => setFailed(true)} className="w-full h-full object-cover" />;
};

/** Segmented control for one habit question; tapping the active option clears it. */
function Segmented<T extends string>({ label, options, value, onChange, language }: {
  label: string;
  options: { id: T; es: string; en: string }[];
  value: T | null;
  onChange: (v: T | null) => void;
  language: 'es' | 'en';
}) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-semibold text-foreground">{label}</span>
      <div role="group" aria-label={label} className="grid grid-cols-3 gap-1 bg-secondary p-1 rounded-full">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            aria-pressed={value === o.id}
            onClick={() => onChange(value === o.id ? null : o.id)}
            className={`min-h-10 px-2 rounded-full text-sm transition-colors text-balance leading-tight ${
              value === o.id ? 'bg-foreground text-background font-semibold' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {o[language]}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Sidebar of the "My tastes" tab: liked and avoided foods, habits, dish upgrades and diet suggestions. */
export const FoodPreferencesPanel: React.FC<Props> = ({
  prefs,
  language,
  onSetFood,
  onSetAllergy,
  onSetSun,
  onSetActivity,
  onClearFoods,
  onSeeRecipes,
  onGenerate,
}) => {
  const isEs = language === 'es';
  const t = (es: string, en: string) => (isEs ? es : en);
  const [custom, setCustom] = useState('');
  const [customAllergy, setCustomAllergy] = useState('');
  const allergies = prefs.allergies ?? [];
  const customAllergies = allergies.filter((a) => !ALLERGEN_CATALOG.some((opt) => opt.id === a));
  const hasFoods = prefs.likes.length + prefs.avoid.length > 0;
  // Until the user picks a mode, the catalog shows when nothing is chosen yet (prefs may load
  // after mount) and the summary otherwise. The first tap pins the current mode.
  const [editingChoice, setEditing] = useState<boolean | null>(null);
  const editing = editingChoice ?? !hasFoods;
  const setFood = (entry: string, state: FoodState) => {
    if (editingChoice === null) setEditing(editing);
    onSetFood(entry, state);
  };
  const [allLikes, setAllLikes] = useState(false);
  const [allTips, setAllTips] = useState(false);

  const suggestions = getSupplementSuggestions(prefs, language);
  const dishTips = getDishTips(prefs.likes, language);
  const shownTips = allTips ? dishTips : dishTips.slice(0, TIPS_PREVIEW);
  const customEntries = [...prefs.likes, ...prefs.avoid].filter((e) => !getCatalogFood(e));
  const shownLikes = allLikes ? prefs.likes : prefs.likes.slice(0, LIKES_PREVIEW);
  const hiddenLikes = prefs.likes.length - shownLikes.length;

  const addCustom = (state: 'like' | 'avoid') => {
    const value = custom.trim().slice(0, 40);
    if (!value) return;
    setFood(value, state);
    setCustom('');
  };

  const stateLabel = (state: FoodState) =>
    state === 'like' ? t('me gusta', 'liked') : state === 'avoid' ? t('evito', 'avoided') : t('sin elegir', 'not set');

  /** Summary chip: photo plus name. Tapping it moves the food to its next state. */
  const renderChip = (entry: string) => {
    const state = foodState(prefs, entry);
    const dish = getCatalogFood(entry)?.category === 'dish';
    return (
      <button
        key={entry}
        type="button"
        onClick={() => setFood(entry, nextFoodState(state))}
        aria-label={`${foodLabel(entry, language)}: ${stateLabel(state)}`}
        className={`inline-flex items-center gap-2 min-h-10 pl-1 pr-3.5 rounded-full text-sm font-semibold transition-colors ${
          state === 'like'
            ? 'bg-rosa-soft text-vino hover:brightness-95'
            : 'bg-secondary text-muted-foreground line-through hover:text-foreground'
        }`}
      >
        <span className={`size-8 shrink-0 rounded-full overflow-hidden ${state === 'avoid' ? 'grayscale opacity-60' : ''}`}>
          <FoodPhoto id={entry} dish={dish} />
        </span>
        {foodLabel(entry, language)}
      </button>
    );
  };

  /** Catalog tile shown while editing. */
  const renderTile = (id: string, dish: boolean) => {
    const state = foodState(prefs, id);
    return (
      <button
        key={id}
        type="button"
        onClick={() => setFood(id, nextFoodState(state))}
        aria-label={`${foodLabel(id, language)}: ${stateLabel(state)}`}
        className={`flex items-center gap-2 text-left rounded-2xl p-1.5 pr-2.5 min-h-12 border-2 transition-colors ${
          state === 'like' ? 'border-rosa bg-rosa-soft' : state === 'avoid' ? 'border-destructive/40 bg-secondary' : 'border-transparent bg-secondary hover:border-border'
        }`}
      >
        <span className={`block size-9 shrink-0 rounded-xl overflow-hidden ${state === 'avoid' ? 'grayscale opacity-50' : ''}`}>
          <FoodPhoto id={id} dish={dish} />
        </span>
        <span className={`flex-1 min-w-0 text-sm font-medium text-balance leading-tight ${state === 'avoid' ? 'text-destructive line-through' : state === 'like' ? 'text-vino' : 'text-foreground'}`}>
          {foodLabel(id, language)}
        </span>
        {state !== 'none' && (
          <Icon
            name={state === 'like' ? 'favorite' : 'close'}
            size={14}
            weight={state === 'like' ? 'fill' : 'bold'}
            className={`shrink-0 ${state === 'like' ? 'text-rosa' : 'text-destructive'}`}
          />
        )}
      </button>
    );
  };

  const card = 'bg-card rounded-3xl p-5 sm:p-7 flex flex-col gap-5';

  return (
    <div className="flex flex-col gap-4 sm:gap-6 min-w-0">
      {/* Tastes */}
      <section aria-labelledby="tastes-title" className={card}>
        <div>
          <h3 id="tastes-title" className="text-foreground text-xl font-semibold tracking-tight">{t('Mis gustos', 'My tastes')}</h3>
          <p className="text-muted-foreground text-sm mt-1 text-pretty">
            {t(
              'Toca un alimento una vez si te gusta, dos si lo evitas y una tercera para quitarlo. Se guarda en este dispositivo.',
              'Tap a food once if you like it, twice if you avoid it and a third time to clear it. Saved on this device.'
            )}
          </p>
        </div>

        {hasFoods && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setEditing(!editing)}
              aria-expanded={editing}
              className="inline-flex items-center gap-2 min-h-11 px-5 rounded-full bg-foreground text-background text-sm font-semibold hover:opacity-90 transition-opacity"
            >
              <Icon name={editing ? 'check' : 'edit'} size={16} weight="bold" />
              {editing ? t('Listo', 'Done') : t('Editar', 'Edit')}
            </button>
            <button
              type="button"
              onClick={onClearFoods}
              className="inline-flex items-center min-h-11 px-5 rounded-full bg-secondary hover:bg-accent text-foreground text-sm font-semibold transition-colors"
            >
              {t('Borrar todo', 'Clear all')}
            </button>
          </div>
        )}

        {hasFoods && (
          <dl className="grid grid-cols-2 gap-3" aria-live="polite">
            <div className="rounded-3xl bg-rosa-soft p-4 flex items-center gap-3">
              <Icon name="favorite" size={26} weight="fill" className="text-rosa shrink-0" />
              <div className="min-w-0">
                <dd className="text-3xl font-semibold text-vino tabular-nums leading-none">{prefs.likes.length}</dd>
                <dt className="text-sm text-muted-foreground mt-1">{t('te gustan', 'liked')}</dt>
              </div>
            </div>
            <div className="rounded-3xl bg-secondary p-4 flex items-center gap-3">
              <Icon name="block" size={26} weight="regular" className="text-muted-foreground shrink-0" />
              <div className="min-w-0">
                <dd className="text-3xl font-semibold text-foreground tabular-nums leading-none">{prefs.avoid.length}</dd>
                <dt className="text-sm text-muted-foreground mt-1">{t('evitas', 'avoided')}</dt>
              </div>
            </div>
          </dl>
        )}

        {editing ? (
          <div className="flex flex-col gap-5">
            {FOOD_CATEGORIES.map((cat) => (
              <div key={cat}>
                <h4 className="text-sm font-semibold text-foreground mb-2.5">{FOOD_CATEGORY_LABELS[cat][language]}</h4>
                <div className="grid grid-cols-2 gap-2">
                  {FOOD_CATALOG.filter((f) => f.category === cat).map((f) => renderTile(f.id, cat === 'dish'))}
                </div>
              </div>
            ))}
            <div>
              <label htmlFor="custom-food" className="block text-sm font-semibold text-foreground mb-2.5">
                {t('Otros alimentos o preparaciones', 'Other foods or dishes')}
              </label>
              <input
                id="custom-food"
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addCustom('like')}
                maxLength={40}
                aria-describedby="custom-food-hint"
                className="w-full px-4 min-h-11 bg-secondary rounded-full text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                placeholder={t('Ej: pescado hervido, hígado, coco...', 'E.g. boiled fish, liver, coconut...')}
              />
              <div className="grid grid-cols-2 gap-2 mt-2">
                <button
                  type="button"
                  onClick={() => addCustom('like')}
                  disabled={!custom.trim()}
                  className="min-h-11 rounded-full bg-rosa-soft text-vino text-sm font-semibold disabled:opacity-50"
                >
                  {t('Me gusta', 'I like it')}
                </button>
                <button
                  type="button"
                  onClick={() => addCustom('avoid')}
                  disabled={!custom.trim()}
                  className="min-h-11 rounded-full bg-secondary text-destructive text-sm font-semibold disabled:opacity-50"
                >
                  {t('Lo evito', 'Avoid it')}
                </button>
              </div>
              {customEntries.length > 0 && <div className="flex flex-wrap gap-2 mt-3">{customEntries.map(renderChip)}</div>}
              <p id="custom-food-hint" className="text-sm text-muted-foreground mt-2 text-pretty">
                {t(
                  'Si escribes dos palabras, como "pescado hervido", solo se descartan las recetas que mencionen las dos.',
                  'If you type two words, like "boiled fish", only recipes that mention both are filtered out.'
                )}
              </p>
            </div>
          </div>
        ) : (
          <>
            {prefs.likes.length > 0 && (
              <div className="flex flex-col gap-2.5">
                <h4 className="text-sm font-semibold text-foreground">{t('Te gustan', 'You like')}</h4>
                <div className="flex flex-wrap gap-2">
                  {shownLikes.map(renderChip)}
                  {(hiddenLikes > 0 || allLikes) && prefs.likes.length > LIKES_PREVIEW && (
                    <button
                      type="button"
                      onClick={() => setAllLikes((v) => !v)}
                      aria-expanded={allLikes}
                      className="inline-flex items-center min-h-10 px-4 rounded-full bg-secondary text-sm font-semibold text-foreground hover:bg-accent"
                    >
                      {allLikes ? t('Ver menos', 'Show less') : `+${hiddenLikes} ${t('más', 'more')}`}
                    </button>
                  )}
                </div>
              </div>
            )}
            {prefs.avoid.length > 0 && (
              <div className="flex flex-col gap-2.5">
                <h4 className="text-sm font-semibold text-foreground">{t('Evitas', 'You avoid')}</h4>
                <div className="flex flex-wrap gap-2">{prefs.avoid.map(renderChip)}</div>
              </div>
            )}
          </>
        )}

        <div className="flex flex-col gap-3">
          <button
            type="button"
            onClick={onSeeRecipes}
            className="w-full min-h-14 rounded-full bg-secondary hover:bg-accent text-foreground font-semibold transition-colors inline-flex items-center justify-center gap-2.5"
          >
            <Icon name="menu_book" size={20} weight="regular" />
            {t('Ver recetas con mis gustos', 'See recipes with my tastes')}
          </button>
          <button
            type="button"
            onClick={onGenerate}
            className="w-full min-h-14 rounded-full bg-vino text-card font-semibold hover:opacity-90 transition-opacity inline-flex items-center justify-center gap-2.5"
          >
            <Icon name="sparkle" size={20} weight="bold" />
            {t('Crear recetas con mis gustos', 'Create recipes with my tastes')}
          </button>
        </div>
      </section>

      {/* Allergies & intolerances (hard exclusions) */}
      {onSetAllergy && (
        <section aria-labelledby="allergies-title" className={card}>
          <div>
            <h3 id="allergies-title" className="text-foreground text-xl font-semibold tracking-tight flex items-center gap-2">
              <Icon name="warning" size={20} className="text-destructive shrink-0" />
              {t('Alergias e intolerancias', 'Allergies & intolerances')}
            </h3>
            <p className="text-muted-foreground text-sm mt-1 text-pretty">
              {t(
                'Se excluyen de forma estricta de las recetas del catálogo y del generador con IA.',
                'Strictly excluded from the recipe catalog and the AI generator.'
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {ALLERGEN_CATALOG.map((item) => {
              const active = allergies.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSetAllergy(item.id, !active)}
                  className={`inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-full text-sm font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'bg-destructive/15 border-destructive/40 text-destructive font-semibold'
                      : 'bg-secondary border-transparent text-foreground hover:border-border'
                  }`}
                >
                  <Icon name={active ? 'block' : 'add'} size={15} />
                  {item[language]}
                </button>
              );
            })}
          </div>
          <div className="flex gap-2">
            <input
              aria-label={t('Otra alergia o intolerancia', 'Other allergy or intolerance')}
              value={customAllergy}
              onChange={(e) => setCustomAllergy(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && customAllergy.trim()) {
                  e.preventDefault();
                  onSetAllergy(customAllergy.trim(), true);
                  setCustomAllergy('');
                }
              }}
              maxLength={40}
              className="flex-1 min-w-0 px-4 min-h-11 bg-secondary rounded-full text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder={t('Otra alergia (ej. apio, kiwi, sulfitos...)', 'Other allergy (e.g. celery, kiwi, sulfites...)')}
            />
            <button
              type="button"
              disabled={!customAllergy.trim()}
              onClick={() => {
                if (!customAllergy.trim()) return;
                onSetAllergy(customAllergy.trim(), true);
                setCustomAllergy('');
              }}
              className="min-h-11 px-4 rounded-full bg-secondary text-foreground text-sm font-semibold hover:bg-accent disabled:opacity-50"
            >
              {t('Añadir', 'Add')}
            </button>
          </div>
          {customAllergies.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {customAllergies.map((entry) => (
                <button
                  key={entry}
                  type="button"
                  onClick={() => onSetAllergy(entry, false)}
                  aria-label={t(`Quitar alergia ${entry}`, `Remove allergy ${entry}`)}
                  className="inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-full bg-destructive/15 border border-destructive/40 text-destructive text-sm font-semibold"
                >
                  {entry}
                  <Icon name="close" size={14} weight="bold" />
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Habits */}
      <section aria-labelledby="habits-title" className={card}>
        <div>
          <h3 id="habits-title" className="text-foreground text-xl font-semibold tracking-tight">{t('Tus hábitos', 'Your habits')}</h3>
          <p className="text-muted-foreground text-sm mt-1">{t('Ajustan las sugerencias de vitaminas', 'They tune the vitamin suggestions')}</p>
        </div>
        <Segmented label={t('¿Cuánto sol recibes?', 'How much sun do you get?')} options={SUN_OPTIONS} value={prefs.sun} onChange={onSetSun} language={language} />
        <Segmented label={t('¿Qué tan activa eres?', 'How active are you?')} options={ACTIVITY_OPTIONS} value={prefs.activity} onChange={onSetActivity} language={language} />
      </section>

      {/* Dish upgrades */}
      {dishTips.length > 0 && (
        <section aria-labelledby="dish-tips-title" className={card}>
          <div>
            <h3 id="dish-tips-title" className="text-foreground text-xl font-semibold tracking-tight text-balance">{t('Cómo mejorar tus platos favoritos', 'How to upgrade your favorite dishes')}</h3>
            <p className="text-muted-foreground text-sm mt-1">
              {t('No tienes que dejarlos: se ajusta la porción y la receta.', 'You do not have to give them up: tune the portion and the recipe.')}
            </p>
          </div>
          <ul className="flex flex-col divide-y divide-border">
            {shownTips.map((d) => (
              <li key={d.id} className="flex gap-3 py-4 first:pt-0 last:pb-0">
                <span className="size-12 shrink-0 rounded-xl overflow-hidden">
                  <FoodPhoto id={d.id} dish />
                </span>
                <div className="flex-1 min-w-0 flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-semibold text-foreground">{d.name}</span>
                    <span
                      className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                        d.quality === 'solid' ? 'bg-leaf/10 text-leaf' : d.quality === 'tweak' ? 'bg-blossom-soft text-blossom' : 'bg-destructive/10 text-destructive'
                      }`}
                    >
                      {d.qualityLabel}
                    </span>
                    <InfoTooltip label={t('Por qué', 'Why')}>
                      <p>{d.summary}</p>
                    </InfoTooltip>
                  </div>
                  <p className="text-sm text-foreground text-pretty">
                    <strong className="font-semibold">{t('Porción: ', 'Portion: ')}</strong>
                    {d.portion}
                  </p>
                  <details className="group">
                    <summary className="flex items-center gap-1.5 min-h-11 sm:min-h-10 cursor-pointer list-none [&::-webkit-details-marker]:hidden text-sm font-medium text-foreground">
                      <Icon name="chevron_right" size={16} weight="bold" className="text-muted-foreground transition-transform group-open:rotate-90" />
                      {t(`Cómo mejorarlo (${d.upgrades.length})`, `How to improve it (${d.upgrades.length})`)}
                    </summary>
                    <ul className="list-disc pl-9 pb-1 flex flex-col gap-1.5">
                      {d.upgrades.map((u) => (
                        <li key={u} className="text-sm text-muted-foreground text-pretty">{u}</li>
                      ))}
                    </ul>
                  </details>
                </div>
              </li>
            ))}
          </ul>
          {dishTips.length > TIPS_PREVIEW && (
            <button
              type="button"
              onClick={() => setAllTips((v) => !v)}
              aria-expanded={allTips}
              className="min-h-11 sm:min-h-10 self-start text-sm font-medium text-foreground hover:text-primary underline"
            >
              {allTips
                ? t('Ver menos', 'Show less')
                : t(`Ver más (${dishTips.length - TIPS_PREVIEW})`, `Show more (${dishTips.length - TIPS_PREVIEW})`)}
            </button>
          )}
        </section>
      )}

      {/* Suggestions */}
      <section aria-labelledby="diet-suggestions-title" className={card}>
        <div>
          <h3 id="diet-suggestions-title" className="text-foreground text-xl font-semibold tracking-tight text-balance">{t('Sugerencias para completar tu dieta', 'Ideas to round out your diet')}</h3>
          <p className="text-muted-foreground text-sm mt-1">
            {t('Primero alimentos que sí toleras, después suplementos.', 'Foods you tolerate first, supplements second.')}
          </p>
        </div>
        {suggestions.length === 0 ? (
          <p className="text-sm text-muted-foreground text-pretty">
            {prefs.likes.length < MIN_LIKES_FOR_DIET_GAPS && prefs.sun === null
              ? t(
                  `Marca al menos ${MIN_LIKES_FOR_DIET_GAPS} alimentos que sí comes, los que evitas y cuánto sol te da, y aquí aparecerán las sugerencias.`,
                  `Mark at least ${MIN_LIKES_FOR_DIET_GAPS} foods you eat, the ones you avoid and how much sun you get, and suggestions will show up here.`
                )
              : t('Con lo que marcaste no veo carencias evidentes. Si agregas más alimentos o hábitos, reviso de nuevo.', 'With what you marked I see no obvious gaps. Add more foods or habits and I will check again.')}
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {suggestions.map((s) => (
              <li key={s.id} className="flex flex-col gap-3 py-5 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-semibold text-foreground">{s.nutrient}</span>
                  <span
                    className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                      s.priority === 'high' ? 'bg-destructive/10 text-destructive' : 'bg-blossom-soft text-blossom'
                    }`}
                  >
                    {s.priority === 'high' ? t('Prioridad', 'Priority') : t('A considerar', 'Consider')}
                  </span>
                  <InfoTooltip label={t('Por qué te lo sugerimos', 'Why we suggest it')}>
                    <p>{s.reason}</p>
                  </InfoTooltip>
                </div>
                <p className="text-sm text-foreground text-pretty">{s.target}</p>
                {s.foods.length > 0 && (
                  <div>
                    <p className="text-sm font-semibold text-foreground mb-2">{t('Prueba con', 'Try')}</p>
                    <ul className="grid grid-cols-1 gap-3">
                      {s.foods.map((f) => (
                        <li key={f.id} className="flex items-center gap-2.5 rounded-2xl bg-secondary p-1.5 pr-3 min-h-14">
                          <span className="size-11 shrink-0 rounded-xl overflow-hidden">
                            <FoodPhoto id={f.id} dish={false} />
                          </span>
                          <span className="min-w-0 text-sm leading-tight">
                            <span className="block font-medium text-foreground">{f.name}</span>
                            <span className="block text-muted-foreground">
                              {shortAmount(f.amount)}
                              {shortAmount(f.amount) !== f.amount && (
                                <InfoTooltip label={t('Medida completa', 'Full measure')} className="ml-1">
                                  <p>{f.amount}</p>
                                </InfoTooltip>
                              )}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <details className="group">
                  <summary className="flex items-center gap-1.5 min-h-11 sm:min-h-10 cursor-pointer list-none [&::-webkit-details-marker]:hidden text-sm font-medium text-foreground">
                    <Icon name="chevron_right" size={16} weight="bold" className="text-muted-foreground transition-transform group-open:rotate-90" />
                    {t('Equivalencias y suplemento', 'Equivalents and supplement')}
                  </summary>
                  <div className="pl-6 pb-1 flex flex-col gap-2">
                    {s.replaces && (
                      <p className="text-sm text-muted-foreground text-pretty">
                        <strong className="font-semibold text-foreground">{t('Lo que te daría: ', 'What it would give you: ')}</strong>
                        {s.replaces}
                      </p>
                    )}
                    {s.equivalence && <p className="text-sm text-muted-foreground text-pretty">{s.equivalence}</p>}
                    {s.tip && <p className="text-sm text-muted-foreground text-pretty">{s.tip}</p>}
                    <p className="text-sm text-muted-foreground text-pretty">
                      <strong className="font-semibold text-foreground">{t('Suplemento: ', 'Supplement: ')}</strong>
                      {s.supplement}
                    </p>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
        <p className="text-sm text-muted-foreground text-pretty border-t border-border pt-4">
          {t('Sugerencias generales, no consejo médico.', 'General suggestions, not medical advice.')}
          <InfoTooltip label={t('Aviso y medidas caseras', 'Notice and household measures')} className="ml-1">
            <p>{SUPPLEMENT_DISCLAIMER[language]}</p>
            <p>{MEASURE_GUIDE[language]}</p>
          </InfoTooltip>
        </p>
      </section>
    </div>
  );
};
