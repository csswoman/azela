'use client';

import { useTodayCheckin } from '@/hooks/useTodayCheckin';
import { DailyNutritionTip } from './components/DailyNutritionTip';
import {
  listPantry,
  listFrequentMeals,
  saveFrequentMeal,
  deleteFrequentMeal,
  logFrequentMealToPlan,
  type PantryItem,
  type FrequentMeal,
} from '@/services/plannerService';
import Link from 'next/link';

import { useAppStore } from '@/stores/appStore';
import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useRecipes, EMPTY_RECIPE_FILTERS } from '@/hooks/useRecipes';
import { useNutritionAI } from '@/hooks/useNutritionAI';
import { useMealAnalyses, makeThumbnail } from '@/hooks/useMealAnalyses';
import { SavedMealAnalyses, savedResult, formatAnalysisWhen } from './components/SavedMealAnalyses';
import { PostMealGlucoseTrendsCard } from './components/PostMealGlucoseTrends';
import { mealAnalysisToRecipe, type MealAnalysis } from '@/lib/nutrition/mealAnalysis';
import { useFoodPreferences } from '@/hooks/useFoodPreferences';
import { entriesToNames, avoidedIn, allergensIn } from '@/lib/nutrition/foodPreferences';
import { toPhaseKey, rankRecipesForPhase, rankRecipesForSymptoms, buildSymptomFoodFocus, FOOD_FOCUS, normalize } from '@/lib/cycle/phaseSuggestions';
import { FOOD_DATABASE } from '@/data/nutritionFoods';
import { PhaseRecipePicks } from './components/PhaseRecipePicks';
import { useCycleInfo } from '@/hooks/useCycleInfo';
import { useLanguage } from '@/i18n/LanguageContext';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { generateRecipes, suggestedTags, type GenerateResult } from '@/services/recipesService';
import { RecipeCard } from './components/RecipeCard';
import { RecipesTab } from './components/RecipesTab';
import { RecipeDetailModal } from './components/RecipeDetailModal';
import { RecipeForm } from './components/RecipeForm';
import { PlateBuilder } from './components/PlateBuilder';
import { MealAnalysisResult } from './components/MealAnalysisResult';
import { BarcodeScannerModal } from './components/BarcodeScannerModal';
import { TodayTargetsCard, type DayIntake } from './components/TodayTargetsCard';
import { WeightCard } from './components/WeightCard';
import { TargetsWhyCard } from './components/TargetsWhyCard';
import { useHabits } from '@/hooks/useHabits';
import { FoodPreferencesPanel } from './components/FoodPreferencesPanel';
import { FoodSyncNotice } from './components/FoodSyncNotice';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { calculateNutritionTargets, buildProteinMealPlan, type MealsPerDay } from '@/lib/nutrition/targets';
import { ProteinMealPlanCard } from './components/ProteinMealPlanCard';
import { ProteinWaterIdeas } from './components/ProteinWaterIdeas';
import { useBodyData } from '@/hooks/useBodyData';
import { todayLocal } from '@/features/health/pmos/shared';
import { useGuest } from '@/hooks/useGuest';
import { useOnboardingAnswers, usePmosToolsVisible } from '@/hooks/useOnboardingAnswers';
import { usePMOSSymptoms } from '@/hooks/usePMOSSymptoms';
import { usesHormonalContraception } from '@/features/setup/onboarding';
import { phaseIsUnreliable } from '@/lib/today/dailyPlan';

type ActiveTab = 'plate' | 'calculator' | 'tastes' | 'recipes' | 'analyze';

// Guests can browse recipes and try the calculators; tabs that save data or call the AI are locked.
const GUEST_TABS: ActiveTab[] = ['recipes', 'plate'];

const NutritionInner: React.FC<{ userId: string | null }> = ({ userId }) => {
  const { language, t } = useLanguage();
  const isEs = language === 'es';
  const foodPrefs = useFoodPreferences();
  const library = useRecipes(foodPrefs.prefs, isEs ? 'es' : 'en');
  const { hideNumbers, update: updateDisplayPrefs } = useDisplayPrefs();
  const showPmos = usePmosToolsVisible();
  const { analysis, analyzePlate, analyzeBarcode, analyzeText } = useNutritionAI(hideNumbers, showPmos);
  const savedAnalyses = useMealAnalyses();
  const [analysisSaved, setAnalysisSaved] = useState<boolean | null>(null);
  const [analysisMode, setAnalysisMode] = useState<'photo' | 'barcode' | 'text'>('photo');
  // Which analysis the detail panel shows: 'live' (just analyzed, not saved), a saved id, or null for the newest.
  const [selectedAnalysis, setSelectedAnalysis] = useState<string | null>(null);
  const [liveImage, setLiveImage] = useState<string | null>(null);
  const analysisDetailRef = useRef<HTMLDivElement>(null);
  const [mealDescription, setMealDescription] = useState('');
  const [isBarcodeOpen, setIsBarcodeOpen] = useState(false);
  const { cycleInfo } = useCycleInfo();
  const answers = useOnboardingAnswers();
  const phaseReliable = !!cycleInfo && !cycleInfo.paused && !phaseIsUnreliable({ ...cycleInfo, hormonal: usesHormonalContraception(answers) });
  const { isGuest, promptSignup } = useGuest();
  const checkin = useTodayCheckin();
  const { entries: symptomEntries } = usePMOSSymptoms(14);
  const phaseTagsRef = useRef<HTMLDivElement>(null);

  const [openRecipeId, setOpenRecipeId] = useState<string | null>(null);
  const [showRecipeForm, setShowRecipeForm] = useState(false);
  const [showGenerator, setShowGenerator] = useState(false);
  const [generation, setGeneration] = useState<{ loading: boolean; error: string | null; result: GenerateResult | null }>({
    loading: false,
    error: null,
    result: null,
  });
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<ActiveTab>('plate');
  // Deep link such as /nutrition?tab=tastes or /nutrition?tab=analyze&analysis=<id>
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requested = params.get('tab');
    const requestedAnalysis = params.get('analysis');
    if (requestedAnalysis) setSelectedAnalysis(requestedAnalysis);
    // ?tab=generate is the old AI tab: it now opens the generator modal over the recipes.
    if (requested === 'generate' || requested === 'pantry') { setActiveTab('recipes'); setShowGenerator(true); }
    // Progress moved to its own page.
    else if (requested === 'progress') router.replace('/progress');
    else if (requested && ['plate', 'calculator', 'tastes', 'recipes', 'analyze'].includes(requested)) setActiveTab(requested as ActiveTab);
  }, [router]);
  // Guests land on the recipe catalog, the part of this page they can fully use.
  useEffect(() => {
    if (isGuest && !new URLSearchParams(window.location.search).get('tab')) setActiveTab('recipes');
  }, [isGuest]);

  // How the day's protein is split: meals per day and time of the first one.
  const [mealsPerDay, setMealsPerDay] = useState<MealsPerDay>(4);
  const [firstMealTime, setFirstMealTime] = useState('08:00');
  // Optional height: makes protein, water and energy realistic for larger bodies.
  const [userHeightCm, setUserHeightCm] = useState<number | undefined>(undefined);
  const handleHeightChange = (cm: number | undefined) => {
    setUserHeightCm(cm);
  };
  // Weight comes from the same place as My progress and the PMOS kit: the latest
  // weight logged. Moving the stepper only tries a value for the targets; saving it
  // logs it, and then every screen shows the new weight.
  const bodyData = useBodyData();
  const body = { profile: bodyData.profile, loading: bodyData.profileLoading, signedIn: bodyData.signedIn };
  const saveBody = bodyData.saveProfile;
  const lastLogged = bodyData.currentWeight;
  const [draftKg, setDraftKg] = useState<number | null>(null);
  const userWeightKg = draftKg ?? lastLogged?.value ?? body.profile.startWeightKg ?? 65;
  const handleWeightChange = (kg: number) => setDraftKg(kg);
  const prefilled = useRef({ height: false });
  useEffect(() => {
    if (isGuest || prefilled.current.height || body.loading) return;
    prefilled.current.height = true;
    setUserHeightCm(body.profile.heightCm ?? undefined);
  }, [isGuest, body.loading, body.profile.heightCm]);
  // Height is saved to the profile shortly after the user stops typing.
  useEffect(() => {
    if (isGuest || !body.signedIn || body.loading || !prefilled.current.height) return;
    if (userHeightCm != null && (userHeightCm < 120 || userHeightCm > 220)) return;
    if ((userHeightCm ?? null) === body.profile.heightCm) return;
    const id = setTimeout(() => { saveBody({ heightCm: userHeightCm ?? null }); }, 900);
    return () => clearTimeout(id);
  }, [userHeightCm, isGuest, body.signedIn, body.loading, body.profile.heightCm, saveBody]);

  const [weightSaved, setWeightSaved] = useState(false);
  const handleLogWeight = async () => {
    // One reading per day: saving again today corrects today's weight instead of adding another.
    const res = await bodyData.saveMeasures(todayLocal(), { weight_kg: userWeightKg });
    if (!res.ok) return;
    setDraftKg(null);
    setWeightSaved(true);
    setTimeout(() => setWeightSaved(false), 4000);
  };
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
    if (!isGuest && body.signedIn) void saveBody({ mealsPerDay: n });
  };
  const firstMealTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleFirstMealTimeChange = (time: string) => {
    setFirstMealTime(time);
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
  const [pantryItems, setPantryItems] = useState<PantryItem[]>([]);
  const [frequentMeals, setFrequentMeals] = useState<FrequentMeal[]>([]);
  const [pantryError, setPantryError] = useState(false);
  const [frequentNotice, setFrequentNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!showGenerator || isGuest || !userId) return;
    let active = true;
    setPantry(null);
    setPantryError(false);
    listPantry().then((items) => {
      if (active) {
        setPantryItems(items);
        setPantry(items.map((item) => item.name));
      }
    }).catch(() => { if (active) setPantryError(true); });
    listFrequentMeals().then((items) => {
      if (active) setFrequentMeals(items);
    }).catch(() => { /* optional table before migration */ });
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
  const { likes, avoid, allergies = [] } = foodPrefs.prefs;

  const openRecipe = library.recipes.find((r) => r.id === openRecipeId) ?? null;

  // Recipes ranked for the current phase, or by recent symptoms / steady-glucose focus when phase is unknown.
  const lang = isEs ? 'es' : 'en';
  const phaseKey = toPhaseKey(phase);
  const phaseFocus = FOOD_FOCUS[phaseKey];
  const symptomFocus = useMemo(
    () => buildSymptomFoodFocus({ entries: symptomEntries, checkin: checkin.checkin, lang, showPmos }),
    [symptomEntries, checkin.checkin, lang, showPmos]
  );
  const phasePicks = useMemo(
    () => {
      const safe = library.recipes.filter((r) => avoidedIn(r, avoid).length === 0 && allergensIn(r, allergies).length === 0);
      return phaseReliable
        ? rankRecipesForPhase(safe, phaseKey, lang, 6)
        : rankRecipesForSymptoms(safe, symptomFocus, lang, 6);
    },
    [library.recipes, avoid, allergies, phaseKey, lang, phaseReliable, symptomFocus]
  );
  const suggestions = suggestedTags(language);
  const nutritionTargets = useMemo(
    () => calculateNutritionTargets(userWeightKg, userHeightCm),
    [userWeightKg, userHeightCm]
  );
  const mealPlan = useMemo(
    () => buildProteinMealPlan(nutritionTargets, mealsPerDay, firstMealTime),
    [nutritionTargets, mealsPerDay, firstMealTime]
  );
  // What today already holds: meals analyzed and logged today (same source as RecipesTab).
  const dayIntake = useMemo<DayIntake>(() => {
    const today = todayLocal();
    const mid = (r: { min: number; max: number } | null | undefined) => (r ? (r.min + r.max) / 2 : 0);
    return savedAnalyses.items
      .filter((a) => {
        const d = new Date(a.created_at);
        const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        return local === today && a.result;
      })
      .reduce((acc, a) => ({
        protein: acc.protein + mid(a.result?.macros?.protein),
        fat: acc.fat + mid(a.result?.macros?.fat),
        calories: acc.calories + mid(a.result?.calories),
      }), { protein: 0, fat: 0, calories: 0 });
  }, [savedAnalyses.items]);

  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    if (!showGenerator) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGenerator(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showGenerator]);

  // Water glasses come from the built-in water habit, so Today and Habits stay in sync.
  const habits = useHabits();
  const waterHabit = habits.habits.find((h) => h.type === 'water');
  const loggedGlasses = waterHabit ? habits.getLogForHabit(waterHabit.id)?.value ?? 0 : 0;
  const [pendingGlasses, setPendingGlasses] = useState<number | null>(null);
  useEffect(() => setPendingGlasses(null), [loggedGlasses]);
  const waterGlasses = pendingGlasses ?? loggedGlasses;
  const setWater = (next: number) => {
    if (!waterHabit) return;
    const value = Math.max(0, next);
    setPendingGlasses(value);
    void habits.logHabit(waterHabit.id, value, value >= waterHabit.goal);
  };

  const showTastes = () => {
    if (isLocked('tastes')) {
      promptSignup();
      return;
    }
    setActiveTab('tastes');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const ideasCard = (
    <ProteinWaterIdeas
      targets={nutritionTargets}
      plan={mealPlan}
      hideNumbers={hideNumbers}
      recipes={library.recipes}
      onOpenRecipe={(r) => setOpenRecipeId(r.id)}
      onSeeAllRecipes={() => {
        library.setFilters({ ...EMPTY_RECIPE_FILTERS, sortBy: 'protein' });
        setActiveTab('recipes');
      }}
    />
  );
  const mealPlanCard = (
    <ProteinMealPlanCard
      plan={mealPlan}
      dailyGrams={nutritionTargets.proteinGrams}
      firstMealTime={firstMealTime}
      onMealsPerDayChange={handleMealsPerDayChange}
      onFirstMealTimeChange={handleFirstMealTimeChange}
      hideNumbers={hideNumbers}
    />
  );
  // What was eaten today, from the plates analyzed and saved today (midpoint of each range).
  const todayIntake = useMemo(() => {
    if (isGuest || !savedAnalyses.available) return null;
    const day = todayLocal();
    let protein = 0;
    let kcal = 0;
    for (const a of savedAnalyses.items) {
      const d = new Date(a.created_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (key !== day || !a.result) continue;
      const p = a.result.macros?.protein;
      if (p) protein += (p.min + p.max) / 2;
      const c = a.result.calories;
      if (c) kcal += (c.min + c.max) / 2;
    }
    return { protein, kcal };
  }, [isGuest, savedAnalyses.available, savedAnalyses.items]);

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
  // Shows the new analysis in the detail panel and saves it; once saved it is the newest in the list.
  const runAnalysis = async (
    analyze: () => Promise<{ result: MealAnalysis | null; raw: string } | null>,
    image: string | null,
    thumbnail: Promise<string | null> = Promise.resolve(null),
  ) => {
    setAnalysisSaved(null);
    setLiveImage(image);
    setSelectedAnalysis('live');
    showAnalysisDetail();
    const [outcome, thumb] = await Promise.all([analyze(), thumbnail]);
    if (!outcome || isGuest || !savedAnalyses.available) return;
    const saved = await savedAnalyses.save({ thumbnail: thumb, ...outcome });
    setAnalysisSaved(saved);
    if (saved) setSelectedAnalysis(null);
  };

  const handleAnalyze = () => {
    if (!previewImage) return;
    void runAnalysis(() => analyzePlate(previewImage, language), previewImage, makeThumbnail(previewImage));
  };

  const handleTextAnalyze = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!mealDescription.trim() || analysis.loading) return;
    void runAnalysis(() => analyzeText(mealDescription.trim(), language), null);
  };

  const handleBarcodeDetected = (code: string) => {
    void runAnalysis(() => analyzeBarcode(code, language), null);
  };

  // On one column the detail sits below the form, so bring it into view.
  const showAnalysisDetail = () => {
    if (typeof window === 'undefined' || window.matchMedia('(min-width: 1024px)').matches) return;
    requestAnimationFrame(() => analysisDetailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };
  const selectSavedAnalysis = (id: string) => {
    setSelectedAnalysis(id);
    showAnalysisDetail();
  };

  const addIngredient = (value = ingredientInput) => {
    const trimmed = value.trim();
    if (trimmed && !ingredients.includes(trimmed)) {
      setIngredients([...ingredients, trimmed]);
      setIngredientInput('');
    }
  };
  // Phase foods to add with one tap, skipping what is already added, avoided, or allergic.
  const avoidedNames = [...entriesToNames(avoid, language), ...entriesToNames(allergies, language)].map((n) => n.toLowerCase());
  // Photo from the plate catalog: a catalog food whose Spanish name has a word starting with the stem or label.
  const ideaImage = (stem: string, labelEs: string) => {
    const keys = [normalize(stem), normalize(labelEs)];
    return FOOD_DATABASE.find((fd) => fd.imageUrl && keys.some((k) => (' ' + normalize(fd.name)).includes(' ' + k)))?.imageUrl;
  };
  const ideaSeen = new Set<string>();
  const activeFoodIdeas = phaseReliable ? phaseFocus.foods : symptomFocus.foods;
  const ingredientIdeas = activeFoodIdeas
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
        allergies,
        pmos: showPmos,
      });
      setGeneration({ loading: false, error: null, result });
      await library.refresh();
    } catch (err: any) {
      setGeneration({ loading: false, error: err.message || 'Failed to generate recipes', result: null });
    }
  };

  const visibleTabs: { id: ActiveTab; label: string; icon: string }[] = [
    { id: 'plate', label: isEs ? 'Hoy' : 'Today', icon: 'calendar_today' },
    { id: 'recipes', label: isEs ? 'Recetas' : 'Recipes', icon: 'menu_book' },
    { id: 'tastes', label: isEs ? 'Mis gustos' : 'My tastes', icon: 'favorite' },
    { id: 'analyze', label: isEs ? 'Analizar plato' : 'Analyze plate', icon: 'photo_camera' },
  ];
  // Guests see what they can open first; the locked tabs stay visible so they know they exist.
  const tabs = isGuest
    ? [...visibleTabs].sort((a, b) => Number(!GUEST_TABS.includes(a.id)) - Number(!GUEST_TABS.includes(b.id))
        || GUEST_TABS.indexOf(a.id) - GUEST_TABS.indexOf(b.id))
    : visibleTabs;
  const isLocked = (tab: ActiveTab) => isGuest && !GUEST_TABS.includes(tab);
  const shownTab: ActiveTab = isLocked(activeTab)
    ? 'recipes'
    : hideNumbers && activeTab === 'calculator' ? 'plate' : activeTab;

  const heroText = hideNumbers
    ? (isEs ? 'Platos, recetas y hábitos para cuidar tu energía y tu glucosa' : 'Plates, recipes and habits to care for your energy and blood sugar')
    : (isEs ? 'Proteína, agua y platos para cuidar tu músculo, tu energía y tu glucosa' : 'Protein, water and plates to care for your muscle, energy and blood sugar');

  if (!mounted) {
    return (
      <div className="flex-1 overflow-y-auto h-full relative scrollbar-hide">
        <div className="flex flex-col w-full max-w-page mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-8 gap-4 sm:gap-8 pb-32">
          <div className="h-10 w-48 rounded-2xl bg-card animate-pulse" />
          <div className="h-14 w-full rounded-full bg-card animate-pulse" />
          <div className="h-64 w-full rounded-3xl bg-card animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto h-full relative scrollbar-hide">
      <div className="flex flex-col items-center w-full max-w-page mx-auto px-4 sm:px-6 lg:px-8 py-3 sm:py-6 gap-3 sm:gap-6 pb-36">

        {/* Header */}
        <header className="w-full flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-2xl sm:text-[32px] font-semibold leading-tight tracking-[-0.025em] text-foreground text-balance">
              {isEs ? 'Alimentación' : 'Nutrition'}
            </h1>
            <button
              type="button"
              onClick={() => void updateDisplayPrefs({ hideNumbers: !hideNumbers })}
              aria-pressed={hideNumbers}
              className={`inline-flex items-center gap-1.5 min-h-10 px-3 sm:px-4 rounded-full text-xs sm:text-sm font-medium transition-colors cursor-pointer shrink-0 ${
                hideNumbers
                  ? 'bg-rosa-soft border-[1.5px] border-rosa text-vino font-semibold'
                  : 'bg-card text-muted-foreground hover:text-foreground border border-border-separator'
              }`}
            >
              <Icon name={hideNumbers ? 'visibility_off' : 'visibility'} size={16} />
              <span>{isEs ? 'Sin números' : 'No numbers'}</span>
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <p
              data-phase={phaseReliable ? phaseKey : undefined}
              className={`inline-flex items-center gap-1.5 px-3 min-h-8 rounded-full text-xs sm:text-sm font-semibold ${
                phaseReliable || cycleInfo?.paused ? 'bg-phase-soft text-phase' : 'bg-rosa-soft text-vino'
              }`}
            >
              <Icon name="eco" size={15} weight="regular" />
              {cycleInfo?.paused
                ? (isEs ? 'Modo embarazo' : 'Pregnancy mode')
                : !phaseReliable
                  ? symptomFocus.badge
                  : isEs
                    ? `Fase ${phaseDisplay.toLowerCase()}${cycleInfo ? `, día ${cycleInfo.cycleDay}` : ''}`
                    : `${phase} phase${cycleInfo ? `, day ${cycleInfo.cycleDay}` : ''}`}
            </p>
            {!cycleInfo?.paused && !phaseReliable && (
              <InfoTooltip label={isEs ? 'Cómo se eligen estas recomendaciones' : 'How these recommendations are chosen'}>
                <p>
                  {symptomFocus.hasSymptoms
                    ? (isEs
                      ? 'Sin fase estimada del ciclo (por falta de periodos o ciclo irregular), priorizamos recetas según los síntomas que registraste esta semana.'
                      : 'Without an estimated cycle phase, we prioritize recipes based on the symptoms you logged this week.')
                    : (isEs
                      ? 'Sin fase estimada del ciclo, mostramos recetas para glucosa y energía estables. Registra tus síntomas para personalizarlas más.'
                      : 'Without an estimated cycle phase, we show recipes for steady blood sugar and energy. Log your symptoms to tailor them further.')}
                </p>
              </InfoTooltip>
            )}
          </div>
          <p className="hidden sm:block text-muted-foreground text-sm sm:text-base text-pretty">{heroText}</p>
          {isGuest && (
            <p className="inline-flex flex-wrap items-center gap-x-2 text-xs sm:text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><Icon name="visibility" size={15} />{t.guestPreviewTitle}.</span>
              <button type="button" onClick={promptSignup} className="min-h-9 font-bold text-primary hover:underline underline-offset-4 cursor-pointer">{t.createAccount}</button>
            </p>
          )}
        </header>

        {/* Tab Switcher */}
        <div role="tablist" aria-label={isEs ? 'Secciones de nutrición' : 'Nutrition sections'} className="w-full grid grid-cols-4 sm:flex gap-1 bg-card p-1 sm:p-1.5 rounded-3xl sm:rounded-full">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              role="tab"
              id={`nutrition-tab-${tab.id}`}
              aria-selected={shownTab === tab.id}
              aria-controls={`nutrition-panel-${tab.id}`}
              onClick={() => {
                if (isLocked(tab.id)) promptSignup();
                else setActiveTab(tab.id);
              }}
              aria-disabled={isLocked(tab.id) || undefined}
              className={`sm:flex-1 min-h-11 sm:min-h-12 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-2 px-1 sm:px-4 py-1.5 sm:py-0 rounded-2xl sm:rounded-full text-xs sm:text-[15px] leading-tight transition-colors text-center cursor-pointer ${
                shownTab === tab.id
                  ? 'bg-foreground text-background font-semibold'
                  : 'text-muted-foreground hover:text-foreground hover:bg-secondary'
              }`}
            >
              <Icon name={tab.icon} size={18} weight={shownTab === tab.id ? 'bold' : 'regular'} className="shrink-0" />
              <span className="inline-flex items-center justify-center gap-1 max-w-full">
                <span className="truncate max-sm:text-[11px]">{tab.id === 'analyze' && isEs ? (<><span className="sm:hidden">Analizar</span><span className="hidden sm:inline">{tab.label}</span></>) : tab.label}</span>
                {isLocked(tab.id) && <Icon name="lock" size={12} className="opacity-70 shrink-0" />}
              </span>
            </button>
          ))}
        </div>

        {/* === TODAY: PLATE FIRST, THEN TARGETS, WEIGHT & WHY === */}
        {shownTab === 'plate' && (
          <section role="tabpanel" id="nutrition-panel-plate" aria-labelledby="nutrition-tab-plate" tabIndex={0} className="w-full flex flex-col gap-4 sm:gap-6">
            {!isGuest && <DailyNutritionTip checkin={checkin} lang={lang} />}
            <PlateBuilder
              weightKg={userWeightKg}
              heightCm={userHeightCm}
              mealPlan={mealPlan}
              avoidNames={[...entriesToNames(avoid, isEs ? 'es' : 'en'), ...entriesToNames(allergies, isEs ? 'es' : 'en')]}
              language={language}
              onOpenTastes={showTastes}
              onLogToToday={isGuest || !savedAnalyses.available ? undefined : async (p) => {
                const ok = await savedAnalyses.save({
                  thumbnail: null,
                  raw: '',
                  result: {
                    name: p.label,
                    summary: '',
                    foods: [],
                    calories: { min: Math.round(p.calories), max: Math.round(p.calories) },
                    macros: {
                      protein: { min: Math.round(p.protein), max: Math.round(p.protein) },
                      carbs: { min: Math.round(p.carbs), max: Math.round(p.carbs) },
                      fat: { min: Math.round(p.fat), max: Math.round(p.fat) },
                    },
                    micronutrients: [],
                    score: null,
                    protein: null,
                    suggestions: [],
                  },
                });
                return Boolean(ok);
              }}
              onSaveAsRecipe={isGuest ? undefined : async (recipe) => {
                await library.addCustom(recipe);
              }}
            />
            {hideNumbers ? (
              !isGuest && waterHabit && (
                <TodayTargetsCard
                  targets={nutritionTargets}
                  calorieGoal={body.profile.calorieGoal}
                  intake={dayIntake}
                  waterGlasses={waterGlasses}
                  onAddWater={() => setWater(waterGlasses + 1)}
                  onRemoveWater={() => setWater(waterGlasses - 1)}
                  hideNumbers
                  language={language}
                />
              )
            ) : (
              <>
                <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,22rem)] gap-4 sm:gap-6 items-stretch">
                  <TodayTargetsCard
                    targets={nutritionTargets}
                    calorieGoal={body.profile.calorieGoal}
                    intake={dayIntake}
                    waterGlasses={waterHabit ? waterGlasses : null}
                    onAddWater={() => setWater(waterGlasses + 1)}
                    onRemoveWater={() => setWater(waterGlasses - 1)}
                    language={language}
                  />
                  <WeightCard
                    weightKg={userWeightKg}
                    onWeightChange={handleWeightChange}
                    heightCm={userHeightCm}
                    onHeightChange={handleHeightChange}
                    referenceKg={nutritionTargets.usesAdjustedWeight ? nutritionTargets.proteinReferenceKg : null}
                    lastLogged={lastLogged ?? null}
                    canSave={!isGuest && body.signedIn}
                    saving={bodyData.saving}
                    saved={weightSaved}
                    error={bodyData.error}
                    today={todayLocal()}
                    onSave={handleLogWeight}
                    onOpenProgress={isGuest ? undefined : () => router.push('/progress')}
                    language={language}
                  />
                </div>
                <details className="group bg-card rounded-3xl">
                  <summary className="flex items-center justify-between gap-3 px-5 sm:px-8 py-5 min-h-14 cursor-pointer list-none [&::-webkit-details-marker]:hidden rounded-3xl focus-visible:outline-2 focus-visible:outline-primary">
                    <div className="min-w-0">
                      <span className="block text-foreground text-base sm:text-lg font-semibold tracking-tight">
                        {isEs ? '¿Cómo calculamos estos objetivos?' : 'How do we calculate these targets?'}
                      </span>
                      <span className="block text-sm text-muted-foreground">
                        {isEs ? 'Base científica (ISSN y McMaster) para proteína, agua y energía' : 'Scientific basis (ISSN & McMaster) for protein, water and energy'}
                      </span>
                    </div>
                    <Icon name="expand_more" size={22} weight="bold" className="text-muted-foreground shrink-0 transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="border-t border-border">
                    <TargetsWhyCard targets={nutritionTargets} plan={mealPlan} weightKg={userWeightKg} showPmos={showPmos} language={language} />
                  </div>
                </details>
              </>
            )}
          </section>
        )}

        {/* === MY TASTES TAB === */}
        {shownTab === 'tastes' && (
          <div role="tabpanel" id="nutrition-panel-tastes" aria-labelledby="nutrition-tab-tastes" className="w-full flex flex-col gap-4 sm:gap-6">
          <FoodSyncNotice language={language} unsynced={foodPrefs.unsynced} conflict={foodPrefs.conflict} onResolve={foodPrefs.resolveConflict} />
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,30rem)] gap-4 sm:gap-6 items-start">
          <div className="flex flex-col gap-4 sm:gap-6 min-w-0 lg:sticky lg:top-6">
            {mealPlanCard}
            {ideasCard}
          </div>
          <FoodPreferencesPanel
            prefs={foodPrefs.prefs}
            language={language}
            onSetFood={foodPrefs.setFood}
            onSetAllergy={foodPrefs.setAllergy}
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
          </div>
        )}

        {/* === RECIPES TAB === */}
        {shownTab === 'recipes' && (
          <section role="tabpanel" id="nutrition-panel-recipes" aria-labelledby="nutrition-tab-recipes" className="w-full">
            <RecipesTab
              library={library}
              language={isEs ? 'es' : 'en'}
              isGuest={isGuest}
              hideNumbers={hideNumbers}
              likes={likes}
              avoid={avoid}
              allergies={allergies}
              proteinTarget={nutritionTargets.proteinGrams}
              today={todayIntake}
              pantryItems={pantryItems}
              lowEnergySuggested={checkin.log.energyLevel != null && checkin.log.energyLevel <= 2}
              frequentMeals={frequentMeals}
              onUseFrequentMeal={async (fm) => {
                try {
                  await logFrequentMealToPlan(fm, todayLocal(), fm.slot, 1);
                  setFrequentMeals((prev) => prev.map((x) => (x.id === fm.id ? { ...x, useCount: x.useCount + 1 } : x)));
                  setFrequentNotice(isEs ? `Añadida "${fm.title}" al plan de hoy.` : `Added "${fm.title}" to today's plan.`);
                  setTimeout(() => setFrequentNotice(null), 3500);
                } catch {
                  setFrequentNotice(isEs ? 'No se pudo añadir al plan.' : 'Could not add to plan.');
                  setTimeout(() => setFrequentNotice(null), 3500);
                }
              }}
              onDeleteFrequentMeal={async (id) => {
                try {
                  await deleteFrequentMeal(id);
                  setFrequentMeals((prev) => prev.filter((x) => x.id !== id));
                } catch {
                  /* ignore */
                }
              }}
              onOpen={(r) => setOpenRecipeId(r.id)}
              onGenerate={() => (isGuest ? promptSignup() : setShowGenerator(true))}
              onNewRecipe={() => setShowRecipeForm(true)}
              phaseSection={!cycleInfo?.paused && phasePicks.length > 0 && (
                <div
                  data-phase={phaseReliable ? phaseKey : undefined}
                  className={`${phaseReliable ? 'bg-phase-soft' : 'bg-rosa-soft/70'} rounded-3xl p-3 sm:p-6 flex flex-col gap-3 sm:gap-4`}
                >
                  <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-foreground text-lg sm:text-xl font-semibold">
                        {phaseReliable
                          ? (isGuest
                            ? (isEs ? `Recetas para la fase ${phaseDisplay}` : `Recipes for the ${phase} phase`)
                            : (isEs ? `Para tu fase ${phaseDisplay}` : `For your ${phase} phase`))
                          : symptomFocus.heading}
                      </h3>
                      {!phaseReliable && !symptomFocus.hasSymptoms && !isGuest && (
                        <Link
                          href="/log#log-card-symptoms"
                          className="inline-flex items-center gap-1 min-h-9 px-3 rounded-full bg-card text-vino text-xs font-semibold hover:bg-muted transition-colors shrink-0"
                        >
                          <Icon name="monitor_heart" size={14} />
                          {isEs ? 'Registrar síntomas' : 'Log symptoms'}
                        </Link>
                      )}
                    </div>
                    <div ref={phaseTagsRef} className="flex flex-wrap gap-1.5">
                      {(phaseReliable ? phaseFocus.nutrients : symptomFocus.nutrients).map((n) => (
                        <span
                          key={n.en}
                          title={phaseReliable ? phaseFocus.why[lang] : symptomFocus.why}
                          className={`text-xs font-semibold px-2.5 py-1 rounded-full bg-card/80 shrink-0 whitespace-nowrap cursor-help ${phaseReliable ? 'text-phase' : 'text-vino'}`}
                        >
                          {n[lang]}
                        </span>
                      ))}
                    </div>
                  </div>
                  <PhaseRecipePicks carousel onScrollProgress={(p) => { const el = phaseTagsRef.current; if (el) el.scrollLeft = p * (el.scrollWidth - el.clientWidth); }} matches={phasePicks} onOpen={(r) => setOpenRecipeId(r.id)} />
                </div>
              )}
            />
          </section>
        )}

        {/* === ANALYZE PLATE TAB === */}
        {shownTab === 'analyze' && (() => {
          const history = !isGuest && savedAnalyses.available ? savedAnalyses.items : [];
          const hasLive = analysis.loading || !!analysis.result || (!hideNumbers && !!analysis.raw);
          const showLive = hasLive && (selectedAnalysis === 'live' || history.length === 0);
          const savedItem = showLive ? null : history.find((i) => i.id === selectedAnalysis) ?? history[0] ?? null;
          const savedItemResult = savedItem ? savedResult(savedItem) : null;
          const saveRecipe = isGuest ? undefined : (result: MealAnalysis) => async () => {
            await library.addCustom(mealAnalysisToRecipe(result, isEs ? 'es' : 'en', hideNumbers));
          };
          const isToday = (iso: string) => {
            const d = new Date(iso);
            return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` === todayLocal();
          };
          const removeSaved = (id: string) => { savedAnalyses.remove(id); setSelectedAnalysis(null); };
          const segment = 'min-h-12 px-2 sm:px-3 w-full inline-flex items-center justify-center gap-2 rounded-full text-sm text-muted-foreground transition-colors peer-checked:bg-foreground peer-checked:text-background peer-checked:font-semibold peer-focus-visible:ring-2 peer-focus-visible:ring-primary';
          const dropzone = 'w-full border-2 border-dashed border-border rounded-2xl p-6 sm:p-12 flex flex-col items-center gap-3 text-center hover:border-primary/50 hover:bg-primary/5 transition-all cursor-pointer disabled:cursor-default disabled:opacity-60';
          const primaryBtn = 'w-full bg-primary hover:bg-primary/90 text-primary-foreground font-semibold min-h-14 py-3 rounded-full transition-all flex items-center justify-center gap-2 disabled:opacity-40';
          const panel = 'bg-card rounded-2xl sm:rounded-3xl border border-border p-4 sm:p-7 flex flex-col';

          return (
          <section role="tabpanel" id="nutrition-panel-analyze" aria-labelledby="nutrition-tab-analyze" tabIndex={0} className="w-full grid grid-cols-1 lg:grid-cols-2 lg:grid-rows-[auto_1fr] gap-4 sm:gap-6 items-start">
            {/* Input: photo, barcode or text */}
            <div className="flex flex-col gap-4 min-w-0 lg:col-start-1 lg:row-start-1">
              <div className={`${panel} gap-5`}>
                <div>
                  <h3 className="text-foreground text-lg sm:text-xl font-semibold text-balance">{isEs ? 'Analiza tu comida o producto' : 'Analyze your meal or product'}</h3>
                  <p className="text-muted-foreground text-sm">{isEs ? 'Elige cómo quieres registrarla' : 'Choose how you want to log it'}</p>
                </div>

                <fieldset disabled={analysis.loading} className="grid grid-cols-3 gap-1 rounded-full bg-secondary p-1.5">
                  <legend className="sr-only">{isEs ? 'Modo de registro' : 'Logging mode'}</legend>
                  {([
                    ['photo', 'photo_camera', isEs ? 'Foto' : 'Photo'],
                    ['barcode', 'barcode', isEs ? 'Código de barras' : 'Barcode'],
                    ['text', 'edit', isEs ? 'Escribir' : 'Write'],
                  ] as const).map(([mode, icon, label]) => (
                    <label key={mode} className="cursor-pointer min-w-0">
                      <input type="radio" name="meal-mode" value={mode} checked={analysisMode === mode}
                        onChange={() => setAnalysisMode(mode)} className="peer sr-only" />
                      <span className={segment}>
                        <Icon name={icon} size={18} className="hidden min-[400px]:inline-block" />
                        <span className="truncate">{label}</span>
                      </span>
                    </label>
                  ))}
                </fieldset>

                {analysisMode === 'text' && (
                  <form method="post" action="/api/food/text-analyze" onSubmit={handleTextAnalyze} aria-labelledby="meal-description-label" className="flex flex-col gap-3">
                    <label id="meal-description-label" htmlFor="meal-description" className="text-sm font-semibold">{isEs ? '¿Qué comiste?' : 'What did you eat?'}</label>
                    <textarea id="meal-description" name="description" required maxLength={600} rows={4}
                      value={mealDescription} onChange={(event) => setMealDescription(event.target.value)}
                      aria-describedby="meal-description-hint" className="rounded-2xl border border-border bg-background p-4 text-base"
                      placeholder={isEs ? 'Ej. Pollo, brócoli al vapor y medio camote' : 'E.g. Chicken, steamed broccoli and half a sweet potato'} />
                    <p id="meal-description-hint" className="text-sm text-muted-foreground">{isEs ? 'Incluye las porciones que recuerdes. También puedes usar el dictado de tu teclado.' : 'Include any portions you remember. You can also use your keyboard’s dictation.'}</p>
                    <button type="submit" disabled={analysis.loading || !mealDescription.trim()} className={primaryBtn}>
                      <Icon name={analysis.loading ? 'progress_activity' : 'auto_awesome'} size={20} className={analysis.loading ? 'animate-spin' : ''} />
                      {analysis.loading ? (isEs ? 'Analizando…' : 'Analyzing…') : (isEs ? 'Analizar comida' : 'Analyze meal')}
                    </button>
                  </form>
                )}

                {analysisMode === 'barcode' && (
                  <button type="button" onClick={() => setIsBarcodeOpen(true)} disabled={analysis.loading} className={dropzone}>
                    <Icon name={analysis.loading ? 'progress_activity' : 'barcode'} size={44} className={`text-muted-foreground ${analysis.loading ? 'animate-spin' : ''}`} />
                    <span className="text-foreground/80 font-medium">{analysis.loading ? (isEs ? 'Buscando el producto…' : 'Looking up the product…') : (isEs ? 'Toca para escanear el código de barras' : 'Tap to scan the barcode')}</span>
                    <span className="text-muted-foreground text-sm">{isEs ? 'Usa la cámara de tu dispositivo' : 'Uses your device camera'}</span>
                  </button>
                )}

                <div hidden={analysisMode !== 'photo'} className={analysisMode === 'photo' ? 'flex flex-col gap-4' : ''}>
                  <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                  {previewImage ? (
                    <div className="relative rounded-2xl overflow-hidden border border-border">
                      <img src={previewImage} alt={isEs ? 'Vista previa de tu comida' : 'Meal preview'} className="w-full max-h-[400px] object-cover" />
                      <button
                        type="button"
                        onClick={() => { setPreviewImage(null); if (fileInputRef.current) fileInputRef.current.value = ''; }}
                        aria-label={isEs ? 'Quitar foto' : 'Remove photo'}
                        className="absolute top-3 right-3 bg-black/60 text-white size-11 inline-flex items-center justify-center rounded-full hover:bg-black/80 transition-colors"
                      >
                        <Icon name="close" size={20} />
                      </button>
                    </div>
                  ) : (
                    <button type="button" onClick={() => fileInputRef.current?.click()} className={dropzone}>
                      <Icon name="add_a_photo" size={44} className="text-muted-foreground" />
                      <span className="text-foreground/80 font-medium">{isEs ? 'Toca para subir una foto de tu comida' : 'Tap to upload a photo of your meal'}</span>
                      <span className="text-muted-foreground text-sm">{isEs ? 'JPG o PNG de hasta 10 MB' : 'JPG or PNG up to 10 MB'}</span>
                    </button>
                  )}
                  <button type="button" onClick={handleAnalyze} disabled={!previewImage || analysis.loading} className={primaryBtn}>
                    <Icon name={analysis.loading ? 'progress_activity' : 'auto_awesome'} size={20} className={analysis.loading ? 'animate-spin' : ''} />
                    {analysis.loading ? (isEs ? 'Analizando con IA…' : 'Analyzing with AI…') : (isEs ? 'Analizar nutrición' : 'Analyze nutrition')}
                  </button>
                </div>

                <p className="text-sm text-muted-foreground text-pretty">
                  {isEs ? 'Es una estimación educativa basada en lo que se ve o escribes. Las respuestas de cada cuerpo varían.' : 'An educational estimate based on what is visible or what you write. Every body responds differently.'}
                </p>
              </div>

              {analysis.error && (
                <div role="alert" className="p-4 bg-destructive/10 text-destructive rounded-2xl border border-destructive/20 text-sm">
                  {analysis.error}
                </div>
              )}

              {analysisSaved !== null && !analysis.loading && (
                <p role="status" className={`inline-flex items-center gap-1.5 text-sm font-medium ${analysisSaved ? 'text-leaf' : 'text-destructive'}`}>
                  <Icon name={analysisSaved ? 'check' : 'close'} size={16} weight="bold" />
                  {analysisSaved
                    ? (isEs ? 'Guardado en tus análisis' : 'Saved to your analyses')
                    : (isEs ? 'No se pudo guardar este análisis' : 'Could not save this analysis')}
                </p>
              )}
            </div>

            {/* Detail of the selected analysis */}
            <div ref={analysisDetailRef} className="min-w-0 scroll-mt-4 lg:col-start-2 lg:row-start-1 lg:row-span-2">
              {showLive ? (
                analysis.loading ? (
                  <div role="status" className={`${panel} gap-6`}>
                    <div className="flex flex-col gap-2">
                      <div className="h-7 w-2/3 rounded-full bg-secondary animate-pulse" />
                      <div className="h-4 w-1/3 rounded-full bg-secondary animate-pulse" />
                    </div>
                    {liveImage
                      ? <img src={liveImage} alt="" className="w-full aspect-[16/9] max-h-80 rounded-2xl object-cover opacity-70" />
                      : <div className="w-full aspect-[16/9] max-h-80 rounded-2xl bg-secondary animate-pulse" />}
                    <p className="inline-flex items-center justify-center gap-2 text-sm text-muted-foreground">
                      <Icon name="progress_activity" size={18} className="animate-spin" />
                      {isEs ? 'Analizando tu comida…' : 'Analyzing your meal…'}
                    </p>
                    <div className="h-32 rounded-2xl bg-secondary animate-pulse" />
                  </div>
                ) : analysis.result ? (
                  <MealAnalysisResult
                    key="live"
                    result={analysis.result}
                    isEs={isEs}
                    pmos={showPmos}
                    image={liveImage}
                    onAddToDay={isGuest || !savedAnalyses.available ? undefined : async () => {
                      const thumbnail = liveImage ? await makeThumbnail(liveImage) : null;
                      const saved = await savedAnalyses.save({ thumbnail, result: analysis.result, raw: '' });
                      if (saved) { setAnalysisSaved(true); setSelectedAnalysis(null); }
                      return saved;
                    }}
                    onSaveRecipe={saveRecipe?.(analysis.result)}
                  />
                ) : (
                  /* Fallback when the reply could not be read as structured data. */
                  <div className={`${panel} gap-4`}>
                    <h3 className="text-foreground text-lg sm:text-xl font-semibold text-balance">{isEs ? 'Resultados del análisis' : 'Analysis results'}</h3>
                    <p className="text-sm text-muted-foreground whitespace-pre-line text-pretty">{hideNumbers ? (isEs ? 'Vista previa no disponible' : 'Preview unavailable') : analysis.raw}</p>
                  </div>
                )
              ) : savedItem && savedItemResult ? (
                <MealAnalysisResult
                  key={savedItem.id}
                  result={savedItemResult}
                  isEs={isEs}
                  pmos={showPmos}
                  image={savedItem.thumbnail}
                  when={formatAnalysisWhen(savedItem.created_at, isEs)}
                  onDelete={() => removeSaved(savedItem.id)}
                  inToday={isToday(savedItem.created_at)}
                  // A meal from another day is logged again with today's date, so it counts toward today.
                  onAddToDay={async () => {
                    const saved = await savedAnalyses.save({ thumbnail: savedItem.thumbnail, result: savedItemResult, raw: '' });
                    if (saved) setSelectedAnalysis(null);
                    return saved;
                  }}
                  onSaveRecipe={saveRecipe?.(savedItemResult)}
                />
              ) : savedItem ? (
                <div className={`${panel} gap-4`}>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-foreground text-lg sm:text-xl font-semibold">{formatAnalysisWhen(savedItem.created_at, isEs)}</h3>
                    <button type="button" onClick={() => removeSaved(savedItem.id)} aria-label={isEs ? 'Borrar análisis' : 'Delete analysis'}
                      className="shrink-0 size-12 inline-flex items-center justify-center rounded-full bg-secondary text-muted-foreground hover:text-destructive hover:bg-destructive/10">
                      <Icon name="delete" size={20} />
                    </button>
                  </div>
                  <p className="text-sm text-muted-foreground whitespace-pre-line text-pretty">{hideNumbers ? (isEs ? 'Vista previa no disponible' : 'Preview unavailable') : savedItem.raw}</p>
                </div>
              ) : (
                <div className="bg-card rounded-2xl sm:rounded-3xl border border-dashed border-border p-8 sm:p-12 flex flex-col items-center gap-3 text-center">
                  <span className="size-14 rounded-full bg-secondary grid place-items-center">
                    <Icon name="meal_ideas" size={26} className="text-muted-foreground" />
                  </span>
                  <h3 className="text-foreground text-lg font-semibold text-balance">{isEs ? 'Aquí verás el análisis de tu comida' : 'Your meal analysis shows up here'}</h3>
                  <p className="text-sm text-muted-foreground text-pretty max-w-sm">
                    {isEs ? 'Sube una foto, escanea un producto o escribe lo que comiste para ver su puntaje, macros e ideas para la próxima.' : 'Upload a photo, scan a product or write what you ate to see its score, macros and ideas for next time.'}
                  </p>
                </div>
              )}
            </div>

            {(history.length > 0 || (!isGuest && showPmos && !hideNumbers)) && (
              <div className="min-w-0 lg:col-start-1 lg:row-start-2 flex flex-col gap-4 sm:gap-6">
                {history.length > 0 && (
                  <SavedMealAnalyses
                    items={history}
                    isEs={isEs}
                    selectedId={showLive ? null : savedItem?.id ?? null}
                    onSelect={selectSavedAnalysis}
                  />
                )}
                {!isGuest && showPmos && !hideNumbers && <PostMealGlucoseTrendsCard isEs={isEs} />}
              </div>
            )}
          </section>
          );
        })()}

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
          avoid={avoid}
          allergies={allergies}
          onSaveFrequent={isGuest ? undefined : async (recipe) => {
            const h = new Date().getHours();
            const slot = h < 11 ? 'breakfast' : h < 16 ? 'lunch' : h < 18 ? 'snack' : 'dinner';
            const created = await saveFrequentMeal({
              slot,
              title: recipe.title,
              ingredients: recipe.ingredients,
              readyInMinutes: recipe.readyInMinutes,
              recipeId: recipe.id,
            });
            if (created) {
              setFrequentMeals((prev) => [created, ...prev]);
              setFrequentNotice(isEs ? `"${recipe.title}" guardada en comidas habituales.` : `"${recipe.title}" saved to frequent meals.`);
              setTimeout(() => setFrequentNotice(null), 3500);
            }
          }}
        />
      )}
      {frequentNotice && (
        <div role="status" className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-full bg-foreground text-background text-sm font-medium">
          {frequentNotice}
        </div>
      )}
      {showGenerator && !isGuest && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setShowGenerator(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="ai-recipe-title"
          data-phase={phaseReliable ? phaseKey : undefined}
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
              {!cycleInfo?.paused && (
                <div className={`${phaseReliable ? 'bg-phase-soft' : 'bg-rosa-soft/70'} rounded-xl p-4 flex flex-col gap-2`}>
                  <p className={`${phaseReliable ? 'text-phase' : 'text-vino'} text-sm font-semibold`}>
                    {phaseReliable ? (isEs ? `Fase ${phaseDisplay}` : `${phase} phase`) : symptomFocus.badge}
                  </p>
                  <p className="text-foreground/90 text-sm text-pretty">
                    {phaseReliable ? phaseFocus.why[lang] : symptomFocus.why}
                  </p>
                </div>
              )}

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
                    <p className="text-sm text-muted-foreground mb-2">
                      {phaseReliable
                        ? (isEs ? 'Ideas para tu fase, toca para añadir' : 'Ideas for your phase, tap to add')
                        : symptomFocus.hasSymptoms
                          ? (isEs ? 'Ideas según tus síntomas, toca para añadir' : 'Ideas for your symptoms, tap to add')
                          : (isEs ? 'Ideas para glucosa estable, toca para añadir' : 'Ideas for steady blood sugar, tap to add')}
                    </p>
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

              {/* Tastes & Allergies */}
              {(likes.length > 0 || avoid.length > 0 || allergies.length > 0) ? (
                <div className="bg-secondary/40 rounded-xl p-4 border border-border/50 text-sm flex flex-col gap-1.5">
                  {allergies.length > 0 && (
                    <p className="text-destructive font-medium flex flex-wrap items-center gap-1">
                      <Icon name="warning" size={16} className="shrink-0" />
                      <strong>{isEs ? 'Alergias (bloqueo estricto): ' : 'Allergies (strict block): '}</strong>
                      {entriesToNames(allergies, language).join(', ')}
                    </p>
                  )}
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
  if (!authReady) {
    return (
      <div className="flex-1 overflow-y-auto h-full relative scrollbar-hide">
        <div className="flex flex-col w-full max-w-page mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-8 gap-4 sm:gap-8 pb-36">
          <div className="h-10 w-48 rounded-2xl bg-card animate-pulse" />
          <div className="h-14 w-full rounded-full bg-card animate-pulse" />
          <div className="h-64 w-full rounded-3xl bg-card animate-pulse" />
        </div>
      </div>
    );
  }
  return <NutritionInner key={userId ?? 'guest'} userId={userId} />;
};
export default Nutrition;
