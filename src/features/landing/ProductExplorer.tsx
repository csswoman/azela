'use client';

import { useEffect, useRef, useState } from 'react';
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
  pmos: { photo: '/landing/explorer/pmos.webp', href: '/pmos', icon: 'pmos', focus: '35% 35%' },
  cycle: { photo: '/landing/explorer/ciclo.webp', href: '/dashboard', icon: 'calendar_month', focus: '38% 45%' },
  nutrition: { photo: '/landing/explorer/nutricion.webp', href: '/nutrition', icon: 'restaurant', focus: '38% 30%' },
  movement: { photo: '/landing/explorer/movimiento.webp', href: '/routines', icon: 'fitness_center', focus: '32% 72%' },
  care: { photo: '/landing/explorer/piel.webp', href: '/pmos', icon: 'sparkle', focus: '38% 28%' },
  habits: { photo: '/landing/explorer/habitos.webp', href: '/dashboard', icon: 'habits', focus: '38% 28%' },
  report: { photo: '/landing/explorer/consulta.webp', href: '/register', icon: 'description', focus: '38% 42%' },
  partner: { photo: '/landing/explorer/pareja.webp', href: '/register', icon: 'favorite', focus: '38% 42%' },
};

const pad = (n: number) => String(n).padStart(2, '0');

function PhoneFrame({ featureKey, children }: { featureKey: string; children: React.ReactNode }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const pausedRef = useRef(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = 0;

    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    let rafId = 0;
    let timerId = 0;
    let cancelled = false;

    const animateScroll = (from: number, to: number, duration: number, onDone: () => void) => {
      const start = performance.now();
      const step = (now: number) => {
        if (cancelled) return;
        if (pausedRef.current) {
          timerId = window.setTimeout(() => {
            if (!cancelled) animateScroll(el.scrollTop, to, duration, onDone);
          }, 400);
          return;
        }
        const t = Math.min(1, (now - start) / duration);
        // Smooth ease-in-out cubic
        const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        el.scrollTop = from + (to - from) * eased;
        if (t < 1) {
          rafId = requestAnimationFrame(step);
        } else {
          onDone();
        }
      };
      rafId = requestAnimationFrame(step);
    };

    const runCycle = () => {
      if (cancelled) return;
      const maxScroll = el.scrollHeight - el.clientHeight;
      if (maxScroll <= 12) return;
      animateScroll(0, maxScroll, Math.max(2200, maxScroll * 18), () => {
        timerId = window.setTimeout(() => {
          if (cancelled) return;
          animateScroll(el.scrollTop, 0, Math.max(1600, maxScroll * 12), () => {
            timerId = window.setTimeout(runCycle, 1400);
          });
        }, 1400);
      });
    };

    timerId = window.setTimeout(runCycle, 1000);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
    };
  }, [featureKey]);

  return (
    <div
      className={s.iphone}
      onPointerEnter={() => { pausedRef.current = true; }}
      onPointerLeave={() => { pausedRef.current = false; }}
      onFocusCapture={() => { pausedRef.current = true; }}
      onBlurCapture={() => { pausedRef.current = false; }}
      onTouchStart={() => { pausedRef.current = true; }}
    >
      <div className={s.iphoneScreen}>
        <div className={s.iphoneIsland} aria-hidden="true" />
        <div ref={scrollRef} className={s.iphoneScroll}>
          {children}
        </div>
        <div className={s.iphoneHomeBar} aria-hidden="true" />
      </div>
    </div>
  );
}

export function ProductExplorer({ language, onFeatureChange }: { language: 'es' | 'en'; onFeatureChange?: (feature: Feature) => void }) {
  const [active, setActive] = useState(0);
  // Direction of the last change: panels enter from the side the visitor is moving towards.
  const [direction, setDirection] = useState<1 | -1>(1);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const chipsRef = useRef<HTMLDivElement>(null);
  const swipeRef = useRef<{ x: number; y: number } | null>(null);
  const t = landingContent[language];
  const ex = t.explorer;
  const feature = features[active];
  const copy = ex.features[feature];
  const { photo, href, focus = '38% 30%' } = stage[feature];

  useEffect(() => {
    const select = () => {
      const index = features.indexOf(location.hash.slice(1) as Feature);
      if (index >= 0) { setActive(index); onFeatureChange?.(features[index]); }
    };
    select();
    window.addEventListener('hashchange', select);
    return () => window.removeEventListener('hashchange', select);
  }, [onFeatureChange]);

  // Keep active mobile chip scrolled into view.
  useEffect(() => {
    const chips = chipsRef.current;
    const button = chips?.children[active] as HTMLElement | undefined;
    if (!chips || !button || chips.scrollWidth <= chips.clientWidth) return;
    const left = button.offsetLeft - (chips.clientWidth - button.offsetWidth) / 2;
    chips.scrollTo({ left: Math.max(0, left), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [active]);

  /** `step` is the signed move (±1 from swipe/arrows); a click infers it from the index. */
  const choose = (index: number, focusEl = false, step?: number) => {
    const next = (index + features.length) % features.length;
    if (next === active) return;
    setDirection((step ?? next - active) > 0 ? 1 : -1);
    setActive(next);
    onFeatureChange?.(features[next]);
    if (focusEl) {
      buttons.current[next]?.focus();
    }
  };

  return (
    <section id="dashboard-preview" className={s.explorer} aria-labelledby="explorer-title">
      <div className={s.leftCol}>
        <div className={s.heading}>
          <h2 id="explorer-title" data-reveal>{ex.title}</h2>
          <p data-reveal style={stagger(1)}>{ex.body}</p>
        </div>

        {/* Mobile/tablet single-row horizontal chip scroller */}
        <div ref={chipsRef} className={s.mobileChips} aria-label={ex.tabs}>
          {features.map((f, i) => (
            <button
              key={f}
              type="button"
              aria-pressed={i === active}
              onClick={() => choose(i)}
            >
              <Icon name={stage[f].icon} size={16} />
              {ex.features[f].tab}
            </button>
          ))}
        </div>

        {/* Desktop vertical accordion list */}
        <div className={s.accordion} aria-label={ex.tabs} data-reveal="fade" style={stagger(2)}>
          {features.map((f, i) => {
            const isOpen = i === active;
            const item = ex.features[f];
            const itemHref = stage[f].href;
            const panelId = `explorer-accordion-panel-${f}`;
            return (
              <div key={f} className={s.accItem} data-open={isOpen}>
                <button
                  ref={(el) => { buttons.current[i] = el; }}
                  type="button"
                  className={s.accTrigger}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => choose(i)}
                  onKeyDown={(event) => {
                    const next = event.key === 'ArrowDown' ? active + 1 : event.key === 'ArrowUp' ? active - 1 : event.key === 'Home' ? 0 : event.key === 'End' ? features.length - 1 : null;
                    if (next !== null) { event.preventDefault(); choose(next, true, event.key === 'ArrowUp' || event.key === 'Home' ? -1 : 1); }
                  }}
                >
                  <span className={s.accIndex}>{pad(i + 1)}</span>
                  <span className={s.accTitle}>{item.tab}</span>
                </button>
                <div id={panelId} className={s.accPanel} data-open={isOpen}>
                  <div className={s.accPanelInner}>
                    <h3>{item.title}</h3>
                    <p className={s.lead}>{item.body}</p>
                    <Link href={itemHref} className={s.cta}>{item.cta}<Icon name="arrow_forward" size={17} /></Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Mobile active feature copy */}
        <div className={s.mobileCopy} key={`mobile-copy-${feature}`}>
          <h3>{copy.title}</h3>
          <p className={s.lead}>{copy.body}</p>
          <Link href={href} className={s.cta}>{copy.cta}<Icon name="arrow_forward" size={17} /></Link>
        </div>
      </div>

      <div
        id="explorer-panel"
        className={s.stageWrap}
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
        <div className={s.stage} key={feature}>
          <figure className={s.photo}>
            <Image src={photo} alt={copy.alt} fill sizes="(max-width: 900px) 0px, 420px" className={s.photoImg} style={{ objectPosition: focus }} />
            <span className={s.badge}>{copy.badge}</span>
          </figure>
          <div className={s.demo}>
            <PhoneFrame featureKey={feature}>
              <FeaturePreview feature={feature} language={language} />
            </PhoneFrame>
          </div>
          <div className={s.stageFooter}>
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
