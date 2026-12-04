import Image from 'next/image';
import { Icon } from '@/components/ui/Icon';
import { landingContent } from './landingContent';
import s from './BodiesBand.module.css';
import { stagger } from './useReveal';

// Order matters: the two fuller-figured portraits (lilac, rose) sit at 2 and 4,
// mirrored around the centre, so they never crowd each other and both stay
// visible when mobile drops the outer pair.
const MODELS = [
  { key: 'sport', src: '/landing/model-sport.webp', width: 803, height: 1200 },
  { key: 'lilac', src: '/landing/model-lilac.webp', width: 745, height: 1200 },
  { key: 'mint', src: '/landing/model-mint.webp', width: 803, height: 1200 },
  { key: 'rose', src: '/landing/model-rose.webp', width: 784, height: 1200 },
  { key: 'coral', src: '/landing/model-coral.webp', width: 851, height: 1200 },
] as const;

/** "Whoever you are": who Azela is for, with the campaign portraits as a lineup. */
export function BodiesBand({ language }: { language: 'es' | 'en' }) {
  const t = landingContent[language];
  const b = t.bodies;
  return (
    <section id="for-you" className={s.band} aria-labelledby="bodies-title">
      <div className={s.inner}>
        <div className={s.header}>
          <div data-reveal>
            <p className={s.eyebrow}>{b.eyebrow}</p>
            <h2 id="bodies-title">{b.title}</h2>
          </div>
          <p className={s.intro} data-reveal style={stagger(1)}>{b.body}</p>
        </div>

        <div className={s.lineup} data-reveal="fade">
          {MODELS.map((model, i) => (
            // Centre portrait first, then outwards.
            <figure key={model.key} className={s.model} data-reveal="rise" style={stagger(Math.abs(i - 2) * 1.5)}>
              <Image src={model.src} alt={b.alts[model.key]} width={model.width} height={model.height} sizes="(max-width: 760px) 42vw, 22vw" />
            </figure>
          ))}
        </div>

        <h3 className={s.profilesLabel} data-reveal>{b.profilesLabel}</h3>
        <ul className={s.profiles}>
          {b.profiles.map((profile, i) => (
            <li key={profile.title} className={s.profile} data-tone={i} data-reveal="scale" style={stagger(i)}>
              <span className={s.profileIcon} aria-hidden="true"><Icon name={profile.icon} size={20} /></span>
              <h4>{profile.title}</h4>
              <p>{profile.desc}</p>
            </li>
          ))}
        </ul>

        <div className={s.footer}>
          <ul className={s.points}>
            {b.points.map((point) => (
              <li key={point.title}>
                <Icon name={point.icon} size={16} />
                {point.title}
              </li>
            ))}
          </ul>
          <p className={s.note}>{t.photoNote}</p>
        </div>
      </div>
    </section>
  );
}
