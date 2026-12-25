'use client';

import { useState } from 'react';
import Image from 'next/image';
import { Icon } from '@/components/ui/Icon';
import { tileId } from './FeatureGraphics';
import { landingContent, type LandingFeature } from './landingContent';
import s from './Sections.module.css';
import { stagger } from './useReveal';

// Order matters: the two fuller-figured portraits (lilac, rose) sit at 2 and 4, mirrored around the
// centre, so they never crowd each other and both stay visible when mobile drops the outer pair.
const MODELS = [['sport', 803], ['lilac', 745], ['mint', 803], ['rose', 784], ['coral', 851]] as const;
const ICONS: Record<LandingFeature, string> = { log: 'mood', cycle: 'calendar_month', symptoms: 'pmos', meals: 'restaurant', skin: 'skincare', movement: 'fitness_center', visit: 'description' };
/** Where each profile in `bodies.profiles` could start, in the same order. */
const START: LandingFeature[][] = [['symptoms', 'meals', 'visit'], ['log', 'symptoms', 'visit'], ['cycle', 'log', 'movement'], ['meals', 'movement', 'skin']];

/** Who Azela is for, and which features to look at first. */
export function ForYou({ language }: { language: 'es' | 'en' }) {
  const [who, setWho] = useState(0);
  const { bodies: b, explorer } = landingContent[language];
  return (
    <section id="for-you" className={s.forYou} aria-labelledby="bodies-title">
      <div className={s.wrap}>
        <div className={s.duo}>
          <h2 id="bodies-title" className={s.title} data-reveal>{b.title}</h2>
          <p data-reveal style={stagger(1)}>{b.body}</p>
        </div>
        <div className={s.lineup} data-reveal="fade">
          {MODELS.map(([key, width]) => <Image key={key} src={`/landing/model-${key}.webp`} alt={b.alts[key]} width={width} height={1200} sizes="(max-width: 760px) 36vw, 18vw" />)}
        </div>
        <div className={s.who}>
          <h3 id="who-title">{b.profilesLabel}</h3>
          <div role="group" aria-labelledby="who-title" className={s.whoPick}>
            {b.profiles.map((p, i) => (
              <button key={p.icon} type="button" aria-pressed={i === who} onClick={() => setWho(i)}><Icon name={p.icon} size={20} />{p.title}</button>
            ))}
          </div>
          <div className={s.whoAnswer} aria-live="polite">
            <p>{b.profiles[who].desc}</p>
            <div>
              <span>{explorer.startWith}</span>
              {START[who].map((f) => <a key={f} href={`#${tileId(f)}`}><Icon name={ICONS[f]} size={18} />{explorer.tiles[f].title}</a>)}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
