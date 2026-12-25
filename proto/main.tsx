import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import Link from 'next/link';
import '@/styles/globals.css';
import './proto.css';
import { Icon } from '@/components/ui/Icon';
import { Logo } from '@/components/ui/Logo';
import { landingContent } from '@/features/landing/landingContent';
import { EditorialHero } from '@/features/landing/EditorialHero';
import { FaqSection } from '@/features/landing/FaqSection';
import base from '@/features/landing/Landing.module.css';
import s from './landing.module.css';
import { ActiveProvider } from './features';
import { CycleChapter, LogChapter, MealsChapter, MovementChapter, SkinChapter, SymptomsChapter, VisitChapter } from './chapters';
import { FeaturesIntro, Final, ForYou, OverTime, Privacy } from './sections';

const t = landingContent.es;
const NAV = [['for-you', t.nav[0]], ['dashboard-preview', t.nav[1]], ['how-it-works', 'Con el tiempo'], ['privacy', t.nav[3]], ['faq', t.nav[4]]];

function Landing() {
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));

  useEffect(() => {
    const root = document.documentElement;
    const watch = new MutationObserver(() => setDark(root.classList.contains('dark')));
    watch.observe(root, { attributeFilter: ['class'] });
    const scroll = () => {
      setScrolled(scrollY > 24);
    };
    scroll();
    addEventListener('scroll', scroll, { passive: true });
    return () => { watch.disconnect(); removeEventListener('scroll', scroll); };
  }, []);

  return (
    <div className={`${base.landing} ${s.page}`} data-appearance={dark ? 'dark' : 'light'} id="top">
      <a href="#main" className={base.skip}>{t.skip}</a>
      <header className={base.header} data-scrolled={scrolled || menu}>
        <div className={base.headerInner}>
          <a href="#top" className={base.brand} aria-label="Azela"><Logo size={40} priority />Azela</a>
          <nav className={base.desktopNav} aria-label={t.menu}>{NAV.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}</nav>
          <div className={base.controls}>
            <button type="button" onClick={() => { document.documentElement.dataset.theme = dark ? 'light' : 'dark'; }} aria-label={t.theme}><Icon name={dark ? 'light_mode' : 'dark_mode'} size={19} /></button>
            <Link className={base.login} href="/login">{t.login}</Link>
            <Link className={base.signup} href="/register">{t.signup}</Link>
            <button type="button" className={base.menuButton} aria-label={t.menu} aria-expanded={menu} aria-controls="menu" onClick={() => setMenu(!menu)}><Icon name={menu ? 'close' : 'menu'} size={22} /></button>
          </div>
        </div>
        {menu && <nav id="menu" className={base.mobileNav} aria-label={t.menu}>{NAV.map(([id, label]) => <a key={id} href={`#${id}`} onClick={() => setMenu(false)}>{label}</a>)}<Link href="/login">{t.login}</Link><Link href="/register">{t.signup}</Link></nav>}
      </header>
      <main id="main">
        <EditorialHero language="es" />
        <ForYou />
        <section id="dashboard-preview" className={s.features} aria-labelledby="explorer-title">
          <FeaturesIntro />
          <LogChapter />
          <SymptomsChapter />
          <CycleChapter />
          <MealsChapter />
          <MovementChapter />
          <SkinChapter />
          <VisitChapter />
        </section>
        <OverTime />
        <Privacy />
        <FaqSection language="es" />
        <Final />
      </main>
      <footer className={`${base.container} ${base.footer}`}><a href="#top" className={base.brand}><Logo size={32} />Azela</a><p>{t.disclaimer} {t.photoNote}</p><div><Link href="/privacy">{t.privacyLabel}</Link><Link href="/terms">{t.terms}</Link></div></footer>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<ActiveProvider><Landing /></ActiveProvider>);
