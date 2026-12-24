'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCycleProfile } from '@/hooks/useOnboardingAnswers';
import { getInAppArticleById } from '@/services/articlesService';
import { ARTICLE_CATEGORIES, type AudienceFilter, type PathKey } from '@/lib/articles/library';
import type { ArticleCategory } from '@/types/articles';
import ArticleReader from './ArticleReader';
import ArticlesLibrary, { type TopicView } from './ArticlesLibrary';
import { useArticleShelf } from './useArticleShelf';

function parseTopic(value: string | null): TopicView {
  return value === 'all' || ARTICLE_CATEGORIES.includes(value as ArticleCategory) ? (value as TopicView) : null;
}
const libraryUrl = (topic: TopicView) => (topic ? `/articles?category=${topic}` : '/articles');

/** `?id=` opens an article and `?category=` a topic; search and filters stay in memory while reading. */
export default function ArticlesCatalog() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const scrollRef = useRef<HTMLDivElement>(null);
  const shelf = useArticleShelf();
  const profile = useCycleProfile();

  const [query, setQuery] = useState('');
  const [savedOnly, setSavedOnly] = useState(false);
  const [audience, setAudience] = useState<AudienceFilter>('all');
  const [pathChoice, setPathChoice] = useState<PathKey | null>(null);
  const [textSize, setTextSize] = useState(0);

  // The path follows the user's choice, then the cycle filter, then their own profile.
  const pathKey: PathKey = pathChoice ?? (audience !== 'all' ? audience : profile === 'pmos' ? 'pmos' : 'regular');

  const id = searchParams.get('id');
  const article = id ? getInAppArticleById(id) : undefined;
  const topic = parseTopic(searchParams.get('category'));

  // Going back to the library returns to the same topic and the same height; a new topic starts at the top.
  const libraryPlace = useRef<{ topic: TopicView; top: number }>({ topic, top: 0 });
  const reading = !!article;
  useEffect(() => {
    if (!reading) libraryPlace.current.topic = topic;
  }, [reading, topic]);
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (!box || reading) return;
    box.scrollTop = libraryPlace.current.topic === topic ? libraryPlace.current.top : 0;
    const remember = () => { libraryPlace.current.top = box.scrollTop; };
    remember();
    box.addEventListener('scroll', remember, { passive: true });
    return () => box.removeEventListener('scroll', remember);
  }, [reading, topic]);

  const openArticle = useCallback((articleId: string) => router.push(`/articles?id=${articleId}`, { scroll: false }), [router]);
  const openTopic = useCallback((next: TopicView) => router.push(libraryUrl(next), { scroll: false }), [router]);
  const leaveReaderFor = (next: TopicView, search: string) => {
    setQuery(search);
    setSavedOnly(false);
    libraryPlace.current = { topic: next, top: 0 };
    openTopic(next);
  };

  return (
    <div ref={scrollRef} className="flex-1 w-full h-full overflow-y-auto overscroll-contain relative transition-colors duration-300 pb-28 md:pb-16">
      {article && (
        <ArticleReader
          key={article.id}
          article={article}
          scrollRef={scrollRef}
          read={shelf.read}
          saved={shelf.saved.includes(article.id)}
          textSize={textSize}
          audience={audience}
          pathKey={pathKey}
          onTextSize={() => setTextSize((s) => (s + 1) % 3)}
          onRead={shelf.markRead}
          onToggleRead={shelf.toggleRead}
          onToggleSaved={shelf.toggleSaved}
          onSelect={openArticle}
          onTopic={(next) => leaveReaderFor(next, '')}
          onTag={(tag) => leaveReaderFor(null, tag)}
          onBack={() => openTopic(libraryPlace.current.topic)}
        />
      )}
      <div hidden={reading}>
        <ArticlesLibrary
          read={shelf.read}
          saved={shelf.saved}
          onToggleSaved={shelf.toggleSaved}
          onSelect={openArticle}
          topic={reading ? libraryPlace.current.topic : topic}
          onTopic={openTopic}
          query={query}
          onQuery={setQuery}
          savedOnly={savedOnly}
          onSavedOnly={setSavedOnly}
          audience={audience}
          onAudience={(next) => { setAudience(next); setPathChoice(null); }}
          pathKey={pathKey}
          onSwitchPath={() => setPathChoice(pathKey === 'pmos' ? 'regular' : 'pmos')}
        />
      </div>
    </div>
  );
}
