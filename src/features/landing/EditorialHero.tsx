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
        <h1 id="landing-title">{h.title}<em>{h.accent}</em></h1>
        <p>{h.body}</p>
        {/* Lead with discovery (the guest dashboard); account creation lives in the header and the closing section. */}
        <div className={layout.actions}>
          <Link href="/dashboard" className={layout.primary}>{h.secondary}<Icon name="arrow_forward" size={20} /></Link>
        </div>
        <p className={styles.browserNote}>{h.note}</p>
      </div>
    </div>
    <button type="button" className={styles.motionControl} onClick={() => setPaused(value => !value)} aria-label={paused ? h.play : h.pause} title={paused ? h.play : h.pause}>
      <Icon name={paused ? 'play_arrow' : 'pause'} size={18} />
    </button>
  </section>;
}
