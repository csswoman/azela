'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/i18n/LanguageContext';
import { useTheme } from '@/lib/theme';
import { Icon } from '@/components/ui/Icon';
import { Flower } from '@/components/ui/Flower';
import { landingContent } from './landingContent';
import styles from './Landing.module.css';
import { ProductExplorer } from './ProductExplorer';
import { EditorialHero } from './EditorialHero';
import { HowItWorks } from './HowItWorks';
import { PrivacyBento } from './PrivacyBento';
import { FaqSection } from './FaqSection';
import { AirbrushBloom } from './AirbrushBloom';

const anchors = ['pmos', 'nutrition', 'movement', 'care'];

export default function Landing() {
  const { language, setLanguage } = useLanguage();
  const { theme, setTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('pmos');
  const [explorerVisible, setExplorerVisible] = useState(false);
  const t = landingContent[language];

  useEffect(() => {
    const lang = new URLSearchParams(window.location.search).get('lang');
    if (lang === 'es' || lang === 'en') setLanguage(lang);
    // Read the shared-link language only on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { document.documentElement.lang = language; }, [language]);

  useEffect(() => {
    const target = document.getElementById('dashboard-preview');
    if (!target) return;
    const observer = new IntersectionObserver(
      ([entry]) => setExplorerVisible(entry.isIntersecting),
      { rootMargin: '-15% 0px -35% 0px', threshold: 0 },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  const selectAnchor = (anchor: string) => {
    setActiveSection(anchor);
    setMenuOpen(false);
    if (window.location.hash !== `#${anchor}`) {
      window.history.replaceState(null, '', `#${anchor}`);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
    document.getElementById('dashboard-preview')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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

  const action = (href: string, label: string, primary = false) => (
    <Link href={href} className={primary ? styles.primary : styles.secondary}>
      {label}<Icon name="arrow_forward" size={18} />
    </Link>
  );

  return (
    <div className={styles.landing} id="top" data-appearance={theme}>
      <a href="#main-content" className={styles.skip}>{language === 'es' ? 'Ir al contenido' : 'Skip to content'}</a>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/" className={styles.brand} aria-label="Azela">
            <Flower petal="var(--blossom-soft)" center="var(--sun)" outline="var(--blossom)" className="size-8" />Azela
          </Link>
          <nav className={styles.desktopNav} aria-label={t.menu}>
            {t.nav.map((label, i) => <a key={label} href={`#${anchors[i]}`} onClick={e => { e.preventDefault(); selectAnchor(anchors[i]); }} aria-current={explorerVisible && activeSection === anchors[i] ? 'location' : undefined}>{label}</a>)}
          </nav>
          <div className={styles.controls}>
            <button onClick={() => setLanguage(language === 'es' ? 'en' : 'es')} aria-label={t.language} lang={language === 'es' ? 'en' : 'es'}>{language === 'es' ? 'EN' : 'ES'}</button>
            <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={t.theme}><Icon name={theme === 'dark' ? 'light_mode' : 'dark_mode'} size={19} /></button>
            <Link className={styles.login} href="/login">{t.login}</Link>
            <button className={styles.menuButton} aria-label={t.menu} aria-expanded={menuOpen} aria-controls="landing-menu" onClick={() => setMenuOpen(!menuOpen)}><Icon name={menuOpen ? 'close' : 'menu'} size={22} /></button>
          </div>
        </div>
        {menuOpen && <nav id="landing-menu" className={styles.mobileNav} aria-label={t.menu}>
          {t.nav.map((label, i) => <a key={label} href={`#${anchors[i]}`} onClick={e => { e.preventDefault(); selectAnchor(anchors[i]); }}>{label}</a>)}
          <Link href="/login">{t.login}</Link>
        </nav>}
      </header>

      <main id="main-content">
        <EditorialHero language={language} />

        <ProductExplorer language={language} onFeatureChange={feature => setActiveSection(feature === 'habits' ? 'care' : anchors.includes(feature) ? feature : 'pmos')} />

        <HowItWorks language={language} />

        <PrivacyBento language={language} />

        <FaqSection language={language} />
        <section className={styles.final}><AirbrushBloom className={styles.finalBloom} /><div className={styles.container}><h2>{t.final.title}</h2><p>{t.final.body}</p><div className={styles.actions}>{action('/register', t.start, true)}{action('/dashboard', t.explore)}</div></div></section>
      </main>
      <footer className={`${styles.container} ${styles.footer}`}><a href="#top" className={styles.brand}><Flower petal="var(--blossom-soft)" center="var(--sun)" outline="var(--blossom)" className="size-7" />Azela</a><p>{t.disclaimer}</p><div><Link href="/privacy">{t.privacyLabel}</Link><Link href="/terms">{t.terms}</Link></div></footer>
    </div>
  );
}
