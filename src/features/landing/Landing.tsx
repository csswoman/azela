'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useLanguage } from '@/i18n/LanguageContext';
import { useTheme } from '@/lib/theme';
import { Icon } from '@/components/ui/Icon';
import { Logo } from '@/components/ui/Logo';
import { landingContent } from './landingContent';
import styles from './Landing.module.css';
import sections from './Sections.module.css';
import { FeatureBento } from './FeatureBento';
import { EditorialHero } from './EditorialHero';
import { Moments } from './Moments';
import { PrivacySharing } from './PrivacySharing';
import { FaqSection } from './FaqSection';
import { ForYou } from './ForYou';
import { useReveal, stagger } from './useReveal';

const anchors = ['for-you', 'dashboard-preview', 'how-it-works', 'privacy', 'faq'];

export default function Landing() {
  const { language, setLanguage } = useLanguage();
  const { theme, setTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('for-you');
  const [scrolled, setScrolled] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const t = landingContent[language];

  useReveal(rootRef);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 24);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  useEffect(() => {
    const lang = new URLSearchParams(window.location.search).get('lang');
    if (lang === 'es' || lang === 'en') setLanguage(lang);
    // Read the shared-link language only on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { document.documentElement.lang = language; }, [language]);

  useEffect(() => {
    const elements = anchors
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);
    if (elements.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((entry) => entry.isIntersecting);
        if (visible?.target.id) setActiveSection(visible.target.id);
      },
      { rootMargin: '-20% 0px -55% 0px', threshold: 0 },
    );
    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const selectAnchor = (anchor: string) => {
    setActiveSection(anchor);
    setMenuOpen(false);
    document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        document.querySelector<HTMLButtonElement>('[aria-controls="landing-menu"]')?.focus();
      }
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [menuOpen]);

  return (
    <div ref={rootRef} className={styles.landing} id="top" data-appearance={theme}>
      <a href="#main-content" className={styles.skip}>{t.skip}</a>
      <header className={styles.header} data-scrolled={scrolled || menuOpen}>
        <div className={styles.headerInner}>
          <Link href="/" className={styles.brand} aria-label="Azela">
            <Logo size={40} priority />Azela
          </Link>
          <nav className={styles.desktopNav} aria-label={t.menu}>
            {t.nav.map((label, i) => <a key={label} href={`#${anchors[i]}`} onClick={e => { e.preventDefault(); selectAnchor(anchors[i]); }} aria-current={scrolled && activeSection === anchors[i] ? 'location' : undefined}>{label}</a>)}
          </nav>
          <div className={styles.controls}>
            <button onClick={() => setLanguage(language === 'es' ? 'en' : 'es')} aria-label={t.language} lang={language === 'es' ? 'en' : 'es'}>{language === 'es' ? 'EN' : 'ES'}</button>
            <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={t.theme}><Icon name={theme === 'dark' ? 'light_mode' : 'dark_mode'} size={19} /></button>
            <Link className={styles.login} href="/login">{t.login}</Link>
            <Link className={styles.signup} href="/register">{t.signup}</Link>
            <button className={styles.menuButton} aria-label={t.menu} aria-expanded={menuOpen} aria-controls="landing-menu" onClick={() => setMenuOpen(!menuOpen)}><Icon name={menuOpen ? 'close' : 'menu'} size={22} /></button>
          </div>
        </div>
        {menuOpen && <nav id="landing-menu" className={styles.mobileNav} aria-label={t.menu}>
          {t.nav.map((label, i) => <a key={label} href={`#${anchors[i]}`} onClick={e => { e.preventDefault(); selectAnchor(anchors[i]); }}>{label}</a>)}
          <Link href="/login">{t.login}</Link>
          <Link href="/register">{t.signup}</Link>
        </nav>}
      </header>

      <main id="main-content">
        <EditorialHero language={language} />

        <ForYou language={language} />

        <FeatureBento language={language} />

        <Moments language={language} />

        <PrivacySharing language={language} />

        <FaqSection language={language} />
        <section className={sections.final}>
          <Image src="/landing/final-yoga.webp" alt={language === 'es' ? 'Mujer practicando yoga' : 'Woman practicing yoga'} width={600} height={1349} sizes="200px" className={sections.finalLeft} data-reveal="rise" style={stagger(1)} />
          <Image src="/landing/final-stretch.webp" alt={language === 'es' ? 'Mujer estirando con calma' : 'Woman stretching calmly'} width={440} height={1137} sizes="160px" className={sections.finalRight} data-reveal="rise" style={stagger(3)} />
          <h2 data-reveal>{t.final.title}</h2>
          <p data-reveal style={stagger(1)}>{t.final.body}</p>
          <div className={sections.actions} data-reveal style={stagger(2)}>
            <Link href="/register" className={sections.primary}>{t.start}</Link>
            <Link href="/dashboard" className={sections.secondary}>{t.explore}</Link>
          </div>
        </section>
      </main>
      <footer className={`${styles.container} ${styles.footer}`}><a href="#top" className={styles.brand}><Logo size={32} />Azela</a><p>{t.disclaimer} · {t.photoNote}</p><div><Link href="/privacy">{t.privacyLabel}</Link><Link href="/terms">{t.terms}</Link></div></footer>
    </div>
  );
}
