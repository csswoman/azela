'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { fetchHealthArticles } from '@/services/articlesService';
import type { Article } from '@/types/articles';
import { linkBtn } from '@/components/ui/classes';
import type { Lang } from './ui';

/** Three PMOS readings with a link to the full library. */
export const PMOSArticles: React.FC<{ lang: Lang }> = ({ lang }) => {
  const router = useRouter();
  const es = lang === 'es';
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

  return (
    <section aria-labelledby="pmos-articles-title" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="pmos-articles-title" className="text-xl font-semibold tracking-tight text-foreground">{es ? 'Lecturas sobre SOMP' : 'Reading on PMOS'}</h2>
        <Link href="/articles" className={linkBtn}>{es ? 'Ver todas' : 'View all'}</Link>
      </div>
      <div className="-mx-4 px-4 sm:mx-0 sm:px-0 flex gap-3 lg:grid lg:grid-cols-3 overflow-x-auto snap-x snap-mandatory scrollbar-hide">
        {loading
          ? [0, 1, 2].map((i) => <div key={i} className="h-28 basis-[78%] md:basis-[46%] lg:basis-auto shrink-0 rounded-3xl bg-card animate-pulse motion-reduce:animate-none" />)
          : articles.map((article) => (
            <button key={article.id} type="button" onClick={() => open(article.url)}
              className="basis-[78%] md:basis-[46%] lg:basis-auto shrink-0 snap-center flex items-center gap-3.5 rounded-3xl bg-card p-2.5 text-left cursor-pointer hover:bg-rosa-soft transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary min-w-0">
              <img src={article.imageUrl} alt="" loading="lazy" className="size-[92px] shrink-0 rounded-[18px] object-cover bg-secondary" />
              <span className="min-w-0 pr-1">
                <span className="line-clamp-3 text-[15px] font-semibold leading-tight text-foreground">{article.title}</span>
                <span className="mt-1 block text-[13px] text-muted-foreground">{new Date(article.publishedAt).toLocaleDateString(es ? 'es' : 'en')}</span>
              </span>
            </button>
          ))}
      </div>
    </section>
  );
};

export default PMOSArticles;
