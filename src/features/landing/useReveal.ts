'use client';

import { useEffect, type CSSProperties, type RefObject } from 'react';

const PENDING = '[data-reveal]:not([data-revealed])';

/**
 * Scroll reveal for the landing. Elements opt in with `data-reveal` (optionally
 * `"scale" | "left" | "right" | "rise" | "fade"`) and a stagger index via `stagger(i)`.
 *
 * Content is only hidden once this hook marks the root with `data-motion="on"`, so
 * server HTML, no-JS and reduced-motion visitors always see everything. Nodes mounted
 * later (e.g. FAQ items re-keyed by a language switch) are picked up by a MutationObserver.
 */
export function useReveal(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !('IntersectionObserver' in window) || !('MutationObserver' in window)) {
      el.querySelectorAll<HTMLElement>(PENDING).forEach((t) => { t.dataset.revealed = 'true'; });
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          (entry.target as HTMLElement).dataset.revealed = 'true';
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: '0px 0px -10% 0px', threshold: 0 },
    );
    const watch = (scope: ParentNode) => {
      if (scope instanceof HTMLElement && scope.matches(PENDING)) observer.observe(scope);
      scope.querySelectorAll(PENDING).forEach((t) => observer.observe(t));
    };

    watch(el);
    const mutations = new MutationObserver((records) => {
      for (const record of records) record.addedNodes.forEach((node) => { if (node instanceof HTMLElement) watch(node); });
    });
    mutations.observe(el, { childList: true, subtree: true });
    el.dataset.motion = 'on';

    return () => {
      observer.disconnect();
      mutations.disconnect();
    };
  }, [root]);
}

/** Stagger index consumed by the reveal animation delay (`--i`). */
export const stagger = (i: number) => ({ '--i': i }) as CSSProperties;
