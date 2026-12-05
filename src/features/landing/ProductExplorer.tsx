'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { FeaturePreview, type Feature } from './FeaturePreview';
import { landingContent } from './landingContent';
import s from './ProductExplorer.module.css';
import { stagger } from './useReveal';

const features: Feature[] = ['pmos', 'cycle', 'nutrition', 'movement', 'care', 'habits', 'report', 'partner'];

/**
 * Photo, destination and icon per feature. Guest-accessible routes where possible (see lib/guestAccess).
 * Photos are full studio frames (4:5), cropped with `cover`; `focus` is the object-position that
 * keeps the face in view when the mobile panel crops to a short strip.
 */
const stage: Record<Feature, { photo: string; href: string; icon: string; focus?: string }> = {
  pmos: { photo: '/landing/explorer/pmos.webp', href: '/pmos', icon: 'pmos' },
  cycle: { photo: '/landing/explorer/ciclo.webp', href: '/dashboard', icon: 'calendar_month', focus: '50% 30%' },
  nutrition: { photo: '/landing/explorer/nutricion.webp', href: '/nutrition', icon: 'restaurant' },
  movement: { photo: '/landing/explorer/movimiento.webp', href: '/routines', icon: 'fitness_center', focus: '50% 100%' },
  care: { photo: '/landing/explorer/piel.webp', href: '/pmos', icon: 'sparkle' },
  habits: { photo: '/landing/explorer/habitos.webp', href: '/dashboard', icon: 'habits' },
  report: { photo: '/landing/explorer/consulta.webp', href: '/register', icon: 'description', focus: '50% 35%' },
  partner: { photo: '/landing/explorer/pareja.webp', href: '/register', icon: 'favorite', focus: '50% 35%' },
};

const pad = (n: number) => String(n).padStart(2, '0');

export function ProductExplorer({ language, onFeatureChange }: { language: 'es' | 'en'; onFeatureChange?: (feature: Feature) => void }) {
  const [active, setActive] = useState(0);
  // Direction of the last change: panels enter from the side the visitor is moving towards.
  const [direction, setDirection] = useState<1 | -1>(1);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const tabsRef = useRef<HTMLDivElement>(null);
  const swipeRef = useRef<{ x: number; y: number } | null>(null);
  const [indicator, setIndicator] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const t = landingContent[language];
  const ex = t.explorer;
  const feature = features[active];
  const copy = ex.features[feature];
  const { photo, href, focus = '50% 15%' } = stage[feature];

  useEffect(() => {
    const select = () => {
      const index = features.indexOf(location.hash.slice(1) as Feature);
      if (index >= 0) { setActive(index); onFeatureChange?.(features[index]); }
    };
    select();
    window.addEventListener('hashchange', select);
    return () => window.removeEventListener('hashchange', select);
  }, [onFeatureChange]);

  // Sliding pill under the active tab; re-measured when labels change length or the bar resizes.
  useLayoutEffect(() => {
    const update = () => {
      const button = buttons.current[active];
      if (button) setIndicator({ x: button.offsetLeft, y: button.offsetTop, w: button.offsetWidth, h: button.offsetHeight });
    };
    update();
    const tabs = tabsRef.current;
    if (!tabs || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(tabs);
    return () => observer.disconnect();
  }, [active, language]);

  // When the tab bar scrolls (tablet widths), keep the active tab in view: arrows and the URL hash
  // can select a tab that sits off-screen. Scrolls only the bar, never the page.
  useEffect(() => {
    const tabs = tabsRef.current;
    const button = buttons.current[active];
    if (!tabs || !button || tabs.scrollWidth <= tabs.clientWidth) return;
    const left = button.offsetLeft - (tabs.clientWidth - button.offsetWidth) / 2;
    tabs.scrollTo({ left, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [active]);

  /** `step` is the signed move (±1 from the arrows); a tab click infers it from the index. */
  const choose = (index: number, focus = false, step?: number) => {
    const next = (index + features.length) % features.length;
    if (next === active) return;
    setDirection((step ?? next - active) > 0 ? 1 : -1);
    setActive(next);
    onFeatureChange?.(features[next]);
    if (focus) {
      buttons.current[next]?.focus();
      buttons.current[next]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  };

  return (
    <section id="dashboard-preview" className={s.explorer} aria-labelledby="explorer-title">
      <div className={s.heading}>
        <h2 id="explorer-title" data-reveal>{ex.title}</h2>
        <p data-reveal style={stagger(1)}>{ex.body}</p>
      </div>
      <div ref={tabsRef} className={s.tabs} role="tablist" aria-label={ex.tabs} data-indicator={indicator ? 'true' : undefined} data-reveal="fade" style={stagger(2)}>
        {indicator && (
          <span
            className={s.indicator}
            aria-hidden="true"
            style={{ width: indicator.w, height: indicator.h, transform: `translate(${indicator.x}px, ${indicator.y}px)` }}
          />
        )}
        {features.map((f, i) => (
          <button
            key={f}
            ref={(el) => { buttons.current[i] = el; }}
            type="button"
            role="tab"
            id={`explorer-tab-${f}`}
            aria-selected={i === active}
            aria-controls="explorer-panel"
            tabIndex={i === active ? 0 : -1}
            onClick={() => choose(i)}
            onKeyDown={(event) => {
              const next = event.key === 'ArrowRight' ? active + 1 : event.key === 'ArrowLeft' ? active - 1 : event.key === 'Home' ? 0 : event.key === 'End' ? features.length - 1 : null;
              if (next !== null) { event.preventDefault(); choose(next, true, event.key === 'ArrowLeft' || event.key === 'Home' ? -1 : 1); }
            }}
          >
            <Icon name={stage[f].icon} size={17} />
            {ex.features[f].tab}
          </button>
        ))}
      </div>
      <div
        id="explorer-panel"
        role="tabpanel"
        aria-labelledby={`explorer-tab-${feature}`}
        className={s.panel}
        data-feature={feature}
        data-direction={direction > 0 ? 'next' : 'prev'}
        data-reveal
        style={stagger(3)}
        onTouchStart={(e) => {
          if (e.touches.length !== 1) { swipeRef.current = null; return; }
          const target = e.target as HTMLElement | null;
          if (target?.closest('input, textarea, select, [role="slider"]')) {
            swipeRef.current = null;
            return;
          }
          swipeRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }}
        onTouchEnd={(e) => {
          const start = swipeRef.current;
          swipeRef.current = null;
          if (!start || e.changedTouches.length !== 1) return;
          const dx = e.changedTouches[0].clientX - start.x;
          const dy = e.changedTouches[0].clientY - start.y;
          if (Math.abs(dx) < 44 || Math.abs(dx) <= Math.abs(dy) * 1.25) return;
          choose(active + (dx < 0 ? 1 : -1), false, dx < 0 ? 1 : -1);
        }}
      >
        <div className={s.copy} key={`copy-${feature}`}>
          <p className={s.eyebrow}>
            <span className={s.eyebrowIndex}>{pad(active + 1)}</span>
            <span aria-hidden="true">/</span>
            <span>{copy.tab}</span>
          </p>
          <h3>{copy.title}</h3>
          <p className={s.lead}>{copy.body}</p>
          <ul>
            {copy.points.map((point, i) => (
              <li key={point} style={stagger(i)}>{point}</li>
            ))}
          </ul>
          <Link href={href} className={s.cta}>{copy.cta}<Icon name="arrow_forward" size={19} /></Link>
        </div>
        <div className={s.stage} key={feature}>
          <figure className={s.photo}>
            <Image src={photo} alt={copy.alt} fill sizes="(max-width: 900px) 92vw, 460px" className={s.photoImg} style={{ objectPosition: focus }} />
            <span className={s.badge}>{copy.badge}</span>
          </figure>
          <div className={s.demo}><FeaturePreview feature={feature} language={language} /></div>
          <div className={s.stageFooter}>
            <p className={s.photoDisclosure}>{t.photoNote}</p>
            <div className={s.arrows}>
              <button type="button" aria-label={ex.prev} onClick={() => choose(active - 1, false, -1)}><Icon name="chevron_left" size={22} /></button>
              <span className={s.counter} aria-live="polite">
                <span className={s.progress} aria-hidden="true"><span style={{ width: `${((active + 1) / features.length) * 100}%` }} /></span>
                {active + 1} / {features.length}
              </span>
              <button type="button" aria-label={ex.next} onClick={() => choose(active + 1, false, 1)}><Icon name="chevron_right" size={22} /></button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
