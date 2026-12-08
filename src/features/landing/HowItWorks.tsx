import type React from 'react';
import { Icon } from '@/components/ui/Icon';
import { landingContent } from './landingContent';
import s from './HowItWorks.module.css';
import { stagger } from './useReveal';

const bars = [36, 56, 100, 48, 70, 40, 48];

export function HowItWorks({ language }: { language: 'es' | 'en' }) {
  const c = landingContent[language].steps;
  const copy = {
    eyebrow: c.eyebrow,
    title: c.title,
    steps: c.items.map((item, i) => ({ num: `0${i + 1}`, ...item })),
    energy: c.pills.energy,
    mood: c.pills.mood,
    pdf: c.pills.pdf,
  };

  return (
    <section id="how-it-works" className={s.band} aria-labelledby="how-it-works-title">
      <div className={s.inner}>
        <p className={s.eyebrow} data-reveal>{copy.eyebrow}</p>
        <h2 id="how-it-works-title" className={s.title} data-reveal style={stagger(1)}>{copy.title}</h2>
        <div className={s.grid}>
          <article className={s.card} data-reveal="scale" style={stagger(0 * 1.5 + 1)}>
            <div>
              <span className={s.num}>{copy.steps[0].num}</span>
              <h3>{copy.steps[0].title}</h3>
              <p>{copy.steps[0].desc}</p>
            </div>
            <div className={s.pills}>
              <span className={s.energyPill}>{copy.energy}</span>
              <span className={s.moodPill}>{copy.mood}</span>
            </div>
          </article>

          <article className={s.card} data-reveal="scale" style={stagger(1 * 1.5 + 1)}>
            <div>
              <span className={s.num}>{copy.steps[1].num}</span>
              <h3>{copy.steps[1].title}</h3>
              <p>{copy.steps[1].desc}</p>
            </div>
            <div className={s.barsWrap}>
              <span className={s.barsLabel}>{c.pills.week}</span>
              <div className={s.bars} aria-hidden="true">
                {bars.map((height, i) => (
                  <span key={i} className={i === 2 ? s.barActive : s.bar} style={{ height: `${height}%`, '--b': i } as React.CSSProperties} />
                ))}
              </div>
            </div>
          </article>

          <article className={s.card} data-reveal="scale" style={stagger(2 * 1.5 + 1)}>
            <div>
              <span className={s.num}>{copy.steps[2].num}</span>
              <h3>{copy.steps[2].title}</h3>
              <p>{copy.steps[2].desc}</p>
            </div>
            <div className={s.pdfPill}>
              <Icon name="description" size={18} />
              <span>{copy.pdf}</span>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
