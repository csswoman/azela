'use client';

import { useTodayCheckin } from '@/hooks/useTodayCheckin';
import { DailyNutritionTip } from './components/DailyNutritionTip';
import { listPantry } from '@/services/plannerService';

import { useAppStore } from '@/stores/appStore';
import { readNutritionLocal, writeNutritionLocal } from './nutritionLocal';
import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { countryLabel } from '@/lib/nutrition/countryNames';
import { useRecipes, EMPTY_RECIPE_FILTERS, type RecipeSortOption } from '@/hooks/useRecipes';
import { useNutritionAI } from '@/hooks/useNutritionAI';
import { useMealAnalyses, makeThumbnail } from '@/hooks/useMealAnalyses';
import { SavedMealAnalyses } from './components/SavedMealAnalyses';
import { useFoodPreferences } from '@/hooks/useFoodPreferences';
import { entriesToNames, avoidedIn } from '@/lib/nutrition/foodPreferences';
import { toPhaseKey, rankRecipesForPhase, FOOD_FOCUS, normalize } from '@/lib/cycle/phaseSuggestions';
import { FOOD_DATABASE } from '@/data/nutritionFoods';
import { PhaseRecipePicks } from './components/PhaseRecipePicks';
import { useCycleInfo } from '@/hooks/useCycleInfo';
import { useLanguage } from '@/i18n/LanguageContext';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { generateRecipes, suggestedTags, type GenerateResult } from '@/services/recipesService';
import { RecipeCard } from './components/RecipeCard';
import { RecipeDetailModal } from './components/RecipeDetailModal';
import { RecipeForm } from './components/RecipeForm';
import { PlateBuilder } from './components/PlateBuilder';
import { MealAnalysisResult } from './components/MealAnalysisResult';
import { BarcodeScannerModal } from './components/BarcodeScannerModal';
import { MacroWaterCalculator } from './components/MacroWaterCalculator';
import { FoodPreferencesPanel } from './components/FoodPreferencesPanel';
import { SyncNotice } from '@/components/ui/SyncNotice';
import { FoodSyncNotice } from './components/FoodSyncNotice';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { calculateNutritionTargets, buildProteinMealPlan, type MealsPerDay } from '@/lib/nutrition/targets';
import { ProteinMealPlanCard } from './components/ProteinMealPlanCard';
import { ProteinWaterIdeas } from './components/ProteinWaterIdeas';
import { BodyProgress } from './components/BodyProgress';
import { usePMOSMetrics } from '@/hooks/usePMOSMetrics';
import { useBodyProfile } from '@/hooks/useBodyProfile';
import { latestWeight } from '@/lib/body/progress';
import { todayLocal } from '@/features/health/pmos/shared';
import { GardenCorner } from '@/components/ui/Botanical';
import { useGuest } from '@/hooks/useGuest';
import { useOnboardingAnswers, usePmosToolsVisible } from '@/hooks/useOnboardingAnswers';
import { usesHormonalContraception } from '@/features/setup/onboarding';
import { phaseIsUnreliable } from '@/lib/today/dailyPlan';

const TAGS_COLLAPSED = 8;
type ActiveTab = 'plate' | 'calculator' | 'progress' | 'tastes' | 'recipes' | 'analyze';

// Guests can browse recipes and try the calculators; tabs that save data or call the AI are locked.
const GUEST_TABS: ActiveTab[] = ['recipes', 'plate'];

const WhyStats: React.FC<{ items: { value: string; label: string }[] }> = ({ items }) => (
  <ul className="grid grid-cols-2 gap-2">
    {items.map((it) => (
      <li key={it.value} className="rounded-xl bg-card border border-border/60 p-3 flex flex-col gap-0.5">
        <span className="text-lg font-semibold text-primary tabular-nums leading-tight">{it.value}</span>
        <span className="text-sm text-muted-foreground text-pretty">{it.label}</span>
      </li>
    ))}
  </ul>
);
const WhyNote: React.FC<{ icon: string; title: string; children: React.ReactNode }> = ({ icon, title, children }) => (
  <div className="flex gap-3 rounded-xl bg-card border border-border/60 p-3">
    <Icon name={icon} size={18} weight="duotone" className="text-leaf shrink-0 mt-0.5" />
    <div className="min-w-0 flex flex-col gap-0.5">
      <span className="text-sm font-semibold text-foreground">{title}</span>
      <span className="text-sm text-muted-foreground leading-relaxed text-pretty">{children}</span>
    </div>
  </div>
);
function NutritionTodayTip({ lang }: { lang: 'es' | 'en' }) {
  const checkin = useTodayCheckin();
  return <DailyNutritionTip checkin={checkin} lang={lang} />;
}

const NutritionInner: React.FC<{ userId: string | null }> = ({ userId }) => {
  const { language, t } = useLanguage();
  const isEs = language === 'es';
  const foodPrefs = useFoodPreferences();
  const library = useRecipes(foodPrefs.prefs, isEs ? 'es' : 'en');
  const { hideNumbers } = useDisplayPrefs();
  const showPmos = usePmosToolsVisible();
  const { analysis, analyzePlate, analyzeBarcode, analyzeText } = useNutritionAI(hideNumbers, showPmos);
  const savedAnalyses = useMealAnalyses();
  const [analysisSaved, setAnalysisSaved] = useState<boolean | null>(null);
  const [analysisMode, setAnalysisMode] = useState<'photo' | 'barcode' | 'text'>('photo');
  const [mealDescription, setMealDescription] = useState('');
  const [isBarcodeOpen, setIsBarcodeOpen] = useState(false);
  const { cycleInfo } = useCycleInfo();
  const answers = useOnboardingAnswers();
  const phaseReliable = !!cycleInfo && !cycleInfo.paused && !phaseIsUnreliable({ ...cycleInfo, hormonal: usesHormonalContraception(answers) });
  const { isGuest, promptSignup } = useGuest();
  const phaseTagsRef = useRef<HTMLDivElement>(null);

  const [openRecipeId, setOpenRecipeId] = useState<string | null>(null);
  const [showRecipeForm, setShowRecipeForm] = useState(false);
  const [showGenerator, setShowGenerator] = useState(false);
  const [generation, setGeneration] = useState<{ loading: boolean; error: string | null; result: GenerateResult | null }>({
    loading: false,
    error: null,
    result: null,
  });
  const [activeTab, setActiveTab] = useState<ActiveTab>('plate');
  const [infoTab, setInfoTab] = useState<'split' | 'ideas' | 'why'>('split');
  // Deep link such as /nutrition?tab=tastes
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get('tab');
    // ?tab=generate is the old AI tab: it now opens the generator modal over the recipes.
    if (requested === 'generate' || requested === 'pantry') { setActiveTab('recipes'); setShowGenerator(true); }
    else if (requested && ['plate', 'calculator', 'progress', 'tastes', 'recipes', 'analyze'].includes(requested)) setActiveTab(requested as ActiveTab);
  }, []);
  // Guests land on the recipe catalog, the part of this page they can fully use.
  useEffect(() => {
    if (isGuest && !new URLSearchParams(window.location.search).get('tab')) setActiveTab('recipes');
  }, [isGuest]);

  // Weight state for macro & water calculation
  const [userWeightKg, setUserWeightKg] = useState<number>(65);

  useEffect(() => {
    const saved = readNutritionLocal(userId).weightKg;
    if (saved) setUserWeightKg(saved);
  }, [userId]);

  const handleWeightChange = (newWeight: number) => {
    setUserWeightKg(newWeight);
    // Guests can try the calculator, but nothing is stored for them.
    if (!isGuest) writeNutritionLocal(userId, 'weightKg', newWeight);
  };

  // How the day's protein is split: meals per day and time of the first one.
  const [mealsPerDay, setMealsPerDay] = useState<MealsPerDay>(4);
  const [firstMealTime, setFirstMealTime] = useState('08:00');
  useEffect(() => {
    const local = readNutritionLocal(userId);
    if (local.mealsPerDay) setMealsPerDay(local.mealsPerDay);
    if (local.firstMealTime) setFirstMealTime(local.firstMealTime);
    if (local.heightCm) setUserHeightCm(local.heightCm);
  }, [userId]);
  // Optional height: makes protein, water and energy realistic for larger bodies.
  const [userHeightCm, setUserHeightCm] = useState<number | undefined>(undefined);
  const handleHeightChange = (cm: number | undefined) => {
    setUserHeightCm(cm);
    if (isGuest) return;
    if (cm && cm >= 120 && cm <= 220) writeNutritionLocal(userId, 'heightCm', cm);
    else if (!cm) writeNutritionLocal(userId, 'heightCm', null);
  };
  // Weight and height also live in the profile: the latest logged weight and the
  // saved height prefill the calculator, so every device starts from real data.
  const metrics = usePMOSMetrics();
  const body = useBodyProfile();
  const saveBody = body.save;
  const lastLogged = useMemo(() => latestWeight(metrics.entries), [metrics.entries]);
  const prefilled = useRef({ weight: false, height: false });
  useEffect(() => {
    if (isGuest || prefilled.current.weight || metrics.loading) return;
    prefilled.current.weight = true;
    if (lastLogged) setUserWeightKg(lastLogged.value);
  }, [isGuest, metrics.loading, lastLogged]);
  useEffect(() => {
    if (isGuest || prefilled.current.height || body.loading) return;
    prefilled.current.height = true;
    if (body.profile.heightCm) setUserHeightCm(body.profile.heightCm);
  }, [isGuest, body.loading, body.profile.heightCm]);
  // Height is saved to the profile shortly after the user stops typing.
  useEffect(() => {
    if (isGuest || !body.signedIn || body.loading || !prefilled.current.height) return;
    if (!userHeightCm || userHeightCm < 120 || userHeightCm > 220 || userHeightCm === body.profile.heightCm) return;
    const id = setTimeout(() => { saveBody({ heightCm: userHeightCm }); }, 900);
    return () => clearTimeout(id);
  }, [userHeightCm, isGuest, body.signedIn, body.loading, body.profile.heightCm, saveBody]);

  const [weightSaved, setWeightSaved] = useState(false);
  const handleLogWeight = async () => {
    const ok = await metrics.add({ date: todayLocal(), weight_kg: userWeightKg });
    if (!ok) return;
    if (!body.profile.startWeightKg && !lastLogged) await body.save({ startWeightKg: userWeightKg, startDate: todayLocal() });
    setWeightSaved(true);
    setTimeout(() => setWeightSaved(false), 4000);
  };
  const weightBar = !isGuest && body.signedIn && (
    <div className="w-full -mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 px-1 text-sm text-muted-foreground">
      <span className="text-pretty">
        {lastLogged
          ? (isEs
              ? `Último peso guardado: ${lastLogged.value} kg, el ${lastLogged.date.split('-').reverse().join('/')}.`
              : `Last saved weight: ${lastLogged.value} kg, on ${lastLogged.date.split('-').reverse().join('/')}.`)
          : (isEs
              ? 'Aún no has guardado tu peso. El primero que guardes será tu punto de inicio.'
              : 'You have not saved your weight yet. The first one you log will be your starting point.')}
      </span>
      {weightSaved ? (
        <span role="status" className="inline-flex items-center gap-1.5 font-medium text-leaf">
          <Icon name="check" size={16} weight="bold" /> {isEs ? 'Guardado en tu progreso' : 'Saved to your progress'}
        </span>
      ) : (!lastLogged || lastLogged.value !== userWeightKg || lastLogged.date !== todayLocal()) && userWeightKg >= 30 && (
        <button
          type="button"
          onClick={handleLogWeight}
          disabled={metrics.saving}
          className="inline-flex items-center gap-1.5 min-h-10 px-4 rounded-full bg-secondary hover:bg-accent text-foreground font-medium transition-colors disabled:opacity-60"
        >
          <Icon name="floppy_disk" size={16} weight="bold" />
          {metrics.saving ? (isEs ? 'Guardando…' : 'Saving…') : (isEs ? `Guardar ${userWeightKg} kg de hoy` : `Save today's ${userWeightKg} kg`)}
        </button>
      )}
      <button type="button" onClick={() => setActiveTab('progress')} className="min-h-10 font-medium text-foreground underline underline-offset-4 hover:text-primary">
        {isEs ? 'Ver mi progreso' : 'View my progress'}
      </button>
      {metrics.error && <span className="w-full text-destructive">{metrics.error}</span>}
    </div>
  );


  // Meal settings also live in the account so every device splits the protein the same way.
  const prefilledMeals = useRef(false);
  useEffect(() => {
    if (isGuest || prefilledMeals.current || body.loading) return;
    prefilledMeals.current = true;
    if (body.profile.mealsPerDay) setMealsPerDay(body.profile.mealsPerDay);
    if (body.profile.firstMealTime) setFirstMealTime(body.profile.firstMealTime);
  }, [isGuest, body.loading, body.profile.mealsPerDay, body.profile.firstMealTime]);
  const handleMealsPerDayChange = (n: MealsPerDay) => {
    setMealsPerDay(n);
    if (!isGuest) writeNutritionLocal(userId, 'mealsPerDay', n);
    if (!isGuest && body.signedIn) void saveBody({ mealsPerDay: n });
  };
  const firstMealTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleFirstMealTimeChange = (time: string) => {
    setFirstMealTime(time);
    if (!isGuest) writeNutritionLocal(userId, 'firstMealTime', time);
    if (isGuest || !body.signedIn || !/^\d{2}:\d{2}$/.test(time)) return;
    if (firstMealTimer.current) clearTimeout(firstMealTimer.current);
    firstMealTimer.current = setTimeout(() => { void saveBody({ firstMealTime: time }); }, 800);
  };

  // Analyze tab state
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Generate tab state
  const [ingredients, setIngredients] = useState<string[]>([]);
  const [pantry, setPantry] = useState<string[] | null>(null);
  const [pantryError, setPantryError] = useState(false);

  useEffect(() => {
    if (!showGenerator || isGuest || !userId) return;
    let active = true;
    setPantry(null);
    setPantryError(false);
    listPantry().then((items) => {
      if (active) setPantry(items.map((item) => item.name));
    }).catch(() => { if (active) setPantryError(true); });
    return () => { active = false; };
  }, [showGenerator, isGuest, userId]);

  const loadPantry = useCallback((items: string[]) => {
    setIngredients((current) => {
      const unique = new Map(current.map((name) => [name.toLowerCase(), name]));
      for (const name of items) if (!unique.has(name.toLowerCase())) unique.set(name.toLowerCase(), name);
      return [...unique.values()];
    });
  }, []);

  const pantryAutoload = useRef(false);
  useEffect(() => {
    if (!showGenerator || !pantry || pantryAutoload.current) return;
    if (new URLSearchParams(window.location.search).get('tab') !== 'pantry') return;
    pantryAutoload.current = true;
    loadPantry(pantry);
  }, [showGenerator, pantry, loadPantry]);
  const [ingredientInput, setIngredientInput] = useState('');
  const [dietaryPrefs, setDietaryPrefs] = useState<string[]>([]);

  const phase = cycleInfo?.phase ?? 'Follicular';
  const phaseNameEs = ({ Menstrual: 'Menstrual', Follicular: 'Folicular', Ovulation: 'Ovulación', Luteal: 'Lútea' } as Record<string, string>)[phase] || phase;
  const phaseDisplay = isEs ? phaseNameEs : phase;
  const { likes, avoid } = foodPrefs.prefs;

  const openRecipe = library.recipes.find((r) => r.id === openRecipeId) ?? null;

  // Recipes ranked for the current phase, skipping foods the user avoids.
  const phaseKey = toPhaseKey(phase);
  const phaseFocus = FOOD_FOCUS[phaseKey];
  const phasePicks = useMemo(
    () => phaseReliable ? rankRecipesForPhase(library.recipes.filter((r) => avoidedIn(r, avoid).length === 0), phaseKey, isEs ? 'es' : 'en', 6) : [],
    [library.recipes, avoid, phaseKey, isEs, phaseReliable]
  );
  const filtersActive = library.filters.favoritesOnly || library.filters.mineOnly || library.filters.skipAvoided
    || library.filters.withLiked || library.filters.tags.length > 0 || !!library.filters.text || !!library.filters.category;
  const suggestions = suggestedTags(language);
  const nutritionTargets = useMemo(
    () => calculateNutritionTargets(userWeightKg, userHeightCm),
    [userWeightKg, userHeightCm]
  );
  const mealPlan = useMemo(
    () => buildProteinMealPlan(nutritionTargets, mealsPerDay, firstMealTime),
    [nutritionTargets, mealsPerDay, firstMealTime]
  );
  const ideasCard = <ProteinWaterIdeas targets={nutritionTargets} plan={mealPlan} hideNumbers={hideNumbers} recipes={library.recipes} onOpenRecipe={(r) => setOpenRecipeId(r.id)} />;
  const mealPlanCard = (
    <ProteinMealPlanCard
      plan={mealPlan}
      firstMealTime={firstMealTime}
      onMealsPerDayChange={handleMealsPerDayChange}
      onFirstMealTimeChange={handleFirstMealTimeChange}
      hideNumbers={hideNumbers}
    />
  );
  const [showAllTags, setShowAllTags] = useState(false);
  const RECIPES_PER_PAGE = 12;
  const [recipePage, setRecipePage] = useState(1);
  useEffect(() => setRecipePage(1), [library.filters]);
  const recipePages = Math.max(1, Math.ceil(library.filtered.length / RECIPES_PER_PAGE));
  const currentRecipePage = Math.min(recipePage, recipePages);
  const pagedRecipes = library.filtered.slice((currentRecipePage - 1) * RECIPES_PER_PAGE, currentRecipePage * RECIPES_PER_PAGE);
  // Show the most used tags; selected ones always stay visible.
  const visibleTags = showAllTags
    ? library.tagOptions
    : library.tagOptions.filter((t, i) => i < TAGS_COLLAPSED || library.filters.tags.includes(t.key));

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAnalysisSaved(null);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const base64 = ev.target?.result as string;
      setPreviewImage(base64);
    };
    reader.readAsDataURL(file);
  };

  // Every analysis is saved with a small thumbnail so it shows up in the history below.
  const handleAnalyze = async () => {
    if (!previewImage) return;
    setAnalysisSaved(null);
    const [outcome, thumbnail] = await Promise.all([analyzePlate(previewImage, language), makeThumbnail(previewImage)]);
    if (!outcome || isGuest || !savedAnalyses.available) return;
    setAnalysisSaved(await savedAnalyses.save({ thumbnail, ...outcome }));
  };

  const handleTextAnalyze = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!mealDescription.trim() || analysis.loading) return;
    setAnalysisSaved(null);
    const outcome = await analyzeText(mealDescription.trim(), language);
    if (!outcome || isGuest || !savedAnalyses.available) return;
    setAnalysisSaved(await savedAnalyses.save({ thumbnail: null, ...outcome }));
  };

  const handleBarcodeDetected = async (code: string) => {
    setAnalysisSaved(null);
    const outcome = await analyzeBarcode(code, language);
    if (!outcome || isGuest || !savedAnalyses.available) return;
    setAnalysisSaved(await savedAnalyses.save({ thumbnail: null, ...outcome }));
  };

  const addIngredient = (value = ingredientInput) => {
    const trimmed = value.trim();
    if (trimmed && !ingredients.includes(trimmed)) {
      setIngredients([...ingredients, trimmed]);
      setIngredientInput('');
    }
  };
  // Phase foods to add with one tap, skipping what is already added or avoided.
  const avoidedNames = entriesToNames(avoid, language).map((n) => n.toLowerCase());
  // Photo from the plate catalog: a catalog food whose Spanish name has a word starting with the stem or label.
  const ideaImage = (stem: string, labelEs: string) => {
    const keys = [normalize(stem), normalize(labelEs)];
    return FOOD_DATABASE.find((fd) => fd.imageUrl && keys.some((k) => (' ' + normalize(fd.name)).includes(' ' + k)))?.imageUrl;
  };
  const ideaSeen = new Set<string>();
  const ingredientIdeas = (phaseReliable ? phaseFocus.foods : [])
    .map((fd) => ({ name: fd.label[language === 'en' ? 'en' : 'es'], img: ideaImage(fd.stem, fd.label.es) }))
    .filter(({ name }) => !ideaSeen.has(name) && ideaSeen.add(name))
    .filter(({ name }) => !ingredients.includes(name) && !avoidedNames.includes(name.toLowerCase()))
    .slice(0, 8);

  const removeIngredient = (ing: string) => {
    setIngredients(ingredients.filter((i) => i !== ing));
  };

  const toggleDietary = (pref: string) => {
    setDietaryPrefs((prev) =>
      prev.includes(pref) ? prev.filter((p) => p !== pref) : [...prev, pref]
    );
  };

  const handleGenerate = async () => {
    if (ingredients.length === 0 && likes.length === 0) return;
    setGeneration({ loading: true, error: null, result: null });
    try {
      const result = await generateRecipes({
        ingredients: ingredients.length > 0 ? ingredients.slice(0, 20) : entriesToNames(likes, language).slice(0, 20),
        phase: phaseReliable ? phase : '',
        dietary: dietaryPrefs,
        language,
        proteinPerMeal: hideNumbers ? undefined : mealPlan.perMealRange,
        likes: entriesToNames(likes, language),
        avoid: entriesToNames(avoid, language),
        pmos: showPmos,
      });
      setGeneration({ loading: false, error: null, result });
      await library.refresh();
    } catch (err: any) {
      setGeneration({ loading: false, error: err.message || 'Failed to generate recipes', result: null });
    }
  };

  const allTabs: { id: ActiveTab; label: string; icon: string }[] = [
    { id: 'plate', label: isEs ? 'Metas y plato' : 'Targets & plate', icon: 'bowl_food' },
    { id: 'progress', label: isEs ? 'Mi progreso' : 'My progress', icon: 'insights' },
    { id: 'tastes', label: isEs ? 'Mis gustos' : 'My Tastes', icon: 'favorite' },
    { id: 'recipes', label: isEs ? 'Recetas' : 'Recipes', icon: 'restaurant' },
    { id: 'analyze', label: isEs ? 'Analizar plato' : 'Analyze plate', icon: 'photo_camera' },
  ];
  // The weight-based targets tab is all numbers: it is not shown in no-numbers mode.
  const visibleTabs = hideNumbers ? allTabs.filter((tab) => tab.id !== 'progress') : allTabs;
  // Guests see what they can open first; the locked tabs stay visible so they know they exist.
  const tabs = isGuest
    ? [...visibleTabs].sort((a, b) => Number(!GUEST_TABS.includes(a.id)) - Number(!GUEST_TABS.includes(b.id))
        || GUEST_TABS.indexOf(a.id) - GUEST_TABS.indexOf(b.id))
    : visibleTabs;
  const isLocked = (tab: ActiveTab) => isGuest && !GUEST_TABS.includes(tab);
  const shownTab: ActiveTab = isLocked(activeTab)
    ? 'recipes'
    : hideNumbers && (activeTab === 'calculator' || activeTab === 'progress') ? 'plate' : activeTab;

  const L = (es: string, en: string) => (isEs ? es : en);
  const heroText = hideNumbers
    ? 'Diseña tus platos, explora recetas antiinflamatorias y cuida tu energía y tu glucosa.'
    : 'Calcula tu proteína y tu agua, diseña tus platos en gramos y explora recetas antiinflamatorias para cuidar tu músculo, tu energía y tu glucosa.';
  return (
    <div className="flex-1 overflow-y-auto h-full relative scrollbar-hide">
      <div className="flex flex-col items-center w-full max-w-page mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-8 gap-4 sm:gap-8 pb-32">

        {/* Hero */}
        <section className="w-full rounded-2xl sm:rounded-3xl overflow-hidden relative garden-wash wash-sun border border-border shadow-sm">
          <GardenCorner variant="sun" className="size-28 md:size-52 opacity-75" />
          <div data-phase={phaseKey} className="flex flex-col gap-3 items-start justify-center px-4 py-4 sm:px-6 sm:py-6 md:px-10 md:py-8 relative z-20">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 max-w-3xl">
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-semibold leading-tight tracking-tight text-foreground text-balance">
              {isEs ? 'Nutrición para tu ciclo' : 'Nutrition for your cycle'}
            </h1>
              <p className="inline-flex items-center gap-2 px-3.5 min-h-8 rounded-full bg-phase-soft text-phase text-sm font-medium">
              <Icon name="drop" size={16} weight="bold" />
              {cycleInfo?.paused
                ? (isEs ? 'Modo embarazo' : 'Pregnancy mode')
                : !phaseReliable ? (isEs ? 'Fase sin determinar' : 'Phase undetermined') : isEs
                  ? `Fase ${phaseDisplay.toLowerCase()}${cycleInfo ? `, día ${cycleInfo.cycleDay}` : ''}`
                  : `${phase} phase${cycleInfo ? `, day ${cycleInfo.cycleDay}` : ''}`}
            </p>
              <span className="sm:hidden"><InfoTooltip label={isEs ? 'Qué puedes hacer aquí' : 'What you can do here'}>{heroText}</InfoTooltip></span>
            </div>
            <p className="hidden sm:block text-muted-foreground text-base leading-relaxed max-w-prose text-pretty">{heroText}</p>
            {isGuest && (
              <p className="inline-flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
                <span className="inline-flex items-center gap-1.5"><Icon name="visibility" size={16} />{t.guestPreviewTitle}.</span>
                <button type="button" onClick={promptSignup} className="min-h-8 font-bold text-primary hover:underline underline-offset-4">{t.createAccount}</button>
              </p>
            )}
          </div>
        </section>


        {/* Tab Switcher */}
        <div role="tablist" aria-label={isEs ? 'Secciones de nutrición' : 'Nutrition sections'} className="w-full flex gap-1 bg-card p-1.5 rounded-2xl border border-border shadow-sm overflow-x-auto scrollbar-hide sm:flex-wrap sm:overflow-visible">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              role="tab"
              id={`nutrition-tab-${tab.id}`}
              aria-selected={shownTab === tab.id}
              aria-controls={`nutrition-panel-${tab.id}`}
              onClick={(e) => {
                // Scroll only the tab strip: scrollIntoView also shifts overflow-hidden ancestors (the app shell/sidebar).
                const btn = e.currentTarget, strip = btn.parentElement;
                if (strip) strip.scrollTo({ left: btn.offsetLeft - (strip.clientWidth - btn.offsetWidth) / 2, behavior: 'smooth' });
                if (isLocked(tab.id)) promptSignup();
                else setActiveTab(tab.id);
              }}
              aria-disabled={isLocked(tab.id) || undefined}
              className={`flex-none sm:flex-auto min-h-11 flex items-center justify-center gap-2 px-3.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap ${
                shownTab === tab.id
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground hover:bg-card'
              }`}
            >
              <Icon name={tab.icon} size={18} weight={shownTab === tab.id ? 'bold' : 'duotone'} />
              <span>{tab.label}</span>
              {isLocked(tab.id) && <Icon name="lock" size={14} className="opacity-70" />}
            </button>
          ))}
        </div>

        {/* === TAB 1: TARGETS, PLATE BUILDER & FOODS === */}
        {shownTab === 'plate' && (
          <section role="tabpanel" id="nutrition-panel-plate" aria-labelledby="nutrition-tab-plate" tabIndex={0} className="w-full flex flex-col gap-4 sm:gap-6">
            {/* With numbers hidden there are no targets, so only the meal split is shown. */}
            {!isGuest && <NutritionTodayTip lang={language} />}
            {hideNumbers ? mealPlanCard : (
              <>
                <MacroWaterCalculator
                  weightKg={userWeightKg}
                  onWeightChange={handleWeightChange}
                  heightCm={userHeightCm}
                  onHeightChange={handleHeightChange}
                  compact={false}
                />
                {weightBar}
              </>
            )}
            <PlateBuilder
              weightKg={userWeightKg}
              heightCm={userHeightCm}
              mealPlan={mealPlan}
              language={language}
              suggestedRecipes={phasePicks.map((m) => m.recipe)}
              onOpenRecipe={(r) => setOpenRecipeId(r.id)}
              onSaveAsRecipe={isGuest ? undefined : async (recipe) => {
                await library.addCustom(recipe);
              }}
            />
            {hideNumbers ? ideasCard : (
              <div className="flex flex-col gap-4 sm:gap-6">
                <div role="tablist" aria-label={isEs ? 'Más sobre tus metas' : 'More about your targets'} className="flex gap-1 bg-secondary/80 p-1 rounded-full border border-border w-full sm:w-fit overflow-x-auto scrollbar-hide">
                  {([
                    { id: 'split', label: isEs ? 'Reparto diario' : 'Daily split', icon: 'schedule' },
                    { id: 'ideas', label: isEs ? 'Ideas' : 'Ideas', icon: 'lightbulb' },
                    { id: 'why', label: isEs ? 'Por qué estas metas' : 'Why these targets', icon: 'info' },
                  ] as { id: typeof infoTab; label: string; icon: string }[]).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={infoTab === t.id}
                      onClick={() => setInfoTab(t.id)}
                      className={`flex-1 sm:flex-none justify-center whitespace-nowrap min-h-11 sm:min-h-10 px-4 rounded-full text-sm font-medium inline-flex items-center gap-1.5 transition-colors ${
                        infoTab === t.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <Icon name={t.icon} size={16} weight={infoTab === t.id ? 'bold' : 'duotone'} />
                      {t.label}
                    </button>
                  ))}
                </div>
                {infoTab === 'split' && mealPlanCard}
                {infoTab === 'ideas' && ideasCard}
                {infoTab === 'why' && (

            <section aria-labelledby="targets-why" className="bg-card rounded-2xl sm:rounded-3xl border border-border p-4 sm:p-6 shadow-sm flex flex-col gap-3">
              <h3 id="targets-why" className="text-foreground text-lg sm:text-xl font-semibold text-balance">
                {isEs ? 'Por qué estas metas' : 'Why these targets'}
              </h3>
              <div className="flex flex-col gap-2">
                {[
                  {
                    icon: 'barbell',
                    title: isEs ? 'Proteína: 1.6 a 2.2 g por kg' : 'Protein: 1.6 to 2.2 g per kg',
                    answer: nutritionTargets.usesAdjustedWeight
                      ? (isEs
                          ? `Para ${userWeightKg} kg y ${nutritionTargets.heightCm} cm son ${nutritionTargets.proteinRange[0]} a ${nutritionTargets.proteinRange[1]} g al día, calculados sobre ${nutritionTargets.proteinReferenceKg} kg.`
                          : `For ${userWeightKg} kg and ${nutritionTargets.heightCm} cm, that is ${nutritionTargets.proteinRange[0]} to ${nutritionTargets.proteinRange[1]} g per day, calculated on ${nutritionTargets.proteinReferenceKg} kg.`)
                      : (isEs
                          ? `Para ${userWeightKg} kg son ${nutritionTargets.proteinRange[0]} a ${nutritionTargets.proteinRange[1]} g al día.`
                          : `For ${userWeightKg} kg, that is ${nutritionTargets.proteinRange[0]} to ${nutritionTargets.proteinRange[1]} g per day.`),
                    body: (
                      <div className="flex flex-col gap-3">
                        <p>{L('El músculo es el principal lugar donde tu cuerpo usa la glucosa, así que cuidarlo ayuda ', 'Muscle is where your body uses most of its glucose, so protecting it helps ')}{showPmos ? L('con la resistencia a la insulina del PMOS.', 'with PMOS insulin resistance.') : L('a mantener estable tu glucosa.', 'keep blood sugar steady.')}</p>
                        <WhyStats items={[
                          { value: '1.8 – 2.2 g/kg', label: L('Repara el músculo.', 'Repairs muscle.') },
                          { value: '20 – 30%', label: L('de las calorías de la proteína se queman al digerirla.', 'of protein calories are burned during digestion.') },
                        ]} />
                        <WhyNote icon="warning" title={L('Si comes menos de lo que gastas', 'If you eat less than you burn')}>
                          {L('Sin suficiente proteína, el cuerpo tiende a usar aminoácidos del músculo.', 'Without enough protein, your body tends to draw amino acids from muscle.')}
                        </WhyNote>
                        <WhyNote icon="info" title={L('Con más peso', 'At higher body weight')}>
                          {L('Multiplicar por cada kilo da metas difíciles y que tu cuerpo no necesita, porque el tejido graso usa muy poca proteína. Con tu estatura calculamos sobre el peso de un IMC de 25, sin bajar de unos 0.9 a 1 g por kilo de tu peso actual, que protege el músculo al bajar de peso.', 'Multiplying by every kilo gives targets that are hard to reach and unnecessary, since fat tissue needs very little protein. With your height we calculate on the weight at a BMI of 25, never below about 0.9 to 1 g per kg of current weight, which protects muscle while losing weight.')}
                        </WhyNote>
                      </div>
                    ),
                  },
                  {
                    icon: 'drop',
                    title: isEs ? 'Agua: 35 a 40 ml por kg' : 'Water: 35 to 40 ml per kg',
                    answer: nutritionTargets.usesAdjustedWeight
                      ? (isEs
                          ? `Para ti son unos ${nutritionTargets.waterLiters} litros al día, calculados sobre ${nutritionTargets.adjustedWeightKg} kg.`
                          : `For you, that is about ${nutritionTargets.waterLiters} liters per day, calculated on ${nutritionTargets.adjustedWeightKg} kg.`)
                      : (isEs
                          ? `Para ${userWeightKg} kg son unos ${nutritionTargets.waterLiters} litros al día.`
                          : `For ${userWeightKg} kg, that is about ${nutritionTargets.waterLiters} liters per day.`),
                    body: (
                      <div className="flex flex-col gap-3">
                        <WhyStats items={[
                          { value: L('Más de 75%', 'Over 75%'), label: L('del músculo magro es agua.', 'of lean muscle is water.') },
                          { value: L('Hasta −15%', 'Up to −15%'), label: L('de fuerza con solo 2% de deshidratación, y se frena la quema de grasa.', 'strength with just 2% dehydration, and fat burning slows.') },
                        ]} />
                        <WhyNote icon="info" title={L('Peso ajustado', 'Adjusted weight')}>
                          {L('Un cuerpo más grande necesita más agua, pero el tejido graso tiene menos que el músculo. Con tu estatura usamos el peso de referencia más 40% de la diferencia.', 'A larger body needs more water, but fat tissue holds less than muscle. With your height we use the reference weight plus 40% of the difference.')}
                        </WhyNote>
                        <WhyNote icon="restaurant" title={L('Una quinta parte viene en la comida', 'One fifth comes with food')}>
                          {L('Sopas, frutas y verduras también cuentan.', 'Soups, fruit and vegetables count too.')}
                        </WhyNote>
                      </div>
                    ),
                  },
                  {
                    icon: 'flame',
                    title: isEs ? 'Comer suficiente' : 'Eating enough',
                    answer: isEs ? 'La energía de referencia es una estimación, no un objetivo.' : 'Reference energy is an estimate, not a strict rule.',
                    body: (
                      <div className="flex flex-col gap-3">
                        <p>{L('Comer muy por debajo de lo que gastas puede alterar:', 'Eating well below what you burn can disrupt:')}</p>
                        <ul className="grid grid-cols-3 gap-2">
                          {[
                            { icon: 'favorite', label: L('Ovulación', 'Ovulation') },
                            { icon: 'bedtime', label: L('Sueño', 'Sleep') },
                            { icon: 'flame', label: L('Tiroides', 'Thyroid') },
                          ].map((x) => (
                            <li key={x.label} className="rounded-xl bg-card border border-border/60 p-3 flex flex-col items-center gap-1 text-center">
                              <Icon name={x.icon} size={20} weight="duotone" className="text-leaf" />
                              <span className="text-sm font-medium text-foreground">{x.label}</span>
                            </li>
                          ))}
                        </ul>
                        <p>{L('Reparte la proteína en tus comidas y deja que el hambre y la energía guíen las porciones.', 'Spread your protein across meals and let hunger and energy guide your portions.')}</p>
                      </div>
                    ),
                  },
                  {
                    icon: 'bowl_food',
                    title: isEs ? 'Cómo repartirla en cada plato' : 'How to distribute it per meal',
                    answer: isEs
                      ? `Para ${userWeightKg} kg, unos ${mealPlan.perMealRange[0]} a ${mealPlan.perMealRange[1]} g en cada una de ${mealPlan.mealsPerDay} comidas, cada ${mealPlan.spacingHours} horas.`
                      : `For ${userWeightKg} kg, about ${mealPlan.perMealRange[0]} to ${mealPlan.perMealRange[1]} g across each of ${mealPlan.mealsPerDay} meals, every ${mealPlan.spacingHours} hours.`,
                    body: (
                      <div className="flex flex-col gap-3">
                        <WhyStats items={[
                          { value: '0.4 – 0.55 g/kg', label: L('por comida activan por completo la síntesis de músculo.', 'per meal fully trigger muscle protein synthesis.') },
                          { value: L('3 o 4 comidas', '3 or 4 meals'), label: L('rinden más que juntarla en una.', 'work better than eating it all at once.') },
                        ]} />
                        <WhyNote icon="check_circle" title={L('Lo que sobra no se desperdicia', 'Nothing is wasted')}>
                          {L('Se usa como energía o en otros tejidos.', 'It is used for energy or other tissues.')}
                        </WhyNote>
                        <WhyNote icon="restaurant" title={L('Qué elegir', 'What to choose')}>
                          {L('Fuentes completas como pechuga, salmón, huevos, ternera magra o tofu, con carbohidratos complejos y fibra que te sacie.', 'Complete sources like chicken breast, salmon, eggs, lean beef or tofu, with complex carbs and satiating fiber.')}
                        </WhyNote>
                      </div>
                    ),
                  },
                ].map((item, idx) => (
                  <details key={item.title} open={idx === 0} className="group rounded-2xl bg-secondary/50 px-3 sm:px-4">
                    <summary className="flex items-center gap-3 min-h-16 py-3 cursor-pointer list-none [&::-webkit-details-marker]:hidden rounded-xl focus-visible:outline-2 focus-visible:outline-primary">
                      <span className="size-10 shrink-0 rounded-full bg-card border border-border/60 inline-flex items-center justify-center">
                        <Icon name={item.icon} size={20} weight="duotone" className="text-leaf" />
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-base font-semibold text-foreground text-balance">{item.title}</span>
                        <span className="block text-sm text-muted-foreground text-pretty">{item.answer}</span>
                      </span>
                      <Icon name="chevron_right" size={18} weight="bold" className="text-muted-foreground shrink-0 transition-transform group-open:rotate-90" />
                    </summary>
                    <div className="border-t border-border/60 pt-3 pb-4 text-sm text-muted-foreground leading-relaxed text-pretty">{item.body}</div>
                  </details>
                ))}
              </div>
              <p className="text-sm text-muted-foreground pt-2 text-pretty">
                {isEs
                  ? 'Basado en las guías de la Sociedad Internacional de Nutrición Deportiva (ISSN) y de McMaster University.'
                  : 'Based on guidelines from the International Society of Sports Nutrition (ISSN) and McMaster University.'}
              </p>
            </section>
                )}
              </div>
            )}
          </section>
        )}

        {/* === BODY PROGRESS TAB === */}
        {shownTab === 'progress' && (
          <section role="tabpanel" id="nutrition-panel-progress" aria-labelledby="nutrition-tab-progress" tabIndex={0} className="w-full">
            <SyncNotice name="body_profile" language={language} />
            <BodyProgress
              entries={metrics.entries}
              loading={metrics.loading}
              saving={metrics.saving}
              error={metrics.error}
              add={metrics.add}
              remove={metrics.remove}
              profile={body.profile}
              saveProfile={body.save}
              profileAvailable={body.available}
            />
          </section>
        )}

        {/* === MY TASTES TAB === */}
        {shownTab === 'tastes' && (
          <div role="tabpanel" id="nutrition-panel-tastes" aria-labelledby="nutrition-tab-tastes" className="w-full">
          <FoodSyncNotice language={language} unsynced={foodPrefs.unsynced} conflict={foodPrefs.conflict} onResolve={foodPrefs.resolveConflict} />
          <FoodPreferencesPanel
            prefs={foodPrefs.prefs}
            language={language}
            onSetFood={foodPrefs.setFood}
            onSetSun={foodPrefs.setSun}
            onSetActivity={foodPrefs.setActivity}
            onClearFoods={foodPrefs.clearFoods}
            onSeeRecipes={() => {
              library.setFilters({
                ...EMPTY_RECIPE_FILTERS,
                skipAvoided: avoid.length > 0,
                withLiked: likes.length > 0,
              });
              setActiveTab('recipes');
            }}
            onGenerate={() => { setActiveTab('recipes'); setShowGenerator(true); }}
          />
          </div>
        )}

        {/* === RECIPES TAB === */}
        {shownTab === 'recipes' && (
          <section role="tabpanel" id="nutrition-panel-recipes" aria-labelledby="nutrition-tab-recipes" tabIndex={0} className="w-full flex flex-col gap-4 sm:gap-6">
            <div className="bg-card rounded-2xl sm:rounded-3xl p-3 sm:p-5 border border-border shadow-sm flex flex-col gap-2.5 sm:gap-3.5">
              {/* Row 1: Search bar and action buttons */}
              <div className="flex gap-2 items-center">
                <div className="relative flex-1 min-w-0">
                  <span className="material-symbols-outlined absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none text-lg sm:text-xl">search</span>
                  <input
                    value={library.filters.text}
                    onChange={(e) => library.setFilters({ ...library.filters, text: e.target.value })}
                    className="w-full pl-8 sm:pl-10 pr-7 sm:pr-8 min-h-9 sm:min-h-10 bg-background border border-border rounded-xl text-xs sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary shadow-inner"
                    aria-label={isEs ? 'Buscar recetas o ingredientes' : 'Search recipes or ingredients'}
                    placeholder={isEs ? 'Buscar recetas o ingredientes...' : 'Search recipes or ingredients...'}
                  />
                  {library.filters.text && (
                    <button
                      type="button"
                      onClick={() => library.setFilters({ ...library.filters, text: '' })}
                      aria-label={isEs ? 'Borrar búsqueda' : 'Clear search'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5"
                    >
                      <Icon name="close" size={14} />
                    </button>
                  )}
                </div>

                {/* Sort dropdown on desktop / tablet (hidden on mobile row 1, moved to clean row below) */}
                <div className="relative shrink-0 hidden sm:block w-48">
                  <select
                    value={library.filters.sortBy}
                    onChange={(e) => library.setFilters({ ...library.filters, sortBy: e.target.value as RecipeSortOption })}
                    aria-label={isEs ? 'Ordenar recetas' : 'Sort recipes'}
                    className="w-full appearance-none pl-3 pr-7 min-h-10 bg-background border border-border rounded-xl text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer truncate"
                  >
                    <option value="recommended">{isEs ? 'Para ti (Favoritos y gustos)' : 'Recommended (Favorites & tastes)'}</option>
                    <option value="protein">{isEs ? '+ Proteína' : 'Most protein'}</option>
                    <option value="time">{isEs ? '+ Rápidas' : 'Quickest'}</option>
                    <option value="calories">{isEs ? '- Calorías' : 'Lowest kcal'}</option>
                    <option value="alphabetical">{isEs ? 'A - Z' : 'A - Z'}</option>
                  </select>
                  <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none text-[18px]">expand_more</span>
                </div>

                <button
                  onClick={() => (isGuest ? promptSignup() : setShowGenerator(true))}
                  className="relative shrink-0 bg-secondary hover:bg-accent text-foreground font-semibold text-xs sm:text-sm px-2.5 sm:px-3.5 min-h-9 sm:min-h-10 rounded-xl border border-border transition-colors flex items-center justify-center gap-1.5"
                  title={isEs ? 'Crear receta personalizada con IA' : 'Generate with AI'}
                >
                  <span className="material-symbols-outlined text-primary text-[17px]" aria-hidden="true">auto_awesome</span>
                  <span className="max-sm:hidden">{isEs ? 'Generar con IA' : 'Generate with AI'}</span>
                  {isGuest && <span className="material-symbols-outlined text-[13px] opacity-70" aria-hidden="true">lock</span>}
                </button>

                {!isGuest && (
                  <button
                    onClick={() => setShowRecipeForm(true)}
                    className="shrink-0 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold px-2.5 sm:px-3.5 min-h-9 sm:min-h-10 rounded-xl transition-all flex items-center justify-center gap-1"
                    title={isEs ? 'Nueva receta' : 'New recipe'}
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add</span>
                    <span className="max-sm:hidden text-xs sm:text-sm">{isEs ? 'Nueva' : 'New'}</span>
                  </button>
                )}
              </div>

              {/* Row 1b (Mobile only): Clean Sort dropdown with full breathing room */}
              <div className="relative sm:hidden w-full">
                <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none text-base">sort</span>
                <select
                  value={library.filters.sortBy}
                  onChange={(e) => library.setFilters({ ...library.filters, sortBy: e.target.value as RecipeSortOption })}
                  aria-label={isEs ? 'Ordenar recetas' : 'Sort recipes'}
                  className="w-full appearance-none pl-8 pr-7 min-h-9 bg-background border border-border rounded-xl text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer truncate"
                >
                  <option value="recommended">{isEs ? 'Para ti (Favoritos y gustos)' : 'Recommended (Favorites & tastes)'}</option>
                  <option value="protein">{isEs ? '+ Proteína' : 'Most protein'}</option>
                  <option value="time">{isEs ? '+ Rápidas' : 'Quickest'}</option>
                  <option value="calories">{isEs ? '- Calorías' : 'Lowest kcal'}</option>
                  <option value="alphabetical">{isEs ? 'A - Z' : 'A - Z'}</option>
                </select>
                <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none text-base">expand_more</span>
              </div>

              {library.countryOptions.length > 0 && (
                <select
                  value={library.filters.country ?? ''}
                  onChange={(e) => library.setFilters({ ...library.filters, country: e.target.value || undefined })}
                  aria-label={isEs ? 'Filtrar por país' : 'Filter by country'}
                  className="w-full sm:w-auto min-h-9 px-3 bg-background border border-border rounded-xl text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
                >
                  <option value="">{isEs ? 'Todos los países' : 'All countries'}</option>
                  {library.countryOptions.map((c) => (
                    <option key={c} value={c}>{countryLabel(c, isEs ? 'es' : 'en')}</option>
                  ))}
                </select>
              )}
              {/* Row 2: Moment of day (Meal Category) segmented pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide -mx-1 px-1 py-0.5">
                {[
                  { id: '', label: isEs ? 'Todas' : 'All', icon: 'restaurant_menu' },
                  { id: 'desayuno', label: isEs ? 'Desayunos' : 'Breakfast', icon: 'bakery_dining' },
                  { id: 'almuerzo', label: isEs ? 'Almuerzos' : 'Lunch', icon: 'skillet' },
                  { id: 'cena', label: isEs ? 'Cenas' : 'Dinner', icon: 'dinner_dining' },
                  { id: 'snack', label: isEs ? 'Snacks' : 'Snacks', icon: 'local_cafe' },
                  { id: 'postre', label: isEs ? 'Postres' : 'Desserts', icon: 'icecream' },
                ].map((cat) => {
                  const active = (library.filters.category || '') === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => library.setFilters({ ...library.filters, category: cat.id || undefined })}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1 px-2.5 min-h-7 sm:min-h-8 shrink-0 whitespace-nowrap rounded-lg text-xs font-semibold transition-all ${
                        active
                          ? 'bg-primary text-primary-foreground shadow-xs'
                          : 'bg-secondary/60 text-muted-foreground hover:bg-secondary hover:text-foreground'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[14px]">{cat.icon}</span>
                      {cat.label}
                    </button>
                  );
                })}
              </div>

              {/* Row 3: Personal tags and taste quick toggles */}
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide pt-1.5 border-t border-border/40 text-xs -mx-1 px-1">
                {!isGuest && (
                  <>
                    <button
                      onClick={() => library.setFilters({ ...library.filters, favoritesOnly: !library.filters.favoritesOnly })}
                      aria-pressed={library.filters.favoritesOnly}
                      className={`inline-flex items-center gap-1 px-2 py-1 min-h-7 shrink-0 whitespace-nowrap rounded-lg font-medium transition-colors ${
                        library.filters.favoritesOnly ? 'bg-primary text-primary-foreground font-semibold' : 'bg-secondary/50 text-muted-foreground hover:bg-accent'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[14px]" style={{ fontVariationSettings: `'FILL' ${library.filters.favoritesOnly ? 1 : 0}` }}>favorite</span>
                      {isEs ? 'Favoritos' : 'Favorites'}
                    </button>
                    <button
                      onClick={() => library.setFilters({ ...library.filters, mineOnly: !library.filters.mineOnly })}
                      aria-pressed={library.filters.mineOnly}
                      className={`inline-flex items-center gap-1 px-2 py-1 min-h-7 shrink-0 whitespace-nowrap rounded-lg font-medium transition-colors ${
                        library.filters.mineOnly ? 'bg-primary text-primary-foreground font-semibold' : 'bg-secondary/50 text-muted-foreground hover:bg-accent'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[14px]">person</span>
                      {isEs ? 'Mis recetas' : 'My recipes'}
                    </button>
                    {avoid.length > 0 && (
                      <button
                        onClick={() => library.setFilters({ ...library.filters, skipAvoided: !library.filters.skipAvoided })}
                        aria-pressed={library.filters.skipAvoided}
                        className={`inline-flex items-center gap-1 px-2 py-1 min-h-7 shrink-0 whitespace-nowrap rounded-lg font-medium transition-colors ${
                          library.filters.skipAvoided ? 'bg-primary text-primary-foreground font-semibold' : 'bg-secondary/50 text-muted-foreground hover:bg-accent'
                        }`}
                      >
                        <Icon name="close" size={12} weight="bold" />
                        {isEs ? 'Sin lo que evito' : 'Without what I avoid'}
                      </button>
                    )}
                    {likes.length > 0 && (
                      <button
                        onClick={() => library.setFilters({ ...library.filters, withLiked: !library.filters.withLiked })}
                        aria-pressed={library.filters.withLiked}
                        className={`inline-flex items-center gap-1 px-2 py-1 min-h-7 shrink-0 whitespace-nowrap rounded-lg font-medium transition-colors ${
                          library.filters.withLiked ? 'bg-primary text-primary-foreground font-semibold' : 'bg-secondary/50 text-muted-foreground hover:bg-accent'
                        }`}
                      >
                        <Icon name="favorite" size={12} />
                        {isEs ? 'Con mis alimentos' : 'With foods I like'}
                      </button>
                    )}
                  </>
                )}

                {/* Subtag pills */}
                {visibleTags.map((tag) => {
                  const active = library.filters.tags.includes(tag.key);
                  return (
                    <button
                      key={tag.key}
                      onClick={() =>
                        library.setFilters({
                          ...library.filters,
                          tags: active ? library.filters.tags.filter((t) => t !== tag.key) : [...library.filters.tags, tag.key],
                        })
                      }
                      aria-pressed={active}
                      className={`inline-flex items-center px-2 py-1 min-h-7 shrink-0 whitespace-nowrap rounded-lg font-medium transition-colors ${
                        active ? 'bg-primary text-primary-foreground font-semibold' : 'bg-secondary/40 text-muted-foreground hover:bg-accent'
                      }`}
                    >
                      {tag.label}
                    </button>
                  );
                })}

                {library.tagOptions.length > TAGS_COLLAPSED && (
                  <button
                    onClick={() => setShowAllTags((v) => !v)}
                    aria-expanded={showAllTags}
                    className="inline-flex items-center px-2 min-h-7 shrink-0 whitespace-nowrap text-xs text-muted-foreground hover:text-foreground font-medium underline underline-offset-4"
                  >
                    {showAllTags
                      ? (isEs ? 'Menos' : 'Fewer')
                      : (isEs ? `+${library.tagOptions.length - TAGS_COLLAPSED}` : `+${library.tagOptions.length - TAGS_COLLAPSED}`)}
                  </button>
                )}

                {filtersActive && (
                  <button
                    onClick={() => library.setFilters(EMPTY_RECIPE_FILTERS)}
                    className="inline-flex items-center gap-1 px-2 min-h-7 shrink-0 whitespace-nowrap text-xs text-destructive hover:underline font-semibold ml-auto"
                  >
                    <Icon name="close" size={11} weight="bold" />
                    {isEs ? 'Restablecer' : 'Reset'}
                  </button>
                )}
              </div>
            </div>

            {!filtersActive && !cycleInfo?.paused && phasePicks.length > 0 && (
              <div data-phase={phaseKey} className="bg-phase-soft rounded-2xl sm:rounded-3xl p-3 sm:p-5 flex flex-col gap-3 sm:gap-4">
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <h3 className="text-foreground text-base sm:text-lg font-semibold flex items-center gap-2">
                      <span className="material-symbols-outlined text-phase">auto_awesome</span>
                      {isGuest
                        ? (isEs ? `Recetas para la fase ${phaseDisplay}` : `Recipes for the ${phase} phase`)
                        : (isEs ? `Para tu fase ${phaseDisplay}` : `For your ${phase} phase`)}
                    </h3>
                    <div ref={phaseTagsRef} className="flex gap-1.5 max-sm:w-full max-sm:overflow-x-auto scrollbar-hide max-sm:[mask-image:linear-gradient(to_right,black_80%,transparent)] sm:flex-wrap">
                      {phaseFocus.nutrients.map((n) => (
                        <span key={n.en} title={phaseFocus.why[isEs ? 'es' : 'en']} className="text-xs font-semibold px-2 py-0.5 rounded-full bg-card/80 text-phase shrink-0 whitespace-nowrap cursor-help">{n[isEs ? 'es' : 'en']}</span>
                      ))}
                    </div>
                  </div>
                  <p className="max-sm:hidden text-foreground/70 text-sm max-w-prose">{phaseFocus.why[isEs ? 'es' : 'en']}</p>
                </div>
                <PhaseRecipePicks carousel onScrollProgress={(p) => { const el = phaseTagsRef.current; if (el) el.scrollLeft = p * (el.scrollWidth - el.clientWidth); }} matches={phasePicks} onOpen={(r) => setOpenRecipeId(r.id)} />
              </div>
            )}

            {library.error && (
              <div role="alert" className="p-4 bg-destructive/10 text-destructive rounded-xl border border-destructive/20 text-sm">{library.error}</div>
            )}

            {library.loading ? (
              <p className="text-muted-foreground text-center py-12">{isEs ? 'Cargando tus recetas...' : 'Loading your recipes...'}</p>
            ) : library.filtered.length > 0 ? (
              <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                  {pagedRecipes.map((r, index) => (
                  <RecipeCard
                    key={r.id}
                    recipe={r}
                      eagerImage={index < 3}
                    onToggleFavorite={isGuest ? undefined : library.toggleFavorite}
                    onOpen={(rec) => setOpenRecipeId(rec.id)}
                  />
                ))}
              </div>
              {recipePages > 1 && (
                <nav aria-label={isEs ? 'Paginación de recetas' : 'Recipe pagination'} className="flex items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setRecipePage(currentRecipePage - 1)}
                    disabled={currentRecipePage === 1}
                    className="min-h-11 px-4 rounded-xl bg-secondary text-foreground text-sm font-medium disabled:opacity-40 hover:bg-accent"
                  >
                    {isEs ? 'Anterior' : 'Previous'}
                  </button>
                  <span className="text-sm text-muted-foreground tabular-nums" aria-live="polite">{currentRecipePage} / {recipePages}</span>
                  <button
                    type="button"
                    onClick={() => setRecipePage(currentRecipePage + 1)}
                    disabled={currentRecipePage === recipePages}
                    className="min-h-11 px-4 rounded-xl bg-secondary text-foreground text-sm font-medium disabled:opacity-40 hover:bg-accent"
                  >
                    {isEs ? 'Siguiente' : 'Next'}
                  </button>
                </nav>
              )}
              </>
            ) : (
              <div className="text-center py-12">
                <span className="material-symbols-outlined text-6xl text-muted-foreground opacity-50">bookmark</span>
                <p className="text-muted-foreground mt-4">
                  {library.recipes.length === 0
                    ? (isEs ? 'Aún no tienes recetas guardadas. Las recetas que busques se guardan aquí, y puedes añadir las tuyas.' : 'No saved recipes yet. Recipes you search for are saved here, and you can add your own.')
                    : (isEs ? 'Ninguna receta coincide con tus filtros.' : 'No recipes match your filters.')}
                </p>
              </div>
            )}
          </section>
        )}

        {/* === ANALYZE PLATE TAB === */}
        {shownTab === 'analyze' && (
          <section role="tabpanel" id="nutrition-panel-analyze" aria-labelledby="nutrition-tab-analyze" tabIndex={0} className="w-full grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 items-start">
            <div className="flex flex-col gap-4 sm:gap-6 min-w-0">
            <div className="bg-card rounded-2xl sm:rounded-3xl border border-border p-4 sm:p-6 flex flex-col gap-6">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-primary/10 rounded-xl">
                  <span className="material-symbols-outlined text-primary text-2xl">photo_camera</span>
                </div>
                <div>
                  <h3 className="text-foreground text-lg sm:text-xl font-semibold text-balance">{isEs ? 'Analiza tu plato o producto' : 'Analyze your meal or product'}</h3>
                  <p className="text-muted-foreground text-sm">{isEs ? 'Elige cómo quieres registrar tu comida.' : 'Choose how you want to log your meal.'}</p>
                </div>
              </div>

              <fieldset disabled={analysis.loading} className="flex flex-wrap gap-2">
                <legend className="sr-only">{isEs ? 'Modo de registro' : 'Logging mode'}</legend>
                {([
                  ['photo', 'photo_camera', isEs ? 'Foto' : 'Photo'],
                  ['barcode', 'barcode_scanner', isEs ? 'Código de barras' : 'Barcode'],
                  ['text', 'edit_note', isEs ? 'Escribir comida' : 'Write meal'],
                ] as const).map(([mode, icon, label]) => (
                  <label key={mode} className="cursor-pointer">
                    <input type="radio" name="meal-mode" value={mode} checked={analysisMode === mode}
                      onChange={() => setAnalysisMode(mode)} className="peer sr-only" />
                    <span className="min-h-12 px-3 inline-flex items-center gap-2 rounded-xl border border-border text-sm peer-checked:border-primary peer-checked:bg-primary/10 peer-focus-visible:ring-2 peer-focus-visible:ring-primary">
                      <span className="material-symbols-outlined text-lg" aria-hidden="true">{icon}</span>{label}
                    </span>
                  </label>
                ))}
              </fieldset>

              {analysisMode === 'text' && (
                <form method="post" action="/api/food/text-analyze" onSubmit={handleTextAnalyze} aria-labelledby="meal-description-label" className="flex flex-col gap-2">
                  <label id="meal-description-label" htmlFor="meal-description" className="text-sm font-semibold">{isEs ? '¿Qué comiste?' : 'What did you eat?'}</label>
                  <textarea id="meal-description" name="description" required maxLength={600} rows={3}
                    value={mealDescription} onChange={(event) => setMealDescription(event.target.value)}
                    aria-describedby="meal-description-hint" className="rounded-xl border border-border bg-background p-3 text-base"
                    placeholder={isEs ? 'Ej. Pollo, brócoli al vapor y medio camote' : 'E.g. Chicken, steamed broccoli and half a sweet potato'} />
                  <p id="meal-description-hint" className="text-sm text-muted-foreground">{isEs ? 'Incluye las porciones que recuerdes. También puedes usar el dictado de tu teclado.' : 'Include any portions you remember. You can also use your keyboard’s dictation.'}</p>
                  <button type="submit" disabled={analysis.loading} className="min-h-12 rounded-xl bg-primary px-4 font-semibold text-primary-foreground disabled:opacity-50">
                    {analysis.loading ? (isEs ? 'Analizando…' : 'Analyzing…') : (isEs ? 'Analizar comida' : 'Analyze meal')}
                  </button>
                </form>
              )}

              {analysisMode === 'barcode' && <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsBarcodeOpen(true)}
                  disabled={analysis.loading}
                  className="flex-1 border border-border hover:border-primary/50 bg-card hover:bg-primary/5 font-medium min-h-11 py-2.5 px-3 rounded-xl transition-all flex items-center justify-center gap-2 text-sm text-foreground"
                >
                  <span className="material-symbols-outlined text-primary text-xl">barcode_scanner</span>
                  <span>{isEs ? 'Escanear código de barras' : 'Scan barcode'}</span>
                </button>
              </div>}

              <div hidden={analysisMode !== 'photo'} className={analysisMode === 'photo' ? 'flex flex-col gap-3' : ''}>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
              />

              {previewImage ? (
                <div className="relative rounded-xl overflow-hidden border border-border">
                  <img src={previewImage} alt="Meal preview" className="w-full max-h-[400px] object-cover" />
                  <button
                    onClick={() => { setPreviewImage(null); if (fileInputRef.current) fileInputRef.current.value = ''; }}
                    aria-label={isEs ? 'Quitar foto' : 'Remove photo'}
                    className="absolute top-3 right-3 bg-black/60 text-white size-11 inline-flex items-center justify-center rounded-full hover:bg-black/80 transition-colors"
                  >
                    <span className="material-symbols-outlined">close</span>
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-border rounded-xl p-6 sm:p-12 flex flex-col items-center gap-4 hover:border-primary/50 hover:bg-primary/5 transition-all cursor-pointer"
                >
                  <span className="material-symbols-outlined text-5xl text-muted-foreground">add_a_photo</span>
                  <p className="text-muted-foreground font-medium">{isEs ? 'Haz clic para subir una foto de tu comida' : 'Click to upload a photo of your meal'}</p>
                  <p className="text-muted-foreground text-sm">{isEs ? 'JPG, PNG hasta 10MB' : 'JPG, PNG up to 10MB'}</p>
                </button>
              )}

              <button
                onClick={handleAnalyze}
                disabled={!previewImage || analysis.loading}
                className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-semibold min-h-12 py-3 rounded-xl transition-all flex items-center justify-center gap-2 disabled:opacity-50 shadow-lg shadow-primary/20"
              >
                <span className="material-symbols-outlined">{analysis.loading ? 'hourglass_empty' : 'auto_awesome'}</span>
                {analysis.loading ? (isEs ? 'Analizando con IA...' : 'Analyzing with AI...') : (isEs ? 'Analizar nutrición' : 'Analyze nutrition')}
              </button>
              </div>
            </div>

            {analysis.error && (
              <div className="p-4 bg-destructive/10 text-destructive rounded-xl border border-destructive/20 text-sm">
                {analysis.error}
              </div>
            )}

            {analysisSaved !== null && !analysis.loading && (
              <p role="status" className={`-mt-2 inline-flex items-center gap-1.5 text-sm font-medium ${analysisSaved ? 'text-leaf' : 'text-destructive'}`}>
                <Icon name={analysisSaved ? 'check' : 'close'} size={16} weight="bold" />
                {analysisSaved
                  ? (isEs ? 'Guardado en tus análisis' : 'Saved to your analyses')
                  : (isEs ? 'No se pudo guardar este análisis' : 'Could not save this analysis')}
              </p>
            )}

            {analysis.result && <MealAnalysisResult result={analysis.result} isEs={isEs} pmos={showPmos} />}

            {/* Fallback when the reply could not be read as structured data. */}
            {!hideNumbers && analysis.raw && (
              <div className="bg-card rounded-2xl sm:rounded-3xl border border-border p-4 sm:p-6">
                <div className="flex items-center gap-2 mb-4">
                  <span className="material-symbols-outlined text-primary">analytics</span>
                  <h3 className="text-foreground text-lg sm:text-xl font-semibold text-balance">{isEs ? 'Resultados del análisis' : 'Analysis results'}</h3>
                </div>
                <p className="text-sm text-muted-foreground whitespace-pre-line text-pretty">{analysis.raw}</p>
              </div>
            )}

            </div>
            {!isGuest && savedAnalyses.available && (
              <SavedMealAnalyses items={savedAnalyses.items} isEs={isEs} pmos={showPmos} onRemove={savedAnalyses.remove} />
            )}
          </section>
        )}

      </div>

      <BarcodeScannerModal
        isOpen={isBarcodeOpen}
        onClose={() => setIsBarcodeOpen(false)}
        onDetected={handleBarcodeDetected}
        isEs={isEs}
      />

      {openRecipe && (
        <RecipeDetailModal
          recipe={openRecipe}
          onClose={() => setOpenRecipeId(null)}
          onToggleFavorite={isGuest ? undefined : library.toggleFavorite}
          onSetTags={isGuest ? undefined : library.setMyTags}
          onDelete={openRecipe.ownerId && !isGuest ? library.removeOwn : undefined}
          suggestions={suggestions}
        />
      )}
      {showGenerator && !isGuest && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setShowGenerator(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="ai-recipe-title"
          data-phase={phaseKey}
        >
          <div onClick={(e) => e.stopPropagation()} className="relative bg-card w-full sm:max-w-3xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-border p-4 sm:p-6 flex flex-col gap-4 sm:gap-6">
            <button
              onClick={() => setShowGenerator(false)}
              aria-label={isEs ? 'Cerrar' : 'Close'}
              className="absolute top-3 right-3 min-h-11 min-w-11 inline-flex items-center justify-center rounded-full text-muted-foreground hover:bg-secondary"
            >
              <span className="material-symbols-outlined" aria-hidden="true">close</span>
            </button>
            <div className="flex flex-col gap-6">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-primary/10 rounded-xl">
                  <span className="material-symbols-outlined text-primary text-2xl">auto_awesome</span>
                </div>
                <div>
                  <h3 id="ai-recipe-title" className="text-foreground text-lg sm:text-xl font-semibold text-balance">{isEs ? 'Generador de recetas con IA' : 'AI recipe generator'}</h3>
                  <p className="text-muted-foreground text-sm text-pretty">
                    {isEs
                      ? 'Dinos qué tienes en casa y creamos 3 recetas que respetan tus gustos.'
                      : 'Tell us what you have at home and we create 3 recipes that fit your tastes.'}
                  </p>
                </div>
              </div>
              {phaseReliable && <div className="bg-phase-soft rounded-xl p-4 flex flex-col gap-2">
                <p className="text-phase text-sm font-semibold">{isEs ? `Fase ${phaseDisplay}` : `${phase} phase`}</p>
                <p className="text-foreground/90 text-sm text-pretty">{phaseFocus.why[isEs ? 'es' : 'en']}</p>
              </div>}

              {/* Ingredient Input */}
              <div>
                <button type="button" disabled={!pantry?.length}
                  onClick={() => pantry && loadPantry(pantry)}
                  className="mb-3 min-h-12 w-full rounded-xl border border-primary/30 bg-primary/10 px-3 text-sm font-semibold text-primary disabled:opacity-50">
                  {isEs ? 'Cargar ingredientes de mi despensa' : 'Load ingredients from my pantry'}
                  {pantry && (isEs ? ' · ' + pantry.length + ' disponibles' : ' · ' + pantry.length + ' available')}
                </button>
                {ingredients.length > 20 && <p className="mb-3 text-sm text-muted-foreground">{isEs ? 'El generador usará los primeros 20 ingredientes.' : 'The generator will use the first 20 ingredients.'}</p>}
                {pantryError && <p role="status" className="mb-3 text-sm text-muted-foreground">{isEs ? 'No se pudo cargar la despensa. Puedes añadir ingredientes manualmente.' : 'Could not load the pantry. You can add ingredients manually.'}</p>}
                <label htmlFor="recipe-ingredient" className="block text-sm font-semibold mb-2 text-foreground">{isEs ? 'Tus ingredientes'  : 'Your ingredients'}</label>
                <div className="flex gap-2">
                  <input
                    id="recipe-ingredient"
                    value={ingredientInput}
                    onChange={(e) => setIngredientInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && addIngredient()}
                    className="flex-1 min-w-0 px-4 min-h-11 bg-background border border-border rounded-lg text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                    placeholder={isEs ? 'Escribe un ingrediente y presiona Enter...' : 'Type an ingredient and press Enter...'}
                  />
                  <button
                    onClick={() => addIngredient()}
                    aria-label={isEs ? 'Añadir ingrediente' : 'Add ingredient'}
                    className="px-4 min-h-11 bg-secondary hover:bg-accent rounded-lg border border-border transition-colors"
                  >
                    <span className="material-symbols-outlined text-foreground">add</span>
                  </button>
                </div>
                {ingredientIdeas.length > 0 && (
                  <div className="mt-3">
                    <p className="text-sm text-muted-foreground mb-2">{isEs ? 'Ideas para tu fase, toca para añadir' : 'Ideas for your phase, tap to add'}</p>
                    <div className="flex flex-wrap gap-2">
                      {ingredientIdeas.map(({ name: idea, img }) => (
                        <button
                          key={idea}
                          onClick={() => addIngredient(idea)}
                          className={`text-sm bg-secondary text-muted-foreground pr-3.5 min-h-11 sm:min-h-10 rounded-full hover:bg-accent transition-colors inline-flex items-center gap-2 ${img ? 'pl-1.5' : 'pl-3.5'}`}
                        >
                          {img
                            ? <img src={img} alt="" loading="lazy" width={32} height={32} className="size-8 rounded-full object-cover" />
                            : <span className="material-symbols-outlined text-[14px]" aria-hidden="true">add</span>}
                          {idea}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {ingredients.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-3">
                    {ingredients.map((ing) => (
                      <button
                        key={ing}
                        onClick={() => removeIngredient(ing)}
                        className="text-sm bg-primary/10 text-primary px-3.5 min-h-11 sm:min-h-10 rounded-full hover:bg-primary/20 transition-colors inline-flex items-center gap-1.5 font-medium"
                      >
                        {ing}
                        <span className="material-symbols-outlined text-[14px]">close</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Tastes */}
              {(likes.length > 0 || avoid.length > 0) ? (
                <div className="bg-secondary/40 rounded-xl p-4 border border-border/50 text-sm flex flex-col gap-1.5">
                  {likes.length > 0 && (
                    <p className="text-foreground/90">
                      <strong>{isEs ? 'Favoritos: ' : 'Favorites: '}</strong>
                      {entriesToNames(likes, language).join(', ')}
                      {ingredients.length === 0 && (isEs ? ' (se usan si no escribes ingredientes)' : ' (used when you type no ingredients)')}
                    </p>
                  )}
                  {avoid.length > 0 && (
                    <p className="text-foreground/90">
                      <strong>{isEs ? 'Se evitan: ' : 'Avoided: '}</strong>
                      {entriesToNames(avoid, language).join(', ')}
                    </p>
                  )}
                  <button onClick={() => { setShowGenerator(false); setActiveTab('tastes'); }} className="self-start min-h-11 sm:min-h-0 inline-flex items-center text-sm text-muted-foreground hover:text-foreground underline">
                    {isEs ? 'Editar mis gustos' : 'Edit my tastes'}
                  </button>
                </div>
              ) : (
                <button onClick={() => { setShowGenerator(false); setActiveTab('tastes'); }} className="self-start min-h-11 sm:min-h-0 text-left text-sm text-muted-foreground hover:text-foreground underline">
                  {isEs ? 'Elige tus alimentos favoritos y los que evitas para que las recetas se ajusten a ti' : 'Pick your favorite foods and the ones you avoid so recipes fit you'}
                </button>
              )}

              {/* Dietary Preferences */}
              <div>
                <label className="block text-sm font-semibold mb-2 text-foreground">{isEs ? 'Preferencias dietarias' : 'Dietary preferences'}</label>
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'Low GI', es: 'Bajo IG', en: 'Low GI' },
                    { id: 'Anti-inflammatory', es: 'Antiinflamatorio', en: 'Anti-inflammatory' },
                    { id: 'Gluten Free', es: 'Sin gluten', en: 'Gluten Free' },
                    { id: 'Dairy Free', es: 'Sin lácteos', en: 'Dairy Free' },
                    { id: 'Vegetarian', es: 'Vegetariano', en: 'Vegetarian' },
                    { id: 'Vegan', es: 'Vegano', en: 'Vegan' },
                    { id: 'High Protein', es: 'Alto en proteína', en: 'High Protein' },
                  ].map((pref) => (
                    <button
                      key={pref.id}
                      onClick={() => toggleDietary(pref.id)}
                      className={`px-4 min-h-11 sm:min-h-10 rounded-full text-sm font-medium transition-colors ${
                        dietaryPrefs.includes(pref.id)
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-secondary text-muted-foreground hover:bg-accent'
                      }`}
                    >
                      {isEs ? pref.es : pref.en}
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={handleGenerate}
                disabled={(ingredients.length === 0 && likes.length === 0) || generation.loading}
                className="w-full bg-bloom hover:brightness-105 text-primary-foreground font-semibold min-h-12 py-3 rounded-xl transition-all flex items-center justify-center gap-2 disabled:opacity-50 shadow-lg shadow-primary/20"
              >
                <span className={`material-symbols-outlined ${generation.loading ? 'animate-spin' : ''}`} aria-hidden="true">{generation.loading ? 'progress_activity' : 'auto_awesome'}</span>
                {generation.loading ? (isEs ? 'Creando recetas, puede tardar unos segundos...' : 'Creating recipes, this can take a few seconds...') : (isEs ? 'Generar recetas' : 'Generate recipes')}
              </button>
            </div>

            {generation.error && (
              <div className="p-4 bg-destructive/10 text-destructive rounded-xl border border-destructive/20 text-sm">
                {generation.error}
              </div>
            )}

            {generation.result && (
              <div className="bg-card rounded-2xl sm:rounded-3xl border border-border p-4 sm:p-6 flex flex-col gap-4">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-primary">menu_book</span>
                  <h3 className="text-foreground text-lg sm:text-xl font-semibold text-balance">
                    {isEs
                      ? (generation.result.saved.length > 0 ? 'Nuevas recetas añadidas al catálogo' : 'Sin recetas nuevas esta vez')
                      : (generation.result.saved.length > 0 ? 'New recipes added to the catalog' : 'No new recipes this time')}
                  </h3>
                </div>
                {generation.result.saved.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                    {generation.result.saved
                      .map((s) => library.recipes.find((r) => r.id === s.id))
                      .filter((r): r is NonNullable<typeof r> => !!r)
                      .map((r) => (
                        <RecipeCard
                          key={r.id}
                          recipe={r}
                          onToggleFavorite={isGuest ? undefined : library.toggleFavorite}
                          onOpen={(rec) => setOpenRecipeId(rec.id)}
                        />
                      ))}
                  </div>
                )}
                {generation.result.duplicates.length > 0 && (
                  <p className="text-sm text-muted-foreground">
                    {isEs
                      ? `Ya estaban en el catálogo, por lo que no se agregaron de nuevo: ${generation.result.duplicates.join(', ')}.`
                      : `Already in the catalog, so not added again: ${generation.result.duplicates.join(', ')}.`}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      {showRecipeForm && !isGuest && (
        <RecipeForm
          onSubmit={async (input) => {
            await library.addCustom(input);
          }}
          onClose={() => setShowRecipeForm(false)}
          language={language}
          suggestions={suggestions}
        />
      )}
    </div>
  );
};

/** Remounts per account so weight, height, meal settings and prefilled values never carry over; waits for auth. */
const Nutrition: React.FC = () => {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const authReady = useAppStore((s) => s.authReady);
  return authReady ? <NutritionInner key={userId ?? 'guest'} userId={userId} /> : null;
};
export default Nutrition;
