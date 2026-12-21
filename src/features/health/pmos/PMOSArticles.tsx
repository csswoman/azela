'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { fetchHealthArticles } from '@/services/articlesService';
import type { Article } from '@/types/articles';
import { Icon } from '@/components/ui/Icon';
import type { Lang, PanelDisclosure } from './ui';

/** Three PMOS readings with a link to the full library. */
export const PMOSArticles: React.FC<{ lang: Lang; disclosure?: PanelDisclosure }> = ({ lang, disclosure }) => {
  const router = useRouter();
  const es = lang === 'es';
  const bodyId = React.useId();
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetchHealthArticles({ topic: 'PMOS', language: lang })
      .then((a) => setArticles(a.slice(0, 3)))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [lang]);

  const open = (url: string) => {
    if (url.startsWith('/')) router.push(url);
    else window.open(url, '_blank', 'noopener,noreferrer');
  };

  if (!loading && articles.length === 0) return null;
  const openState = disclosure ? disclosure.open : true;

  return (
    <section aria-labelledby="pmos-articles-title" className="flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="min-w-0">
          {disclosure ? (
            <h2 id="pmos-articles-title" className="text-foreground text-xl font-semibold tracking-tight">
              <button
                type="button"
                aria-expanded={disclosure.open}
                aria-controls={bodyId}
                onClick={disclosure.onToggle}
                className="inline-flex min-h-11 items-center gap-2 text-left rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span>{es ? 'Lecturas sobre SOMP' : 'Reading on PMOS'}</span>
                {!disclosure.open && articles.length > 0 && (
                  <span className="text-xs font-semibold rounded-full bg-card text-muted-foreground px-2.5 py-0.5">
                    {articles.length}
                  </span>
                )}
                <Icon
                  name="expand_more"
                  size={22}
                  className={`text-muted-foreground motion-safe:transition-transform ${disclosure.open ? 'rotate-180' : ''}`}
                />
              </button>
            </h2>
          ) : (
            <h2 id="pmos-articles-title" className="text-foreground text-xl font-semibold tracking-tight">{es ? 'Lecturas sobre SOMP' : 'Reading on PMOS'}</h2>
          )}
          {openState && <p className="text-sm text-muted-foreground">{es ? 'Guías y estudios para entender tu ciclo' : 'Guides and studies to understand your cycle'}</p>}
        </div>
        {openState && (
          <Link href="/articles"
            className="inline-flex min-h-10 w-fit items-center gap-1.5 px-4 rounded-full text-sm font-semibold text-vino bg-card hover:bg-rosa-soft transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            {es ? 'Ver todos los artículos' : 'View all articles'}
            <Icon name="arrow_forward" size={16} />
          </Link>
        )}
      </div>
      <div id={bodyId} hidden={!openState} className={openState ? 'grid grid-cols-1 md:grid-cols-3 gap-4' : undefined}>
        {loading
          ? [0, 1, 2].map((i) => <div key={i} className="h-28 md:h-64 rounded-card bg-card animate-pulse" />)
          : articles.map((article) => (
            <article key={article.id} className="relative bg-card rounded-card overflow-hidden flex flex-row md:flex-col border border-transparent transition-colors hover:border-border focus-within:ring-2 focus-within:ring-primary/50">
              <img src={article.imageUrl} alt="" loading="lazy" className="w-28 sm:w-40 md:w-full shrink-0 md:h-36 object-cover bg-secondary" />
              <div className="p-4 flex flex-col gap-1.5 flex-1 min-w-0">
                <p className="text-sm text-muted-foreground">{new Date(article.publishedAt).toLocaleDateString(es ? 'es' : 'en')}</p>
                <h3 className="text-foreground text-base font-semibold leading-snug line-clamp-3 md:line-clamp-2 text-balance">
                  <button type="button" onClick={() => open(article.url)} className="text-left after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
                    {article.title}
                  </button>
                </h3>
                <p className="hidden md:block text-muted-foreground text-sm line-clamp-2 leading-relaxed">{article.description}</p>
              </div>
            </article>
          ))}
      </div>
    </section>
  );
};

export default PMOSArticles;
