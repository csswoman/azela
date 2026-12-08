'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/i18n/LanguageContext';
import { useTheme } from '@/lib/theme';
import { Logo } from '@/components/ui/Logo';
import { Icon } from '@/components/ui/Icon';
import type { Language } from '@/i18n/translations';

export interface LegalNavSection {
  id: string;
  title: string;
}

export interface LegalHighlight {
  title: string;
  description: string;
}

export interface LegalMetaItem {
  label: string;
  value: string;
}

interface LegalDocumentLayoutProps {
  title: string;
  subtitle: string;
  meta: LegalMetaItem[];
  highlights: LegalHighlight[];
  sections: LegalNavSection[];
  tocLabel: string;
  crossLink: {
    href: string;
    label: string;
  };
  children: React.ReactNode;
}

const UI_COPY: Record<
  Language,
  {
    backToLanding: string;
    backToLandingLong: string;
    switchLangLabel: string;
    switchThemeLabel: string;
    footer: string;
    tocAriaLabel: string;
  }
> = {
  es: {
    backToLanding: 'Volver al inicio',
    backToLandingLong: 'Volver a la página principal',
    switchLangLabel: 'Switch to English',
    switchThemeLabel: 'Cambiar tema',
    footer: 'Azela · Salud integral y sincronía para SOMP y tu ciclo',
    tocAriaLabel: 'Secciones del documento',
  },
  en: {
    backToLanding: 'Back to home',
    backToLandingLong: 'Back to the landing page',
    switchLangLabel: 'Cambiar a español',
    switchThemeLabel: 'Toggle theme',
    footer: 'Azela · Holistic health & cycle sync for PMOS',
    tocAriaLabel: 'Document sections',
  },
};

/**
 * Shared Read-mode layout for public legal documents (/privacy, /terms).
 * Connects to LanguageContext and ThemeProvider so language & appearance
 * match the user's landing/app selection.
 */
export function LegalDocumentLayout({
  title,
  subtitle,
  meta,
  highlights,
  sections,
  tocLabel,
  crossLink,
  children,
}: LegalDocumentLayoutProps) {
  const { language, setLanguage } = useLanguage();
  const { theme, setTheme } = useTheme();
  const ui = UI_COPY[language];

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  return (
    <div className="garden-canvas min-h-screen w-full text-foreground">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-border/70 bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-8">
          <Link href="/" className="group flex min-h-10 items-center gap-2.5 text-foreground no-underline">
            <Logo size={32} className="transition-transform group-hover:rotate-45" />
            <span className="text-base font-semibold tracking-tight">Azela</span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLanguage(language === 'es' ? 'en' : 'es')}
              aria-label={ui.switchLangLabel}
              lang={language === 'es' ? 'en' : 'es'}
              className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-full border border-border/80 bg-card px-3 text-xs font-semibold text-foreground transition-colors hover:bg-surface-hover"
            >
              {language === 'es' ? 'EN' : 'ES'}
            </button>

            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label={ui.switchThemeLabel}
              className="inline-flex size-10 items-center justify-center rounded-full border border-border/80 bg-card text-foreground transition-colors hover:bg-surface-hover"
            >
              <Icon name={theme === 'dark' ? 'light_mode' : 'dark_mode'} size={18} />
            </button>

            <Link
              href="/"
              className="inline-flex min-h-10 items-center gap-2 rounded-full border border-border/80 bg-card px-4 text-xs font-semibold text-foreground no-underline transition-colors hover:bg-surface-hover sm:text-sm"
            >
              <Icon name="arrow_back" size={16} />
              <span>{ui.backToLanding}</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Document Container */}
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-8 sm:py-14 md:py-16">
        {/* Document Header */}
        <div className="max-w-[68ch]">
          <h1 className="m-0 text-3xl font-semibold tracking-tight text-foreground sm:text-5xl">
            {title}
          </h1>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">
            {subtitle}
          </p>
          <dl className="mt-6 flex flex-wrap gap-x-6 gap-y-2 border-t border-border/60 pt-4 text-xs text-muted-foreground sm:text-sm">
            {meta.map((item) => (
              <div key={item.label} className="flex items-baseline gap-1.5">
                <dt className="font-semibold text-foreground">{item.label}:</dt>
                <dd className="m-0">{item.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Core Commitments Strip (hairline-divided, no repetitive icon cards) */}
        <div className="mt-10 grid divide-y divide-border/70 rounded-[24px] border border-border/70 bg-card/80 md:grid-cols-3 md:divide-x md:divide-y-0">
          {highlights.map((item) => (
            <div key={item.title} className="p-5 sm:p-6">
              <h2 className="m-0 text-base font-semibold text-foreground">{item.title}</h2>
              <p className="mb-0 mt-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                {item.description}
              </p>
            </div>
          ))}
        </div>

        {/* Mobile / Tablet Jump Index */}
        <nav
          aria-label={ui.tocAriaLabel}
          className="mt-8 rounded-[20px] border border-border/70 bg-card/60 p-4 lg:hidden"
        >
          <p className="m-0 mb-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {tocLabel}
          </p>
          <div className="flex flex-wrap gap-2">
            {sections.map((sec) => (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                className="inline-flex min-h-10 items-center rounded-full border border-border/70 bg-background/70 px-3.5 text-xs font-medium text-foreground no-underline transition-colors hover:bg-surface-hover"
              >
                {sec.title}
              </a>
            ))}
          </div>
        </nav>

        {/* Two-Column Reading Layout: Sticky Outline + Optimal Measure Content */}
        <div className="mt-10 grid gap-10 lg:mt-14 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-14">
          <aside className="hidden lg:block">
            <div className="sticky top-24">
              <p className="m-0 mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {tocLabel}
              </p>
              <nav className="flex flex-col gap-1" aria-label={ui.tocAriaLabel}>
                {sections.map((sec) => (
                  <a
                    key={sec.id}
                    href={`#${sec.id}`}
                    className="flex min-h-10 items-center rounded-full px-3 text-sm font-medium text-muted-foreground no-underline transition-colors hover:bg-surface-hover hover:text-foreground"
                  >
                    <span className="truncate">{sec.title}</span>
                  </a>
                ))}
              </nav>
            </div>
          </aside>

          {/* Document Body constrained to 65-75ch for comfortable reading */}
          <article className="max-w-[68ch] divide-y divide-border/60">
            {children}
          </article>
        </div>

        {/* Bottom Cross-Navigation */}
        <div className="mt-16 flex flex-col items-start justify-between gap-4 border-t border-border/70 pt-8 sm:flex-row sm:items-center">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-6 text-sm font-semibold text-foreground no-underline transition-colors hover:bg-surface-hover"
          >
            <Icon name="arrow_back" size={18} />
            <span>{ui.backToLandingLong}</span>
          </Link>

          <Link
            href={crossLink.href}
            className="inline-flex min-h-11 items-center text-sm font-semibold text-muted-foreground no-underline transition-colors hover:text-foreground"
          >
            {crossLink.label}
          </Link>
        </div>
      </main>

      {/* Footer */}
      <footer className="mt-12 border-t border-border/60 bg-surface/30 py-6 text-center text-xs text-muted-foreground sm:text-sm">
        <p className="m-0">{ui.footer}</p>
      </footer>
    </div>
  );
}
