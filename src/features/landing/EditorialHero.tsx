'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { Logo } from '@/components/ui/Logo';
import { landingContent } from './landingContent';
import styles from './Editorial.module.css';
import layout from './Landing.module.css';

export function EditorialHero({ language }: { language: 'es' | 'en' }) {
  const [paused, setPaused] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const t = landingContent[language];
  const h = t.hero;

  // Play only while the hero is on screen and motion is allowed; the poster covers every other case.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let visible = true;
    const sync = () => {
      if (paused || reducedMotion.matches || !visible || document.hidden) video.pause();
      else video.play().catch(() => {});
    };
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }, { threshold: 0.05 });
    observer.observe(video);
    reducedMotion.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    sync();
    return () => {
      observer.disconnect();
      reducedMotion.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [paused, videoFailed]);

  return <section className={styles.hero} data-paused={paused} aria-labelledby="landing-title">
    <div className={styles.sky} aria-hidden="true">
      <div className={styles.warmth} />
    </div>
    <div className={styles.art} aria-hidden="true">
      {!videoFailed ? (
        <video
          ref={videoRef}
          className={styles.heroVideo}
          poster="/hero-women-poster.webp"
          muted
          loop
          playsInline
          preload="auto"
          disablePictureInPicture
          onError={() => setVideoFailed(true)}
        >
          <source src="/hero-women.webm" type="video/webm" />
          <source src="/hero-women.mp4" type="video/mp4" onError={() => setVideoFailed(true)} />
        </video>
      ) : (
        <img className={styles.heroVideo} src="/hero-women-poster.webp" alt="" />
      )}
      <div className={styles.scrim} />
    </div>
    <div className={`${layout.container} ${styles.heroInner}`}>
      <div className={styles.copy}>
        <p className={styles.eyebrow}>{h.eyebrow}</p>
        <h1 id="landing-title">{h.title}<em>{h.accent}</em></h1>
        <p>{h.body}</p>
        <div className={layout.actions}>
          <Link href="/register" className={layout.primary}>{t.start}<Icon name="arrow_forward" size={20} /></Link>
          <a href="#dashboard-preview" className={layout.secondary}><Icon name="play_circle" size={21} />{h.secondary}</a>
        </div>
        <ul className={styles.benefits}>
          {h.benefits.map(({ icon, label }) => <li key={icon}><Icon name={icon} size={25} /><span>{label}</span></li>)}
        </ul>
        <p className={styles.browserNote}>{h.note}</p>
      </div>
      {/* A glimpse of the real "today" screen, styled with the app tokens. */}
      <aside className={`app-surface ${styles.todayCard}`} aria-label={`${t.sample}: ${h.card.title}`}>
        <div className={`bg-card rounded-[28px] border border-border text-foreground ${styles.todayInner}`}>
          <div className="flex items-start justify-between gap-3 px-4 pt-4 pb-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="size-9 rounded-xl bg-rosa-soft grid place-items-center shrink-0" aria-hidden="true"><Logo size={20} /></span>
              <div className="min-w-0">
                <p className="text-[15px] font-semibold leading-tight text-foreground">{h.card.title}</p>
                <p className="text-[11px] text-muted-foreground leading-snug truncate">{h.card.date}</p>
              </div>
            </div>
            <span className="rounded-full border border-border px-2 py-0.5 text-[10px] font-medium text-muted-foreground whitespace-nowrap">{t.sample}</span>
          </div>

          <div className="flex flex-col gap-2 px-2">
            <section className="rounded-[20px] bg-muted/60 p-3">
              <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[.06em] text-muted-foreground">
                <Icon name="monitor_heart" size={14} className="text-rosa" />{h.card.symptoms}
              </p>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {h.card.symptomChips.map(({ label, level, intensity }) => (
                  <li key={label} className="inline-flex items-center gap-1.5 rounded-full bg-card border border-border pl-2.5 pr-2 py-1 text-xs">
                    <span className="font-semibold">{label}</span>
                    <span className="text-muted-foreground">{level}</span>
                    <span className="flex gap-0.5" aria-hidden="true">
                      {[0, 1, 2].map(i => <span key={i} className={`size-1.5 rounded-full ${i < intensity ? 'bg-rosa' : 'bg-border-empty'}`} />)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-[20px] bg-muted/60 p-3">
              <p className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-[.06em] text-muted-foreground">
                <span className="inline-flex items-center gap-2"><Icon name="medication" size={14} className="text-verde-ink" />{h.card.meds}</span>
                <span className="normal-case tracking-normal tabular-nums text-foreground">{h.card.medsValue}</span>
              </p>
              <ul className="mt-2 grid grid-cols-2 gap-1.5">
                {h.card.doses.map(({ label, done, status }) => (
                  <li
                    key={label}
                    className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold ${done ? 'bg-verde-soft text-verde-ink' : `border border-dashed border-border text-muted-foreground ${styles.pendingDose}`}`}
                  >
                    {done
                      ? <span className="size-4 rounded-full bg-verde-ink text-card grid place-items-center" aria-hidden="true"><Icon name="check" size={10} /></span>
                      : <span className="size-4 rounded-full border-[1.5px] border-current" aria-hidden="true" />}
                    {label}
                    <span className="sr-only">: {status}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-[20px] bg-muted/60 p-3">
              <p className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-[.06em] text-muted-foreground">
                <span className="inline-flex items-center gap-2"><Icon name="bolt" size={14} className="text-durazno-ink" />{h.card.energy}</span>
                <span className="normal-case tracking-normal tabular-nums text-foreground">6<span className="text-muted-foreground">/10</span></span>
              </p>
              <span className="mt-2.5 flex gap-[3px]" role="img" aria-label={h.card.energyLabel}>
                {Array.from({ length: 10 }, (_, i) => (
                  <span key={i} className={`h-1.5 flex-1 rounded-full ${i < 6 ? styles.energyOn : 'bg-border-empty'}`} style={i < 6 ? { animationDelay: `${0.9 + i * 0.06}s` } : undefined} />
                ))}
              </span>
            </section>
          </div>

          <p className="flex items-center gap-1.5 px-4 pt-3 pb-3.5 text-[11px] text-muted-foreground">
            <span className="size-1.5 rounded-full bg-verde" aria-hidden="true" />{h.card.synced}
          </p>
        </div>
      </aside>
    </div>
    <a href="#for-you" className={styles.scrollCue} aria-hidden="true" tabIndex={-1}><span />{language === 'es' ? 'Descubre' : 'Scroll'}</a>
    <button type="button" className={styles.motionControl} onClick={() => setPaused(value => !value)}>
      <Icon name={paused ? 'play_arrow' : 'pause'} size={17} />{paused ? h.play : h.pause}
    </button>
  </section>;
}
