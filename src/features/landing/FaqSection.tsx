import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { landingContent } from './landingContent';
import s from './FaqSection.module.css';

export function FaqSection({ language }: { language: 'es' | 'en' }) {
  const es = language === 'es';
  const t = landingContent[language];

  return (
    <section id="faq" className={s.section} aria-labelledby="faq-title">
      <div className={s.left}>
        <h2 id="faq-title">{t.faq.title}</h2>
        <div className={s.helpCard}>
          <h3>{es ? '¿Te queda alguna duda?' : 'Still have questions?'}</h3>
          <p>{t.disclaimer}</p>
          <div className={s.actions}>
            <Link href="/dashboard" className={s.primaryBtn}>
              {es ? 'Explorar sin cuenta' : 'Explore without account'}
            </Link>
            <Link href="/privacy#contacto" className={s.secondaryBtn}>
              {es ? 'Escríbenos' : 'Contact us'}
            </Link>
          </div>
        </div>
      </div>

      <div className={s.list}>
        {t.faq.items.map((item, i) => (
          <details key={item.q} open={i === 0}>
            <summary>
              <span>{item.q}</span>
              <span className={s.plusIcon} aria-hidden="true">
                <Icon name="add" size={20} className={s.iconClosed} />
                <Icon name="remove" size={20} className={s.iconOpen} />
              </span>
            </summary>
            <p>{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
