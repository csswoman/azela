import React from 'react';
import { useLanguage } from '@/i18n/LanguageContext';
import { articlesByIds, READING_PATHS, type PathKey } from '@/lib/articles/library';
import { ArticleImage, ReadMark } from './articleParts';

/** The reading path as a trail of photos; the stretch already read is solid green. */
export default function ReadingPath({ pathKey, read, onSelect, onSwitch }: {
  pathKey: PathKey;
  read: string[];
  onSelect: (id: string) => void;
  onSwitch: () => void;
}) {
  const { language } = useLanguage();
  const es = language === 'es';
  const path = READING_PATHS[pathKey];
  const stops = articlesByIds(path.ids);
  const done = stops.filter((a) => read.includes(a.id)).length;
  const next = stops.find((a) => !read.includes(a.id));
  const minutes = stops.reduce((sum, a) => sum + a.readTimeMinutes, 0);

  return (
    <section aria-labelledby="reading-path-title" className="rounded-[2rem] bg-card p-5 sm:p-6">
      <h2 id="reading-path-title" className="text-[22px] leading-tight text-foreground">{path[language]}</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {done > 0
          ? es ? `Ruta de lectura: llevas ${done} de ${stops.length}` : `Reading path: ${done} of ${stops.length} read`
          : es ? `Ruta de lectura: ${stops.length} artículos, unos ${minutes} minutos` : `Reading path: ${stops.length} articles, about ${minutes} minutes`}
      </p>

      <ol className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-1">
        {stops.map((a, i) => {
          const isRead = read.includes(a.id);
          const shifted = i % 2 === 1;
          return (
            <li key={a.id} className={`relative h-[76px] ${shifted ? 'pl-[52px] sm:pl-0 xl:pl-[52px]' : ''}`}>
              {i < stops.length - 1 && (
                // From the center of this photo to the center of the next one (52px across, 96px down).
                <svg
                  aria-hidden
                  viewBox="0 0 52 96"
                  className={`absolute left-[38px] top-[38px] h-24 w-[52px] overflow-visible sm:hidden xl:block ${isRead ? 'text-verde' : 'text-muted-foreground'}`}
                >
                  <path
                    d={shifted ? 'M52 0C52 60 0 36 0 96' : 'M0 0C0 60 52 36 52 96'}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={4}
                    strokeLinecap="round"
                    strokeDasharray={isRead ? undefined : '0.1 9'}
                  />
                </svg>
              )}
              <button
                type="button"
                onClick={() => onSelect(a.id)}
                className="group relative flex h-full w-full items-center gap-3.5 rounded-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="relative shrink-0">
                  <ArticleImage
                    src={a.imageUrl}
                    className={`size-[76px] rounded-full ${a === next ? 'ring-[3px] ring-primary ring-offset-[3px] ring-offset-card' : ''}`}
                  />
                  {isRead && <ReadMark className="-right-0.5 bottom-0" />}
                </span>
                <span className="min-w-0">
                  <span className="line-clamp-2 font-semibold leading-snug text-foreground group-hover:text-vino transition-colors">
                    {a[language].title.split(':')[0]}
                  </span>
                  <span className="block text-sm text-muted-foreground">{a.readTimeMinutes} min</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-1">
        {next ? (
          <button
            type="button"
            onClick={() => onSelect(next.id)}
            className="min-h-12 px-6 rounded-full bg-primary text-primary-foreground font-semibold hover:bg-primary-hover transition-colors"
          >
            {done > 0 ? (es ? 'Seguir la ruta' : 'Continue the path') : (es ? 'Empezar la ruta' : 'Start the path')}
          </button>
        ) : (
          <p className="text-base font-semibold text-verde-ink">{es ? 'Ruta completa' : 'Path complete'}</p>
        )}
        <button type="button" onClick={onSwitch} className="min-h-11 text-[15px] font-semibold text-vino hover:underline underline-offset-4">
          {es ? 'Ver la otra ruta' : 'See the other path'}
        </button>
      </div>
    </section>
  );
}
