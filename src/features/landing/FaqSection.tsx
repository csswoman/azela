import Link from 'next/link';
import { landingContent } from './landingContent';
import { Icon } from '@/components/ui/Icon';
import s from './FaqSection.module.css';
import { stagger } from './useReveal';

export function FaqSection({ language }: { language: 'es' | 'en' }) {
  const t = landingContent[language];

  return (
    <section id="faq" className={s.section} aria-labelledby="faq-title">
      <div className={s.left}>
        <h2 id="faq-title" data-reveal>{t.faq.title}</h2>
        <div className={s.helpCard} data-reveal="scale" style={stagger(1)}>
          <span className={s.helpIcon} aria-hidden="true"><Icon name="info" size={20} /></span>
          <h3>{t.faq.help}</h3>
          <p>{t.disclaimer}</p>
          <div className={s.actions}>
            <Link href="/dashboard" className={s.primaryBtn}>
              {t.explore}<Icon name="arrow_forward" size={16} />
            </Link>
            <Link href="/privacy#contacto" className={s.secondaryBtn}>
              {t.faq.contact}
            </Link>
          </div>
        </div>
      </div>

      <div className={s.list}>
        {t.faq.items.map((item, i) => (
          <details key={item.q} open={i === 0} data-reveal style={stagger(i * 0.6)}>
            <summary>
              <span>{item.q}</span>
              <span className={s.plusIcon} aria-hidden="true" />
            </summary>
            <p>{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
