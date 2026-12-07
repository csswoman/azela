'use client';

import { useState } from 'react';
import Link from 'next/link';
import { landingContent } from './landingContent';
import { Icon } from '@/components/ui/Icon';
import s from './FaqSection.module.css';
import { stagger } from './useReveal';

export function FaqSection({ language }: { language: 'es' | 'en' }) {
  const t = landingContent[language];
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section id="faq" className={s.section} aria-labelledby="faq-title">
      <div className={s.left}>
        <h2 id="faq-title" data-reveal>{t.faq.title}</h2>
        <div className={s.helpCard} data-reveal="scale" style={stagger(1)}>
          <span className={s.helpIcon} aria-hidden="true"><Icon name="info" size={20} /></span>
          <h3>{t.faq.help}</h3>
          <p>{t.faq.helpBody}</p>
          <div className={s.actions}>
            <Link href="/privacy#contacto" className={s.secondaryBtn}>
              {t.faq.contact}<Icon name="arrow_forward" size={16} />
            </Link>
          </div>
        </div>
      </div>

      <div className={s.list}>
        {t.faq.items.map((item, i) => {
          const isOpen = openIndex === i;
          const panelId = `faq-panel-${i}`;
          const buttonId = `faq-trigger-${i}`;
          return (
            <div key={item.q} className={s.item} data-open={isOpen} data-reveal style={stagger(i * 0.6)}>
              <h3 className={s.questionHeading}>
                <button
                  id={buttonId}
                  type="button"
                  className={s.trigger}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenIndex(isOpen ? null : i)}
                >
                  <span>{item.q}</span>
                  <span className={s.plusIcon} aria-hidden="true" />
                </button>
              </h3>
              <div id={panelId} role="region" aria-labelledby={buttonId} className={s.panel} data-open={isOpen}>
                <div className={s.panelInner}>
                  <p>{item.a}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
