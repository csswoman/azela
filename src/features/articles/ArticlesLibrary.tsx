'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Barbell,
  BookmarkSimple,
  Check,
  ChartLineUp,
  Drop,
  FlowerLotus,
  ForkKnife,
  MagnifyingGlass,
  Moon,
  SquaresFour,
  UsersThree,
  X,
  type Icon as PhosphorIcon,
} from '@phosphor-icons/react';
import { useLanguage } from '@/i18n/LanguageContext';
import { getInAppArticles, getInAppArticleById } from '@/services/articlesService';
import type { InAppArticle, ArticleCategory, ArticleAudience } from '@/types/articles';
import { useCycleInfo } from '@/hooks/useCycleInfo';
import { useGuest } from '@/hooks/useGuest';
import { useCycleProfile, useOnboardingAnswers } from '@/hooks/useOnboardingAnswers';
import { usesHormonalContraception } from '@/features/setup/onboarding';
import { phaseIsUnreliable } from '@/lib/today/dailyPlan';
import { CyclePhase } from '@/types';

const PAGE_SIZE = 9;

type Lang = 'es' | 'en';
type CategoryKey = ArticleCategory | 'all';
type AudienceKey = ArticleAudience | 'all';

const CATEGORY_ICONS: Record<CategoryKey, PhosphorIcon> = {
  all: SquaresFour,
  training: Barbell,
  nutrition: ForkKnife,
  pmos: FlowerLotus,
  recovery: Moon,
  tracking: ChartLineUp,
};

// One article per phase for the "for your phase" spotlight; guests and unknown phases get the intro.
const PHASE_FEATURE: Record<string, { id: string; es: string; en: string }> = {
  [CyclePhase.MENSTRUAL]: { id: 'menstruacion-entrenar-segun-sientes', es: 'Para tu fase menstrual', en: 'For your menstrual phase' },
  [CyclePhase.FOLLICULAR]: { id: 'fase-folicular-rendimiento', es: 'Para tu fase folicular', en: 'For your follicular phase' },
  [CyclePhase.OVULATION]: { id: 'ovulacion-rendimiento-cuidado', es: 'Para tu ovulación', en: 'For your ovulation' },
  [CyclePhase.LUTEAL]: { id: 'fase-lutea-progresar', es: 'Para tu fase lútea', en: 'For your luteal phase' },
};
const DEFAULT_FEATURE = { id: 'ciclo-y-entrenamiento', es: 'Para empezar', en: 'Start here' };

const READING_PATHS = {
  pmos: {
    es: 'Entiende tu ciclo con PMOS',
    en: 'Understand your cycle with PMOS',
    ids: ['fases-del-ciclo-guia-completa', 'mapa-cuatro-fases', 'resistencia-insulina-motor-sop', 'la-masa-muscular-importa-pmos'],
  },
  regular: {
    es: 'Entrena a favor de tu ciclo',
    en: 'Train with your cycle',
    ids: ['mapa-cuatro-fases', 'ciclo-y-entrenamiento', 'fase-folicular-rendimiento', 'fase-lutea-progresar'],
  },
} as const;

function ArticleImage({ src, className }: { src: string; className?: string }) {
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      className={className}
      onError={(e) => {
        const img = e.currentTarget;
        if (!img.src.endsWith('/exercise-fallback.png')) img.src = '/exercise-fallback.png';
      }}
    />
  );
}

interface LibraryProps {
  read: string[];
  saved: string[];
  onToggleSaved: (id: string) => void;
  onSelect: (article: InAppArticle) => void;
  initialCategory?: CategoryKey;
}

export default function ArticlesLibrary({ read, saved, onToggleSaved, onSelect, initialCategory = 'all' }: LibraryProps) {
  const { language, t } = useLanguage();
  const lang = language as Lang;
  const isEs = lang === 'es';

  const [category, setCategory] = useState<CategoryKey>(initialCategory);
  const [audience, setAudience] = useState<AudienceKey>('all');
  const [query, setQuery] = useState('');
  const [savedOnly, setSavedOnly] = useState(false);
  const [visible, setVisible] = useState(PAGE_SIZE);

  useEffect(() => setCategory(initialCategory), [initialCategory]);
  // A new filter starts again from the first page.
  useEffect(() => setVisible(PAGE_SIZE), [category, audience, query, savedOnly]);

  // Spotlight: an article matched to the current phase when the phase can be trusted.
  const { cycleInfo } = useCycleInfo();
  const { isGuest } = useGuest();
  const answers = useOnboardingAnswers();
  const profile = useCycleProfile();
  const phaseReliable =
    !isGuest && !!cycleInfo && !cycleInfo.paused && !phaseIsUnreliable({ ...cycleInfo, hormonal: usesHormonalContraception(answers) });
  const featureMeta = (phaseReliable && cycleInfo && PHASE_FEATURE[cycleInfo.phase]) || DEFAULT_FEATURE;
  const featured = getInAppArticleById(featureMeta.id);

  // Reading path follows the audience filter, otherwise the user's own cycle profile.
  const pathKey: keyof typeof READING_PATHS =
    audience === 'pmos' || (audience === 'all' && profile === 'pmos') ? 'pmos' : 'regular';
  const path = READING_PATHS[pathKey];
  const pathArticles = path.ids.map((id) => getInAppArticleById(id)).filter((a): a is InAppArticle => !!a);
  const pathMinutes = pathArticles.reduce((sum, a) => sum + a.readTimeMinutes, 0);
  const pathDone = pathArticles.filter((a) => read.includes(a.id)).length;

  const categories: { key: CategoryKey; label: string }[] = [
    { key: 'all', label: t.filterAll },
    { key: 'training', label: t.filterTraining },
    { key: 'nutrition', label: t.filterNutrition },
    { key: 'pmos', label: t.filterPmos },
    { key: 'recovery', label: t.filterRecovery },
    { key: 'tracking', label: t.filterTracking },
  ];
  const categoryLabel = (key: ArticleCategory) => categories.find((c) => c.key === key)?.label ?? key;

  const audiences: { key: AudienceKey; label: string; icon: PhosphorIcon }[] = [
    { key: 'all', label: t.allAudiences, icon: UsersThree },
    { key: 'regular', label: t.forRegularCycle, icon: Drop },
    { key: 'pmos', label: t.forPmos, icon: FlowerLotus },
  ];

  // Everything except the category, so each chip can show how many articles it would leave.
  const baseArticles = useMemo(() => {
    const list = getInAppArticles(lang, { audience, query });
    return savedOnly ? list.filter((a) => saved.includes(a.id)) : list;
  }, [lang, audience, query, savedOnly, saved]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: baseArticles.length };
    for (const a of baseArticles) c[a.category] = (c[a.category] ?? 0) + 1;
    return c;
  }, [baseArticles]);

  const articles = category === 'all' ? baseArticles : baseArticles.filter((a) => a.category === category);
  const shown = articles.slice(0, visible);
  const showSpotlight = !query.trim() && category === 'all' && !savedOnly && !!featured;

  const resetFilters = () => {
    setQuery('');
    setCategory('all');
    setAudience('all');
    setSavedOnly(false);
  };

  const countLabel = (n: number) =>
    isEs ? `${n} ${n === 1 ? 'artículo' : 'artículos'}` : `${n} ${n === 1 ? 'article' : 'articles'}`;

  return (
    <div className="max-w-page mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-5 animate-fade-in relative">
      <header className="flex flex-col gap-1 max-w-2xl">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight leading-tight font-display text-balance">
          {isEs ? 'Guía de salud femenina' : 'Female health guide'}
        </h1>
        <p className="text-sm sm:text-base text-muted-foreground leading-relaxed text-pretty">
          {isEs
            ? 'Artículos para entender tu ciclo, entrenar y comer a tu ritmo, con ciclo regular o con PMOS'
            : 'Articles to understand your cycle, train and eat at your pace, with a regular cycle or with PMOS'}
        </p>
      </header>

      {/* Toolbar */}
      <section className="bg-card rounded-[1.75rem] p-3 sm:p-4 space-y-3 shadow-xs">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1 min-w-0">
            <MagnifyingGlass aria-hidden size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isEs ? 'Busca artículos, temas o síntomas' : 'Search articles, topics or symptoms'}
              aria-label={t.searchArticles}
              className="w-full h-12 pl-12 pr-11 rounded-full bg-muted/60 text-foreground text-sm sm:text-base focus:outline-none focus:ring-2 focus:ring-blossom/40 transition-all placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label={isEs ? 'Borrar búsqueda' : 'Clear search'}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 size-9 grid place-items-center rounded-full text-muted-foreground hover:text-foreground"
              >
                <X aria-hidden size={18} />
              </button>
            )}
          </div>

          <div className="flex gap-3 min-w-0">
            <div
              role="group"
              aria-label={isEs ? 'Tipo de ciclo' : 'Cycle type'}
              className="flex items-center gap-1 p-1 rounded-full bg-muted/60 min-w-0 overflow-x-auto scrollbar-none"
            >
              {audiences.map(({ key, label, icon: AudienceIcon }) => {
                const active = audience === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setAudience(key)}
                    aria-pressed={active}
                    className={`h-10 px-4 inline-flex items-center gap-2 rounded-full text-sm whitespace-nowrap transition-colors ${
                      active ? 'bg-foreground text-background font-semibold' : 'text-muted-foreground hover:text-foreground font-medium'
                    }`}
                  >
                    <AudienceIcon aria-hidden size={18} weight={active ? 'fill' : 'regular'} />
                    {label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setSavedOnly((v) => !v)}
              aria-pressed={savedOnly}
              className={`h-12 px-5 shrink-0 inline-flex items-center gap-2 rounded-full text-sm font-semibold whitespace-nowrap transition-colors ${
                savedOnly ? 'bg-blossom-soft text-foreground ring-1 ring-blossom/50' : 'bg-muted/60 text-foreground hover:bg-muted'
              }`}
            >
              <BookmarkSimple aria-hidden size={18} weight={savedOnly ? 'fill' : 'regular'} className={savedOnly ? 'text-blossom' : ''} />
              {isEs ? 'Guardados' : 'Saved'}
              <span className="tabular-nums">· {saved.length}</span>
            </button>
          </div>
        </div>

        {/* Categories with counts */}
        <div className="flex items-center gap-2 overflow-x-auto scrollbar-none -mx-1 px-1 py-0.5">
          {categories.map(({ key, label }) => {
            const active = category === key;
            const CatIcon = CATEGORY_ICONS[key];
            const n = counts[key] ?? 0;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setCategory(key)}
                aria-pressed={active}
                className={`h-11 pl-4 pr-2 inline-flex items-center gap-2 rounded-full text-sm whitespace-nowrap border transition-colors ${
                  active
                    ? 'bg-blossom-soft border-blossom/60 text-foreground font-semibold'
                    : 'bg-card border-border/80 text-foreground/80 hover:text-foreground hover:border-border font-medium'
                }`}
              >
                <CatIcon aria-hidden size={18} />
                <span>{label}</span>
                <span
                  className={`min-w-[1.75rem] h-7 px-1.5 grid place-items-center rounded-full text-xs tabular-nums ${
                    active ? 'bg-card text-foreground font-bold' : 'bg-muted/70 text-muted-foreground'
                  }`}
                >
                  {n}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Spotlight + reading path */}
      {showSpotlight && featured && (
        <section className="grid grid-cols-1 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-5">
          <article className="group relative bg-card rounded-[1.75rem] overflow-hidden grid sm:grid-cols-2 shadow-xs">
            <div className="relative aspect-[16/10] sm:aspect-auto sm:min-h-[22rem] bg-muted overflow-hidden">
              <ArticleImage
                src={featured.imageUrl}
                className="absolute inset-0 w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
              />
            </div>
            <div className="p-6 sm:p-8 flex flex-col justify-center gap-4">
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-leaf">{featureMeta[lang]}</p>
              <h2 className="font-display text-2xl sm:text-[1.9rem] font-bold leading-[1.15] tracking-tight text-foreground text-balance">
                {featured[lang].title}
              </h2>
              <p className="text-base text-muted-foreground leading-relaxed text-pretty line-clamp-3">{featured[lang].summary}</p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => onSelect(featured)}
                  className="h-12 px-6 inline-flex items-center rounded-full bg-primary text-primary-foreground text-base font-bold hover:brightness-95 transition after:absolute after:inset-0 after:content-['']"
                >
                  {isEs ? 'Leer' : 'Read'} · {featured.readTimeMinutes} min
                </button>
                <span className="text-sm text-muted-foreground">{categoryLabel(featured.category)}</span>
              </div>
            </div>
          </article>

          {pathArticles.length > 0 && (
            <aside className="bg-card rounded-[1.75rem] p-6 sm:p-7 flex flex-col gap-4 shadow-xs">
              <div className="space-y-1">
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">
                  {isEs ? 'Ruta de lectura' : 'Reading path'}
                </p>
                <h2 className="font-display text-xl font-bold text-foreground text-balance">{path[lang]}</h2>
                <p className="text-sm text-muted-foreground">
                  {countLabel(pathArticles.length)} · {isEs ? `unos ${pathMinutes} minutos` : `about ${pathMinutes} minutes`}
                </p>
              </div>
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={pathArticles.length}
                aria-valuenow={pathDone}
                aria-label={isEs ? `${pathDone} de ${pathArticles.length} leídos` : `${pathDone} of ${pathArticles.length} read`}
                className="h-2 rounded-full bg-muted overflow-hidden"
              >
                <div className="h-full rounded-full bg-blossom transition-[width] duration-500" style={{ width: `${(pathDone / pathArticles.length) * 100}%` }} />
              </div>
              <ol className="flex flex-col gap-1">
                {pathArticles.map((a) => {
                  const done = read.includes(a.id);
                  return (
                    <li key={a.id}>
                      <button
                        type="button"
                        onClick={() => onSelect(a)}
                        className="w-full flex items-center gap-3 py-2.5 text-left rounded-xl group/item"
                      >
                        {done ? (
                          <span className="size-8 shrink-0 grid place-items-center rounded-full bg-leaf text-card">
                            <Check aria-hidden size={16} weight="bold" />
                          </span>
                        ) : (
                          <span className="size-8 shrink-0 grid place-items-center rounded-full bg-muted/70 text-muted-foreground group-hover/item:text-foreground transition-colors">
                            <ArrowRight aria-hidden size={14} />
                          </span>
                        )}
                        <span
                          className={`text-sm sm:text-[0.95rem] leading-snug line-clamp-2 ${
                            done
                              ? 'text-muted-foreground line-through'
                              : 'font-semibold text-foreground group-hover/item:text-blossom transition-colors'
                          }`}
                        >
                          {done && <span className="sr-only">{isEs ? 'Leído: ' : 'Read: '}</span>}
                          {a[lang].title.split(':')[0]}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </aside>
          )}
        </section>
      )}

      {/* Grid */}
      <div className="flex items-baseline justify-between gap-3 pt-2 px-1">
        <h2 className="font-display text-xl font-bold text-foreground">
          {savedOnly
            ? isEs ? 'Tus guardados' : 'Your saved articles'
            : category === 'all'
              ? isEs ? 'Todos los artículos' : 'All articles'
              : categoryLabel(category)}
        </h2>
        <p className="text-sm text-muted-foreground shrink-0" aria-live="polite">{countLabel(articles.length)}</p>
      </div>

      {articles.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {shown.map((article) => {
            const content = article[lang];
            const isSaved = saved.includes(article.id);
            return (
              <article
                key={article.id}
                className="group relative bg-card rounded-[1.75rem] overflow-hidden shadow-xs hover:shadow-md transition-shadow duration-300 flex flex-col"
              >
                <div className="relative aspect-[2/1] w-full overflow-hidden bg-muted">
                  <ArticleImage
                    src={article.imageUrl}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  {article.targetAudience === 'pmos' && (
                    <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-card/90 backdrop-blur-md text-leaf text-sm font-semibold">
                      <FlowerLotus aria-hidden size={16} />
                      {t.forPmos}
                    </span>
                  )}
                </div>

                <div className="p-6 flex-1 flex flex-col gap-2.5">
                  <p className="text-sm text-muted-foreground">
                    {categoryLabel(article.category)} · {article.readTimeMinutes} {t.readTime}
                  </p>
                  <h3 className="text-lg sm:text-xl font-bold text-foreground leading-snug line-clamp-2 text-balance group-hover:text-blossom transition-colors">
                    <button
                      type="button"
                      onClick={() => onSelect(article)}
                      className="text-left focus-visible:outline-none after:absolute after:inset-0 after:content-[''] after:rounded-[1.75rem] focus-visible:after:ring-2 focus-visible:after:ring-blossom/50"
                    >
                      {content.title}
                    </button>
                  </h3>
                  <p className="text-sm sm:text-base text-muted-foreground line-clamp-2 leading-relaxed">{content.summary}</p>
                  <span className="mt-auto pt-2 text-sm sm:text-base text-blossom font-semibold inline-flex items-center gap-1">
                    {t.readArticle}
                    <ArrowRight aria-hidden size={16} className="group-hover:translate-x-0.5 transition-transform" />
                  </span>
                </div>

                {/* Above the card-wide link so it stays clickable */}
                <button
                  type="button"
                  onClick={() => onToggleSaved(article.id)}
                  aria-pressed={isSaved}
                  aria-label={isSaved ? (isEs ? 'Quitar de guardados' : 'Remove from saved') : (isEs ? 'Guardar artículo' : 'Save article')}
                  className="absolute top-3 right-3 z-10 size-12 grid place-items-center rounded-full bg-card/90 backdrop-blur-md text-foreground shadow-sm hover:scale-105 transition-transform"
                >
                  <BookmarkSimple aria-hidden size={22} weight={isSaved ? 'fill' : 'regular'} className={isSaved ? 'text-blossom' : ''} />
                </button>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="text-center py-16 px-4 bg-card/60 border border-dashed border-border rounded-[1.75rem] space-y-3">
          {savedOnly ? (
            <BookmarkSimple aria-hidden size={36} className="mx-auto text-muted-foreground" />
          ) : (
            <MagnifyingGlass aria-hidden size={36} className="mx-auto text-muted-foreground" />
          )}
          <p className="text-sm font-semibold text-foreground">
            {savedOnly
              ? isEs ? 'Aún no has guardado artículos' : 'No saved articles yet'
              : isEs ? 'No se encontraron artículos' : 'No articles found'}
          </p>
          <p className="text-sm text-muted-foreground max-w-sm mx-auto">
            {savedOnly
              ? isEs ? 'Toca el marcador de un artículo para tenerlo a mano aquí.' : 'Tap the bookmark on any article to keep it here.'
              : isEs ? 'Prueba con otras palabras o cambia los filtros.' : 'Try other words or change the filters.'}
          </p>
          <button type="button" onClick={resetFilters} className="mt-2 text-sm font-semibold text-blossom hover:underline">
            {isEs ? 'Ver todos los artículos' : 'See all articles'}
          </button>
        </div>
      )}

      {visible < articles.length && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => setVisible((v) => v + PAGE_SIZE)}
            className="h-12 px-6 rounded-full bg-card text-foreground text-sm sm:text-base font-semibold shadow-xs hover:shadow-sm transition-shadow"
          >
            {isEs ? 'Cargar más artículos' : 'Load more articles'}
          </button>
        </div>
      )}
    </div>
  );
}
