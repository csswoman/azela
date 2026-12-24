'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { BookOpen, CaretDown, CaretLeft, Check, Drop, FlowerLotus, HandTap, Lightbulb } from '@phosphor-icons/react';
import { useLanguage } from '@/i18n/LanguageContext';
import { useOnboardingAnswers } from '@/hooks/useOnboardingAnswers';
import { cycleProfile } from '@/features/setup/onboarding';
import type { ArticleCategory, InAppArticle } from '@/types/articles';
import { articleNeighbors, READING_PATHS, type AudienceFilter, type PathKey } from '@/lib/articles/library';
import { parseArticleBody, type ArticleBlock } from '@/lib/articles/body';
import { ArticleImage, SaveButton, TOPIC_STYLE, useTopicLabels } from './articleParts';

const TEXT_SIZES = ['text-lg', 'text-xl', 'text-[22px]'];
const RING = 2 * Math.PI * 13;
/** Shorter articles do not need an index. */
const MIN_INDEX = 3;
/** Room for the sticky bar when jumping to a heading. */
const HEADING_OFFSET = 84;

interface ReaderProps {
  article: InAppArticle;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  read: string[];
  saved: boolean;
  textSize: number;
  audience: AudienceFilter;
  pathKey: PathKey;
  onTextSize: () => void;
  onRead: (id: string) => void;
  onToggleRead: (id: string) => void;
  onToggleSaved: (id: string) => void;
  onSelect: (id: string) => void;
  onTopic: (topic: ArticleCategory) => void;
  onTag: (tag: string) => void;
  onBack: () => void;
}

/** One article. Mount it with `key={article.id}` so progress starts over with each one. */
export default function ArticleReader({
  article, scrollRef, read, saved, textSize, audience, pathKey,
  onTextSize, onRead, onToggleRead, onToggleSaved, onSelect, onTopic, onTag, onBack,
}: ReaderProps) {
  const { language, t } = useLanguage();
  const es = language === 'es';
  const labels = useTopicLabels();
  const answers = useOnboardingAnswers();
  const content = article[language];
  const style = TOPIC_STYLE[article.category];
  const TopicGlyph = style.icon;
  const blocks = useMemo(() => parseArticleBody(content.fullText), [content]);
  const headings = blocks.flatMap((b, i) => (b.heading ? [{ id: `art-${i}`, text: b.heading }] : []));
  const isRead = read.includes(article.id);
  const { onPath, previous, next } = articleNeighbors(article, pathKey, audience);
  const path = READING_PATHS[pathKey];

  // "Your case" only when the questionnaire says so; an unanswered one proves nothing.
  const ownCase = answers.diagnosis === 'yes' ? 'pmos' : cycleProfile(answers) === 'regular' ? 'regular' : null;
  const pmosFirst = ownCase === 'pmos' || (!ownCase && audience === 'pmos');

  const titleRef = useRef<HTMLHeadingElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [current, setCurrent] = useState<string | null>(null);
  // Reaching the end marks it once per visit, so "mark as unread" is respected.
  const autoMarked = useRef(isRead);

  useEffect(() => {
    const box = scrollRef.current;
    if (!box) return;
    box.scrollTop = 0;
    titleRef.current?.focus({ preventScroll: true });
    const update = () => {
      const end = endRef.current;
      if (!end) return;
      const boxTop = box.getBoundingClientRect().top;
      const distance = end.getBoundingClientRect().bottom - boxTop + box.scrollTop - box.clientHeight;
      const p = distance <= 0 ? 1 : Math.min(1, box.scrollTop / distance);
      setProgress(p);
      if (p >= 1 && box.scrollTop > 0 && !autoMarked.current) {
        autoMarked.current = true;
        onRead(article.id);
      }
      const passed = [...box.querySelectorAll<HTMLElement>('[data-article-heading]')]
        .filter((h) => h.getBoundingClientRect().top - boxTop < HEADING_OFFSET + 40);
      setCurrent(passed.at(-1)?.id ?? null);
    };
    update();
    box.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      box.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [article.id, onRead, scrollRef]);

  const jumpTo = (id: string) => {
    const box = scrollRef.current;
    const heading = document.getElementById(id);
    if (!box || !heading) return;
    box.scrollTop += heading.getBoundingClientRect().top - box.getBoundingClientRect().top - HEADING_OFFSET;
    heading.focus({ preventScroll: true });
  };

  const minutesLeft = Math.max(1, Math.ceil(article.readTimeMinutes * (1 - progress)));
  const indexList = (after?: () => void) => (
    <ol>
      {headings.map((h) => (
        <li key={h.id}>
          <button
            type="button"
            onClick={() => { after?.(); requestAnimationFrame(() => jumpTo(h.id)); }}
            aria-current={current === h.id ? 'true' : undefined}
            className={`w-full min-h-11 py-2 text-left text-[15px] leading-snug transition-colors hover:text-foreground ${current === h.id ? 'text-vino font-semibold' : 'text-muted-foreground'}`}
          >
            {h.text}
          </button>
        </li>
      ))}
    </ol>
  );
  const hasIndex = headings.length >= MIN_INDEX;
  const indexTitle = es ? 'En este artículo' : 'In this article';

  const appCard = (
    <section className="rounded-card bg-card p-5">
      <h2 className="flex items-center gap-3 text-[17px] text-foreground">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-rosa-soft text-vino"><HandTap aria-hidden size={22} /></span>
        {t.actionInApp}
      </h2>
      <p className="text-base mt-3 leading-relaxed text-foreground">{content.appAction}</p>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
        {es
          ? 'En tu panel de hoy traducimos esto en sugerencias prácticas según tu energía y tus síntomas.'
          : 'On your Today dashboard, we turn this into practical suggestions based on your energy and symptoms.'}
      </p>
      <Link href="/dashboard" className="mt-4 flex min-h-12 items-center justify-center rounded-full bg-primary px-5 text-center font-semibold text-primary-foreground hover:bg-primary-hover transition-colors">
        {es ? 'Ir a mi panel de hoy' : 'Go to Today’s dashboard'}
      </Link>
    </section>
  );

  const tips = [
    { key: 'regular', label: t.forRegularCycle, text: content.regularCycleTips, icon: Drop, soft: 'bg-durazno-soft', ink: 'text-durazno-ink' },
    { key: 'pmos', label: t.forPmos, text: content.pmosTips, icon: FlowerLotus, soft: 'bg-rosa-soft', ink: 'text-vino' },
  ];
  if (pmosFirst) tips.reverse();

  const neighbor = (a: InAppArticle, label: string) => (
    <button
      type="button"
      onClick={() => onSelect(a.id)}
      className={`group flex w-full items-center gap-4 rounded-card p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${TOPIC_STYLE[a.category].soft}`}
    >
      <ArticleImage src={a.imageUrl} className="size-[92px] shrink-0 rounded-[20px]" />
      <span className="min-w-0">
        <span className={`block text-sm font-semibold ${TOPIC_STYLE[a.category].ink}`}>{label}</span>
        <span className="block font-semibold leading-snug text-foreground group-hover:text-vino transition-colors">{a[language].title}</span>
      </span>
    </button>
  );

  return (
    <main className="max-w-[76rem] mx-auto px-4 sm:px-6 lg:px-8 relative">
      <div className="sticky top-0 z-20 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 py-2.5 flex items-center gap-1.5 bg-background">
        <button
          type="button"
          onClick={onBack}
          className="mr-auto inline-flex min-h-11 items-center gap-1.5 rounded-full bg-card pl-3 pr-4 text-[15px] font-semibold text-foreground hover:text-vino transition-colors"
        >
          <CaretLeft aria-hidden size={18} weight="bold" />
          {t.articles}
        </button>
        <div className="flex items-center gap-2 px-1.5 text-sm text-muted-foreground whitespace-nowrap">
          <svg viewBox="0 0 32 32" aria-hidden className="size-8 -rotate-90">
            <circle cx="16" cy="16" r="13" fill="none" strokeWidth="4" className="stroke-border-separator" />
            {progress > 0 && (
              <circle cx="16" cy="16" r="13" fill="none" strokeWidth="4" strokeLinecap="round" className="stroke-primary" strokeDasharray={`${progress * RING} ${RING + 1}`} />
            )}
          </svg>
          <span className="hidden min-[440px]:inline">
            {progress >= 1 ? (es ? 'Terminado' : 'Finished') : es ? `Quedan ${minutesLeft} min` : `${minutesLeft} min left`}
          </span>
        </div>
        <button
          type="button"
          onClick={onTextSize}
          aria-label={es ? 'Cambiar tamaño del texto' : 'Change text size'}
          className="size-11 shrink-0 grid place-items-center rounded-full bg-card font-semibold text-foreground hover:text-vino transition-colors"
        >
          Aa
        </button>
        <SaveButton article={article} saved={saved} onToggle={onToggleSaved} className="bg-card" />
      </div>

      <header className={`mt-2 grid overflow-hidden rounded-[2rem] lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] ${style.soft}`}>
        <div className="relative aspect-[16/10] md:aspect-[2/1] lg:order-2 lg:aspect-auto lg:min-h-[330px]">
          <ArticleImage src={article.imageUrl} eager className="absolute inset-0 size-full" />
        </div>
        <div className="self-center p-5 sm:p-8">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <button type="button" onClick={() => onTopic(article.category)} className={`inline-flex min-h-11 items-center gap-2 font-semibold hover:underline underline-offset-4 ${style.ink}`}>
              <TopicGlyph aria-hidden size={19} />
              {labels[article.category]}
            </button>
            <span>{article.readTimeMinutes} {t.readTime}</span>
            {article.targetAudience === 'pmos' && (
              <span className="rounded-full bg-card px-2.5 py-0.5 text-[13px] font-semibold text-vino">{es ? 'Con SOMP' : 'PMOS'}</span>
            )}
          </div>
          <h1 ref={titleRef} tabIndex={-1} className="mt-2 text-[31px] sm:text-[40px] leading-[1.1] text-foreground break-words focus:outline-none">
            {content.title}
          </h1>
          <p className="mt-3 text-lg leading-normal text-muted-foreground">{content.summary}</p>
        </div>
      </header>

      <div className="mt-7 lg:mt-9 lg:grid lg:grid-cols-[minmax(0,42.5rem)_minmax(15rem,18.75rem)] lg:justify-between lg:gap-12">
        <aside className="mb-7 lg:mb-0 lg:col-start-2 lg:row-start-1 lg:sticky lg:top-20 lg:self-start lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto scrollbar-none space-y-3.5">
          {hasIndex && (
            <>
              <MobileIndex title={indexTitle}>{indexList}</MobileIndex>
              <nav aria-label={indexTitle} className="hidden lg:block rounded-card bg-card px-5 pt-4 pb-2.5">
                <h2 className="mb-1 text-base text-foreground">{indexTitle}</h2>
                {indexList()}
              </nav>
            </>
          )}
          <div className="hidden lg:block">{appCard}</div>
        </aside>

        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          <section className="flex gap-3.5">
            <span className={`grid size-11 shrink-0 place-items-center rounded-full ${style.soft} ${style.ink}`}><Lightbulb aria-hidden size={22} /></span>
            <div>
              <h2 className={`text-base ${style.ink}`}>{t.keyTakeaway}</h2>
              <p className="mt-1 text-[21px] sm:text-[23px] font-medium leading-[1.38] tracking-[-0.012em] text-foreground">{content.keyTakeaway}</p>
            </div>
          </section>

          <article className={`mt-8 text-foreground leading-[1.65] ${TEXT_SIZES[textSize]}`}>
            {blocks.map((block, i) => <Block key={i} id={`art-${i}`} block={block} first={i === 0} badge={`${style.soft} ${style.ink}`} />)}
          </article>

          <section className="mt-10">
            <h2 className="text-[22px] sm:text-2xl leading-tight text-foreground">
              {es ? 'Guía personalizada según tu patrón biológico' : 'Personalized guidance for your biological rhythm'}
            </h2>
            <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
              {tips.map(({ key, label, text, icon: Glyph, soft, ink }) => (
                <section key={key} className={`rounded-card p-5 ${soft}`}>
                  <h3 className={`mb-2 flex flex-wrap items-center gap-2 text-base ${ink}`}>
                    <Glyph aria-hidden size={20} />
                    {label}
                    {ownCase === key && (
                      <span className="ml-auto rounded-full bg-card px-2.5 py-0.5 text-[13px]">{es ? 'Tu caso' : 'Your case'}</span>
                    )}
                  </h3>
                  <p className="text-base leading-relaxed text-foreground">{text}</p>
                </section>
              ))}
            </div>
          </section>

          <div className="mt-3.5 lg:hidden">{appCard}</div>

          <div ref={endRef} className="mt-7 flex flex-wrap items-center gap-x-3.5 gap-y-1">
            {isRead ? (
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-verde text-card"><Check aria-hidden size={20} weight="bold" /></span>
            ) : (
              <span className={`grid size-11 shrink-0 place-items-center rounded-full ${style.soft} ${style.ink}`}><BookOpen aria-hidden size={22} /></span>
            )}
            <p role="status" className="text-base flex-[1_1_180px] font-semibold text-foreground">
              {isRead
                ? es ? 'Artículo leído' : 'Article read'
                : es ? 'Se marca como leído al llegar aquí' : 'Marked as read when you get here'}
              {onPath && (
                <span className="block text-sm font-normal text-muted-foreground">
                  {es ? 'Llevas' : 'You have read'} {path.ids.filter((id) => read.includes(id)).length} {es ? 'de' : 'of'} {path.ids.length} {es ? `en «${path.es}»` : `in “${path.en}”`}
                </span>
              )}
            </p>
            <button type="button" onClick={() => onToggleRead(article.id)} className="min-h-11 text-[15px] font-semibold text-vino hover:underline underline-offset-4">
              {isRead ? (es ? 'Marcar como no leído' : 'Mark as unread') : (es ? 'Marcar como leído' : 'Mark as read')}
            </button>
          </div>

          <footer className="mt-7">
            <ul className="flex flex-wrap gap-2">
              {article.tags.map((tag) => (
                <li key={tag}>
                  <button type="button" onClick={() => onTag(tag.replace(/-/g, ' '))} className="min-h-11 rounded-full bg-card px-4 text-sm font-medium text-foreground hover:text-vino transition-colors">
                    #{tag}
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{t.medicalDisclaimer}</p>
          </footer>
        </div>
      </div>

      <nav aria-label={es ? 'Más artículos' : 'More articles'} className="mt-9 grid gap-3 lg:grid-cols-2">
        {previous && neighbor(previous, onPath ? (es ? 'Anterior de la ruta' : 'Previous on the path') : es ? 'Anterior' : 'Previous')}
        {next && (
          <div className="lg:col-start-2">
            {neighbor(next, onPath ? (es ? 'Siguiente de la ruta' : 'Next on the path') : es ? 'Siguiente' : 'Next')}
          </div>
        )}
      </nav>
    </main>
  );
}

function MobileIndex({ title, children }: { title: string; children: (close: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="lg:hidden rounded-card bg-card px-5">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex min-h-14 w-full items-center justify-between gap-3 text-left font-semibold text-foreground">
        {title}
        <CaretDown aria-hidden size={18} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="pb-2.5">{children(() => setOpen(false))}</div>}
    </div>
  );
}

function Block({ block, id, first, badge }: { block: ArticleBlock; id: string; first: boolean; badge: string }) {
  const { heading, step, paragraphs } = block;
  // The global reset sizes every <p>, so the reader's text size has to be inherited explicitly.
  const text = paragraphs.map((p, i) => <p key={i} className={`text-[length:inherit] leading-[inherit] ${i > 0 ? 'mt-[0.9em]' : ''}`}>{p}</p>);
  if (step === undefined) {
    return (
      <div className={first ? '' : heading ? 'mt-[1.9em]' : 'mt-[0.9em]'}>
        {heading && (
          <h2 id={id} data-article-heading tabIndex={-1} className="mb-[0.4em] text-[1.28em] leading-tight focus:outline-none">{heading}</h2>
        )}
        {text}
      </div>
    );
  }
  return (
    <div className={`grid grid-cols-[38px_minmax(0,1fr)] gap-x-3.5 ${first ? '' : 'mt-[1.1em]'}`}>
      <span className={`grid size-[38px] place-items-center rounded-full text-base font-semibold ${badge}`}>{step}</span>
      <div className="pt-[0.2em]">
        {heading && (
          <h2 id={id} data-article-heading tabIndex={-1} className="mb-[0.35em] text-[1.12em] leading-snug focus:outline-none">{heading}</h2>
        )}
        {text}
      </div>
    </div>
  );
}
