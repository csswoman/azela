'use client';

import { useState } from 'react';
import { CycleBeads, EffortDial, EnergyLine, Plates, Shelf, SymptomDots, Tile, VisitGraph } from './FeatureGraphics';
import { landingContent } from './landingContent';
import { TODAY } from './landingSample';
import s from './Sections.module.css';
import { stagger } from './useReveal';

/** Seven small graphics with sample data. Energy, cycle, symptoms and movement share the chosen day. */
export function FeatureBento({ language }: { language: 'es' | 'en' }) {
  const [day, setDay] = useState(TODAY);
  const t = landingContent[language].explorer;
  const shared = { day, onDay: setDay, language };
  return (
    <section id="dashboard-preview" className={s.features} aria-labelledby="explorer-title">
      <div className={s.duo}>
        <h2 id="explorer-title" className={s.title} data-reveal>{t.title}</h2>
        <p data-reveal style={stagger(1)}>{t.body}</p>
      </div>
      <div className={s.bento} data-reveal>
        <Tile feature="log" tone="blush" href="/register" language={language}><EnergyLine {...shared} /></Tile>
        <Tile feature="cycle" tone="peach" href="/dashboard" language={language}><CycleBeads {...shared} /></Tile>
        <div className={s.more}>
          <Tile feature="symptoms" tone="lavender" href="/pmos" language={language}><SymptomDots {...shared} /></Tile>
          <Tile feature="meals" tone="leaf" href="/nutrition" language={language}><Plates language={language} /></Tile>
          <Tile feature="skin" tone="cream" href="/register" language={language}><Shelf language={language} /></Tile>
          <Tile feature="movement" tone="sky" href="/routines" language={language}><EffortDial day={day} language={language} /></Tile>
          <Tile feature="visit" tone="blush" href="/register" language={language}><VisitGraph language={language} /></Tile>
        </div>
      </div>
    </section>
  );
}
