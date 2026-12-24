'use client';

import React, { useMemo, useState } from 'react';
import { BookmarkSimple, CaretRight, MagnifyingGlass, X } from '@phosphor-icons/react';
import { useLanguage } from '@/i18n/LanguageContext';
import type { ArticleCategory, InAppArticle } from '@/types/articles';
import { useCycleInfo } from '@/hooks/useCycleInfo';
import { useGuest } from '@/hooks/useGuest';
import { useOnboardingAnswers } from '@/hooks/useOnboardingAnswers';
import { usesHormonalContraception } from '@/features/setup/onboarding';
import { phaseIsUnreliable } from '@/lib/today/dailyPlan';
import {
  ARTICLE_CATEGORIES, articlesByIds, forAudience, groupArticles, ORDERED_ARTICLES, READING_PATHS, searchInAppArticles,
  type AudienceFilter, type PathKey,
} from '@/lib/articles/library';
import { CyclePhase } from '@/types';
import { ArticleCard, ArticleImage, ArticleRow, TOPIC_STYLE, TopicIcon, useTopicLabels } from './articleParts';
import ReadingPath from './ReadingPath';

/** A topic, every article by topic, or null for the library's front page. */
export type TopicView = ArticleCategory | 'all' | null;

const SHELF_SIZE = 4;

// One article per phase for the "for your phase" spotlight; guests and unknown phases get the intro.
const PHASE_FEATURE: Record<string, { id: string; es: string; en: string }> = {
  [CyclePhase.MENSTRUAL]: { id: 'menstruacion-entrenar-segun-sientes', es: 'Para tu fase menstrual', en: 'For your menstrual phase' },
  [CyclePhase.FOLLICULAR]: { id: 'fase-folicular-rendimiento', es: 'Para tu fase folicular', en: 'For your follicular phase' },
  [CyclePhase.OVULATION]: { id: 'ovulacion-rendimiento-cuidado', es: 'Para tu ovulación', en: 'For your ovulation' },
  [CyclePhase.LUTEAL]: { id: 'fase-lutea-progresar', es: 'Para tu fase lútea', en: 'For your luteal phase' },
};
const DEFAULT_FEATURE = { id: 'ciclo-y-entrenamiento', es: 'Para empezar', en: 'Start here' };

// The article whose photo stands for each topic.
const TOPIC_COVER: Record<ArticleCategory | 'all', string> = {
  training: 'fase-folicular-rendimiento',
  nutrition: 'alimentacion-fase-lutea',
  pmos: 'faq-ciclo-entrenamiento-pmos',
  recovery: 'sueno-recuperacion-ciclo',
  tracking: 'fases-del-ciclo-guia-completa',
  all: 'mapa-cuatro-fases',
};

const SUGGESTIONS = {
  es: ['Antojos', 'Insulina', 'Fuerza', 'Sueño', 'Peso', 'Embarazo', 'Suplementos'],
  en: ['Cravings', 'Insulin', 'Strength', 'Sleep', 'Weight', 'Pregnancy', 'Supplements'],
};

const chipClass = 'inline-flex items-center gap-2 min-h-11 px-4 shrink-0 rounded-full border-[1.5px] text-sm whitespace-nowrap transition-colors';
const rail = 'flex gap-2 overflow-x-auto scrollbar-none -mx-4 px-4 sm:-mx-1 sm:px-1 py-0.5';

interface LibraryProps {
  read: string[];
  saved: string[];
  onToggleSaved: (id: string) => void;
  onSelect: (id: string) => void;
  topic: TopicView;
  onTopic: (topic: TopicView) => void;
  query: string;
  onQuery: (query: string) => void;
  savedOnly: boolean;
  onSavedOnly: (savedOnly: boolean) => void;
  audience: AudienceFilter;
  onAudience: (audience: AudienceFilter) => void;
  pathKey: PathKey;
  onSwitchPath: () => void;
}

export default function ArticlesLibrary({
  read, saved, onToggleSaved, onSelect, topic, onTopic, query, onQuery, savedOnly, onSavedOnly,
  audience, onAudience, pathKey, onSwitchPath,
}: LibraryProps) {
  const { language, t } = useLanguage();
  const es = language === 'es';
  const labels = useTopicLabels();
  // Topic chosen on top of a search or the saved list; browsing topics live in the URL instead.
  const [resultTopic, setResultTopic] = useState<TopicView>(null);

  const { cycleInfo } = useCycleInfo();
  const { isGuest } = useGuest();
  const answers = useOnboardingAnswers();
  const phaseReliable =
    !isGuest && !!cycleInfo && !cycleInfo.paused && !phaseIsUnreliable({ ...cycleInfo, hormonal: usesHormonalContraception(answers) });
  const featureMeta = (phaseReliable && cycleInfo && PHASE_FEATURE[cycleInfo.phase]) || DEFAULT_FEATURE;
  const featured = articlesByIds([featureMeta.id])[0];

  const searching = query.trim() !== '';
  const showResults = searching || savedOnly;
  const pool = useMemo(() => forAudience(ORDERED_ARTICLES, audience), [audience]);
  const results = useMemo(
    () => searchInAppArticles(savedOnly ? pool.filter((a) => saved.includes(a.id)) : pool, query, language),
    [pool, savedOnly, saved, query, language],
  );
  const activeTopic = showResults ? resultTopic : topic;
  const list = showResults ? results : pool;
  const shownResults = activeTopic && activeTopic !== 'all' ? results.filter((a) => a.category === activeTopic) : results;

  const chooseTopic = (key: TopicView) => (showResults ? setResultTopic(key) : onTopic(key));
  const changeQuery = (value: string) => {
    if (!value.trim()) setResultTopic(null);
    onQuery(value);
  };
  const toggleSavedOnly = () => {
    setResultTopic(null);
    onSavedOnly(!savedOnly);
  };
  const reset = () => {
    setResultTopic(null);
    onQuery('');
    onSavedOnly(false);
    onAudience('all');
    onTopic(null);
  };

  const count = (n: number) =>
    es ? `${n} ${n === 1 ? 'artículo' : 'artículos'}` : `${n} ${n === 1 ? 'article' : 'articles'}`;
  const itemProps = (a: InAppArticle) => ({
    article: a, read: read.includes(a.id), saved: saved.includes(a.id), onToggleSaved, onSelect,
  });
  const rows = (articles: InAppArticle[], withTopic = false) => (
    <div className="grid gap-3 xl:grid-cols-2">
      {articles.map((a) => <ArticleRow key={a.id} {...itemProps(a)} topicLabel={withTopic ? labels[a.category] : undefined} />)}
    </div>
  );

  // Shelves favor what is still unread and not already shown above.
  const shelf = (category: ArticleCategory) => {
    const above = new Set([featureMeta.id, ...READING_PATHS[pathKey].ids]);
    const weight = (a: InAppArticle) => (read.includes(a.id) ? 2 : 0) + (above.has(a.id) ? 1 : 0);
    return pool.filter((a) => a.category === category).sort((a, b) => weight(a) - weight(b));
  };

  const audiences: { key: AudienceFilter; label: string }[] = [
    { key: 'all', label: es ? 'Todas' : 'All' },
    { key: 'regular', label: es ? 'Ciclo regular' : 'Regular cycle' },
    { key: 'pmos', label: t.forPmos },
  ];

  const topicChips = (
    <div role="group" aria-label={es ? 'Temas' : 'Topics'} className={rail}>
      {([showResults ? null : 'all', ...ARTICLE_CATEGORIES] as TopicView[]).map((key) => {
        const active = activeTopic === key;
        const category = key && key !== 'all' ? key : null;
        const Glyph = category && TOPIC_STYLE[category].icon;
        return (
          <button
            key={key ?? 'any'}
            type="button"
            onClick={() => chooseTopic(key)}
            aria-pressed={active}
            className={`${chipClass} ${active ? 'bg-rosa-soft border-rosa text-vino font-semibold' : 'bg-card border-transparent text-foreground font-medium hover:border-border'}`}
          >
            {Glyph && category && <Glyph aria-hidden size={19} className={active ? '' : TOPIC_STYLE[category].ink} />}
            {category ? labels[category] : t.filterAll}
            <span className={`tabular-nums ${active ? '' : 'text-muted-foreground'}`}>
              {category ? list.filter((a) => a.category === category).length : list.length}
            </span>
          </button>
        );
      })}
    </div>
  );

  const sectionTitle = 'text-[22px] sm:text-2xl leading-tight text-foreground';

  return (
    <div className="max-w-page mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 animate-fade-in relative">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl sm:text-4xl leading-[1.1] text-foreground">
            {es ? 'Guía de salud femenina' : 'Female health guide'}
          </h1>
          <p className="text-base mt-1.5 max-w-xl text-muted-foreground leading-relaxed">
            {es
              ? 'Artículos para entender tu ciclo, entrenar y comer a tu ritmo, con ciclo regular o con SOMP'
              : 'Articles to understand your cycle, train and eat at your pace, with a regular cycle or with PMOS'}
          </p>
        </div>
        <button
          type="button"
          onClick={toggleSavedOnly}
          aria-pressed={savedOnly}
          aria-label={`${es ? 'Guardados' : 'Saved'}: ${saved.length}`}
          className={`min-h-12 px-4 sm:px-5 shrink-0 inline-flex items-center gap-2 rounded-full text-[15px] font-semibold transition-colors ${savedOnly ? 'bg-foreground text-background' : 'bg-card text-foreground hover:text-vino'}`}
        >
          <BookmarkSimple aria-hidden size={20} weight={savedOnly ? 'fill' : 'regular'} />
          <span className="hidden sm:inline">{es ? 'Guardados' : 'Saved'}</span>
          <span className="tabular-nums">{saved.length}</span>
        </button>
      </header>

      <div className="mt-5 grid gap-2.5 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div className="relative">
          <MagnifyingGlass aria-hidden size={22} className="absolute left-[18px] top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => changeQuery(e.target.value)}
            placeholder={es ? 'Busca un tema o síntoma' : 'Search a topic or symptom'}
            aria-label={t.searchArticles}
            className="w-full h-14 pl-[52px] pr-14 rounded-full bg-card text-foreground text-base focus:outline-none focus-visible:ring-2 focus-visible:ring-ring placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => changeQuery('')}
              aria-label={es ? 'Borrar búsqueda' : 'Clear search'}
              className="absolute right-1.5 top-1.5 size-11 grid place-items-center rounded-full text-muted-foreground hover:text-foreground"
            >
              <X aria-hidden size={20} />
            </button>
          )}
        </div>

        <div role="group" aria-label={es ? 'Tipo de ciclo' : 'Cycle type'} className="grid grid-cols-[auto_auto_auto] p-1 rounded-full bg-card">
          {audiences.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              onClick={() => onAudience(key)}
              aria-pressed={audience === key}
              className={`min-h-12 px-2 min-[400px]:px-3.5 rounded-full text-center text-sm whitespace-nowrap transition-colors ${audience === key ? 'bg-foreground text-background font-semibold' : 'text-muted-foreground hover:text-foreground font-medium'}`}
            >
              {label}
            </button>
          ))}
        </div>

        {!showResults && !topic && (
          <div role="group" aria-label={es ? 'Búsquedas sugeridas' : 'Suggested searches'} className={`${rail} lg:col-span-2`}>
            {SUGGESTIONS[language].map((word) => (
              <button key={word} type="button" onClick={() => changeQuery(word)} className={`${chipClass} bg-card border-transparent font-medium text-foreground hover:border-border`}>
                {word}
              </button>
            ))}
          </div>
        )}
      </div>

      {(showResults || topic) && <div className="mt-5">{topicChips}</div>}

      {showResults ? (
        shownResults.length > 0 ? (
          <section className="mt-7">
            <h2 aria-live="polite" className={`${sectionTitle} mb-3`}>
              {searching
                ? es ? `${count(shownResults.length)} sobre «${query.trim()}»` : `${count(shownResults.length)} about “${query.trim()}”`
                : es ? 'Tus guardados' : 'Your saved articles'}
            </h2>
            {rows(shownResults, true)}
          </section>
        ) : (
          <EmptyResults savedOnly={savedOnly && !searching} byTopic={!!activeTopic && results.length > 0} onReset={reset} />
        )
      ) : topic === 'all' ? (
        ARTICLE_CATEGORIES.map((category) => (
          <section key={category} className="mt-8">
            <h2 className={`${sectionTitle} mb-3`}>{labels[category]}</h2>
            {rows(pool.filter((a) => a.category === category))}
          </section>
        ))
      ) : topic ? (
        groupArticles(pool, topic).map((group) => (
          <section key={group.title?.en ?? 'more'} className="mt-8">
            <h2 className={`${sectionTitle} mb-3`}>{group.title?.[language] ?? (es ? 'Más artículos' : 'More articles')}</h2>
            {rows(group.articles)}
          </section>
        ))
      ) : (
        <>
          <div className="mt-6 grid gap-4 xl:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
            {featured && (
              <section className={`group relative grid overflow-hidden rounded-[2rem] lg:grid-cols-2 ${TOPIC_STYLE[featured.category].soft}`}>
                <div className="relative aspect-[16/10] overflow-hidden md:aspect-[2/1] lg:aspect-auto lg:min-h-[340px]">
                  <ArticleImage
                    src={featured.imageUrl}
                    eager
                    className="absolute inset-0 size-full motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.03]"
                  />
                </div>
                <div className="flex flex-col items-start justify-center gap-2.5 p-5 sm:p-7">
                  <p className={`text-[15px] font-semibold ${TOPIC_STYLE[featured.category].ink}`}>{featureMeta[language]}</p>
                  <h2 className="text-[28px] sm:text-[32px] leading-[1.1] text-foreground">{featured[language].title}</h2>
                  <p className="text-base text-muted-foreground leading-relaxed">{featured[language].summary}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                    <button
                      type="button"
                      onClick={() => onSelect(featured.id)}
                      className="min-h-12 px-6 rounded-full bg-primary text-primary-foreground font-semibold hover:bg-primary-hover transition-colors after:absolute after:inset-0 after:content-['']"
                    >
                      {es ? 'Leer' : 'Read'}, {featured.readTimeMinutes} min
                    </button>
                    <span className="text-sm text-muted-foreground">{labels[featured.category]}</span>
                  </div>
                </div>
              </section>
            )}
            <ReadingPath pathKey={pathKey} read={read} onSelect={onSelect} onSwitch={onSwitchPath} />
          </div>

          <section className="mt-10">
            <h2 className={`${sectionTitle} mb-3.5`}>{es ? 'Explora por tema' : 'Browse by topic'}</h2>
            <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 2xl:grid-cols-6">
              {[...ARTICLE_CATEGORIES, 'all' as const].map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => onTopic(key)}
                  className={`relative flex h-40 flex-col items-start gap-0.5 overflow-hidden rounded-card p-4 text-left transition hover:brightness-[0.97] dark:hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${key === 'all' ? 'bg-card' : TOPIC_STYLE[key].soft}`}
                >
                  <span className="relative z-[1] font-semibold leading-tight text-foreground">
                    {key === 'all' ? (es ? 'Todos los artículos' : 'All articles') : labels[key]}
                  </span>
                  <span className={`relative z-[1] text-sm font-medium ${key === 'all' ? 'text-muted-foreground' : TOPIC_STYLE[key].ink}`}>
                    {count(key === 'all' ? pool.length : pool.filter((a) => a.category === key).length)}
                  </span>
                  <ArticleImage src={articlesByIds([TOPIC_COVER[key]])[0]?.imageUrl ?? ''} className="absolute -right-3.5 -bottom-5 size-[100px] rounded-full" />
                </button>
              ))}
            </div>
          </section>

          {ARTICLE_CATEGORIES.map((category) => {
            const articles = shelf(category);
            if (articles.length === 0) return null;
            return (
              <section key={category} className="mt-10">
                <div className="mb-3.5 flex items-center gap-3">
                  <TopicIcon category={category} />
                  <h2 className={`${sectionTitle} flex-1 min-w-0`}>{labels[category]}</h2>
                  <button
                    type="button"
                    onClick={() => onTopic(category)}
                    aria-label={`${es ? 'Ver el tema' : 'See topic'}: ${labels[category]}`}
                    className="min-h-11 inline-flex items-center gap-1 shrink-0 text-[15px] font-semibold text-vino hover:underline underline-offset-4"
                  >
                    {articles.length > 1
                      ? es ? `Ver los ${articles.length}` : `See all ${articles.length}`
                      : es ? 'Ver el tema' : 'See topic'}
                    <CaretRight aria-hidden size={16} weight="bold" />
                  </button>
                </div>
                <div className="grid grid-flow-col auto-cols-[min(66vw,250px)] gap-3.5 overflow-x-auto snap-x snap-mandatory scroll-px-4 scrollbar-none -mx-4 px-4 py-0.5 sm:-mx-6 sm:px-6 sm:scroll-px-6 xl:grid-flow-row xl:auto-cols-auto xl:grid-cols-4 xl:gap-5 xl:overflow-visible xl:mx-0 xl:px-0">
                  {articles.slice(0, SHELF_SIZE).map((a) => <ArticleCard key={a.id} {...itemProps(a)} />)}
                </div>
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}

function EmptyResults({ savedOnly, byTopic, onReset }: { savedOnly: boolean; byTopic: boolean; onReset: () => void }) {
  const { language } = useLanguage();
  const es = language === 'es';
  const Glyph = savedOnly ? BookmarkSimple : MagnifyingGlass;
  const title = savedOnly
    ? byTopic
      ? es ? 'Nada guardado de este tema' : 'Nothing saved on this topic'
      : es ? 'Aún no has guardado artículos' : 'No saved articles yet'
    : es ? 'No se encontraron artículos' : 'No articles found';
  return (
    <div className="mt-6 grid justify-items-center gap-2 rounded-[2rem] bg-card px-5 py-10 text-center">
      <span className="mb-1.5 grid size-16 place-items-center rounded-full bg-rosa-soft text-vino"><Glyph aria-hidden size={28} /></span>
      <h2 className="text-[22px] text-foreground">{title}</h2>
      <p className="text-base max-w-sm text-muted-foreground">
        {savedOnly
          ? es ? 'Toca el marcador de un artículo para tenerlo a mano aquí.' : 'Tap the bookmark on any article to keep it here.'
          : es ? 'Prueba con otras palabras o cambia los filtros.' : 'Try other words or change the filters.'}
      </p>
      <button type="button" onClick={onReset} className="min-h-11 text-[15px] font-semibold text-vino hover:underline underline-offset-4">
        {es ? 'Ver todos los artículos' : 'See all articles'}
      </button>
    </div>
  );
}
