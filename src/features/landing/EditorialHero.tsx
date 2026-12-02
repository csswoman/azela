'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { landingContent } from './landingContent';
import styles from './Editorial.module.css';
import layout from './Landing.module.css';

export function EditorialHero({ language }: { language: 'es' | 'en' }) {
  const [paused, setPaused] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const t = landingContent[language];
  const es = language === 'es';

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (paused || reducedMotion) {
      video.pause();
      return;
    }
    video.play().catch(() => {});
  }, [paused]);

  return <section className={styles.hero} data-paused={paused} aria-labelledby="landing-title">
    <div className={styles.sky} aria-hidden="true">
      <div className={styles.warmth} />
    </div>
    <div className={styles.art} aria-hidden="true">
      {!videoFailed ? (
        <video
          ref={videoRef}
          className={styles.heroVideo}
          poster="/hero-poster.webp"
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          onError={() => setVideoFailed(true)}
        >
          <source src="/hero-home.webm" type="video/webm" />
          <source src="/hero-home-loop.mp4" type="video/mp4" />
        </video>
      ) : (
        <div className={styles.portrait} style={{ background: 'var(--blush)' }} />
      )}
      <div className={styles.scrim} />
    </div>
    <div className={`${layout.container} ${styles.heroInner}`}>
      <div className={styles.copy}>
        <h1 id="landing-title">{t.hero.title}<em>{t.hero.accent}</em></h1>
        <p>{t.hero.body}</p>
        <div className={layout.actions}>
          <Link href="/register" className={layout.primary}>{t.start}<Icon name="arrow_forward" size={20} /></Link>
          <a href="#dashboard-preview" className={layout.secondary}><Icon name="play_circle" size={21} />{t.hero.secondary}</a>
        </div>
        <ul className={styles.benefits}>
          {[['pmos', t.nav[0]], ['fitness_center', t.nav[2]], ['nutrition', t.nav[1]]].map(([icon, label]) => <li key={icon}><Icon name={icon} size={25} /><span>{label}</span></li>)}
        </ul>
        <p className={styles.browserNote}>{t.hero.note}</p>
      </div>
    </div>
    <button type="button" className={styles.motionControl} onClick={() => setPaused(value => !value)}>
      <Icon name={paused ? 'play_arrow' : 'pause'} size={17} />{es ? (paused ? 'Activar movimiento' : 'Pausar movimiento') : (paused ? 'Play motion' : 'Pause motion')}
    </button>
  </section>;
}
