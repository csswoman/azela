import React from 'react';
import {
  Barbell, BookmarkSimple, ChartLineUp, Check, FlowerLotus, ForkKnife, Moon, type Icon as PhosphorIcon,
} from '@phosphor-icons/react';
import { useLanguage } from '@/i18n/LanguageContext';
import type { ArticleCategory, InAppArticle } from '@/types/articles';

/** Icon and colors of each topic. */
export const TOPIC_STYLE: Record<ArticleCategory, { icon: PhosphorIcon; soft: string; ink: string }> = {
  training: { icon: Barbell, soft: 'bg-lila-soft', ink: 'text-lila-ink' },
  nutrition: { icon: ForkKnife, soft: 'bg-verde-soft-alt', ink: 'text-verde-ink' },
  pmos: { icon: FlowerLotus, soft: 'bg-rosa-soft', ink: 'text-vino' },
  recovery: { icon: Moon, soft: 'bg-agua-soft', ink: 'text-agua-ink' },
  tracking: { icon: ChartLineUp, soft: 'bg-durazno-soft', ink: 'text-durazno-ink' },
};

export function useTopicLabels(): Record<ArticleCategory, string> {
  const { t } = useLanguage();
  return {
    training: t.filterTraining,
    nutrition: t.filterNutrition,
    pmos: t.filterPmos,
    recovery: t.filterRecovery,
    tracking: t.filterTracking,
  };
}

export function TopicIcon({ category, className = 'size-11' }: { category: ArticleCategory; className?: string }) {
  const { icon: Glyph, soft, ink } = TOPIC_STYLE[category];
  return (
    <span className={`shrink-0 grid place-items-center rounded-full ${soft} ${ink} ${className}`}>
      <Glyph aria-hidden size={22} />
    </span>
  );
}

export function ArticleImage({ src, className = '', eager }: { src: string; className?: string; eager?: boolean }) {
  return (
    <img
      src={src}
      alt=""
      loading={eager ? 'eager' : 'lazy'}
      className={`block object-cover bg-muted ${className}`}
      onError={(e) => {
        const img = e.currentTarget;
        if (!img.src.endsWith('/exercise-fallback.png')) img.src = '/exercise-fallback.png';
      }}
    />
  );
}

export function SaveButton({ article, saved, onToggle, className = '' }: {
  article: InAppArticle;
  saved: boolean;
  onToggle: (id: string) => void;
  className?: string;
}) {
  const { language } = useLanguage();
  const es = language === 'es';
  return (
    <button
      type="button"
      onClick={() => onToggle(article.id)}
      aria-pressed={saved}
      aria-label={`${es ? 'Guardar' : 'Save'}: ${article[language].title}`}
      className={`size-11 shrink-0 grid place-items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${saved ? 'text-primary' : 'text-foreground hover:text-primary'} ${className}`}
    >
      <BookmarkSimple aria-hidden size={22} weight={saved ? 'fill' : 'regular'} />
    </button>
  );
}

export function ReadMark({ className = '' }: { className?: string }) {
  const { language } = useLanguage();
  return (
    <span className={`absolute z-[1] size-[26px] grid place-items-center rounded-full bg-verde text-card ${className}`}>
      <Check aria-hidden size={14} weight="bold" />
      <span className="sr-only">{language === 'es' ? 'Leído' : 'Read'}</span>
    </span>
  );
}

function PmosBadge() {
  const { language } = useLanguage();
  return (
    <span className="rounded-full bg-rosa-soft text-vino px-2.5 py-0.5 text-[13px] font-semibold whitespace-nowrap">
      {language === 'es' ? 'Con SOMP' : 'PMOS'}
    </span>
  );
}

interface ItemProps {
  article: InAppArticle;
  read: boolean;
  saved: boolean;
  onToggleSaved: (id: string) => void;
  onSelect: (id: string) => void;
}

// The title is the real button; its ::after makes the whole card clickable.
const titleButton =
  "text-left font-semibold after:absolute after:inset-0 after:content-[''] after:rounded-card focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring";

/** Card with the photo on top, for the topic shelves. */
export function ArticleCard({ article, read, saved, onToggleSaved, onSelect }: ItemProps) {
  const { language } = useLanguage();
  return (
    <article className="group relative snap-start">
      <div className="overflow-hidden rounded-3xl aspect-[4/3]">
        <ArticleImage
          src={article.imageUrl}
          className="size-full motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.03]"
        />
      </div>
      {read && <ReadMark className="left-3 top-3" />}
      <h3 className="mt-3 mb-1.5 text-[17px] leading-snug text-foreground group-hover:text-vino transition-colors">
        <button type="button" onClick={() => onSelect(article.id)} className={titleButton}>{article[language].title}</button>
      </h3>
      <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted-foreground">
        {article.readTimeMinutes} min
        {article.targetAudience === 'pmos' && <PmosBadge />}
      </p>
      <SaveButton article={article} saved={saved} onToggle={onToggleSaved} className="absolute z-10 right-2.5 top-2.5 bg-card" />
    </article>
  );
}

/** Row with the photo on the side, for topic lists, search results and saved articles. */
export function ArticleRow({ article, read, saved, onToggleSaved, onSelect, topicLabel }: ItemProps & { topicLabel?: string }) {
  const { language } = useLanguage();
  const content = article[language];
  return (
    <article className="group relative flex items-center gap-3.5 rounded-card bg-card p-2.5 sm:pr-3">
      <ArticleImage src={article.imageUrl} className="size-24 sm:size-[120px] shrink-0 rounded-[20px]" />
      {read && <ReadMark className="left-4 top-4" />}
      <div className="flex-1 min-w-0 space-y-1">
        <h3 className="text-base leading-snug text-foreground group-hover:text-vino transition-colors">
          <button type="button" onClick={() => onSelect(article.id)} className={titleButton}>{content.title}</button>
        </h3>
        <p className="hidden sm:block text-sm text-muted-foreground leading-snug">
          <span className="line-clamp-2">{content.summary}</span>
        </p>
        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted-foreground">
          {topicLabel ? `${topicLabel}, ` : ''}{article.readTimeMinutes} min
          {article.targetAudience === 'pmos' && <PmosBadge />}
        </p>
      </div>
      <SaveButton article={article} saved={saved} onToggle={onToggleSaved} className="relative z-10 self-start" />
    </article>
  );
}
