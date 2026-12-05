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
import { ProductExplorer } from './ProductExplorer';
import { EditorialHero } from './EditorialHero';
import { HowItWorks } from './HowItWorks';
import { PrivacyBento } from './PrivacyBento';
import { FaqSection } from './FaqSection';
import { AirbrushBloom } from './AirbrushBloom';
import { BodiesBand } from './BodiesBand';
import { useReveal, stagger } from './useReveal';

const anchors = ['pmos', 'cycle', 'nutrition', 'movement', 'care'];

export default function Landing() {
  const { language, setLanguage } = useLanguage();
  const { theme, setTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('pmos');
  const [explorerVisible, setExplorerVisible] = useState(false);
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
    <div ref={rootRef} className={styles.landing} id="top" data-appearance={theme}>
      <a href="#main-content" className={styles.skip}>{t.skip}</a>
      <header className={styles.header} data-scrolled={scrolled || menuOpen}>
        <div className={styles.headerInner}>
          <Link href="/" className={styles.brand} aria-label="Azela">
            <Logo size={40} priority />Azela
          </Link>
          <nav className={styles.desktopNav} aria-label={t.menu}>
            {t.nav.map((label, i) => <a key={label} href={`#${anchors[i]}`} onClick={e => { e.preventDefault(); selectAnchor(anchors[i]); }} aria-current={explorerVisible && activeSection === anchors[i] ? 'location' : undefined}>{label}</a>)}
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

        <BodiesBand language={language} />

        <ProductExplorer language={language} onFeatureChange={feature => setActiveSection(feature === 'habits' ? 'care' : anchors.includes(feature) ? feature : 'pmos')} />

        <HowItWorks language={language} />

        <PrivacyBento language={language} />

        <FaqSection language={language} />
        <section className={styles.final}>
          <AirbrushBloom className={styles.finalBloom} />
          <Image src="/landing/final-yoga.webp" alt="" width={600} height={1349} sizes="260px" className={`${styles.finalPhoto} ${styles.finalPhotoLeft}`} data-reveal="rise" style={stagger(1)} />
          <Image src="/landing/final-stretch.webp" alt="" width={440} height={1137} sizes="210px" className={`${styles.finalPhoto} ${styles.finalPhotoRight}`} data-reveal="rise" style={stagger(3)} />
          <div className={styles.container}>
            <div data-reveal="scale"><Logo size={56} className={styles.finalLogo} /></div>
            <h2 data-reveal style={stagger(1)}>{t.final.title}</h2>
            <p data-reveal style={stagger(2)}>{t.final.body}</p>
            <div className={styles.actions} data-reveal style={stagger(3)}>{action('/register', t.start, true)}{action('/dashboard', t.explore)}</div>
          </div>
        </section>
      </main>
      <footer className={`${styles.container} ${styles.footer}`}><a href="#top" className={styles.brand}><Logo size={32} />Azela</a><p>{t.disclaimer}</p><div><Link href="/privacy">{t.privacyLabel}</Link><Link href="/terms">{t.terms}</Link></div></footer>
    </div>
  );
}
