import Image from 'next/image';
import { Icon } from '@/components/ui/Icon';
import { MoodFace } from '@/features/cycle/components/logVisuals';
import { Mood } from '@/types';
import { landingContent } from './landingContent';
import s from './Sections.module.css';
import { stagger } from './useReveal';

/** Photo and accent per moment, in the order of `moments.items`. */
const LOOK = [
  { photo: 'pmos', focus: '50% 24%', icon: 'mood', tone: 'rosa' },
  { photo: 'habitos', focus: '50% 12%', icon: 'eco', tone: 'verde' },
  { photo: 'ciclo', focus: '50% 50%', icon: 'nightlight', tone: 'durazno' },
  { photo: 'consulta', focus: '50% 24%', icon: 'description', tone: 'rosa' },
];
const MOODS = [Mood.ROUGH, Mood.DOWN, Mood.OKAY, Mood.GOOD, Mood.GREAT];

/** What changes from the first entry to the appointment: a photo and one small detail per moment. */
export function Moments({ language }: { language: 'es' | 'en' }) {
  const t = landingContent[language].moments;
  return (
    <section id="how-it-works" className={s.time} aria-labelledby="time-title">
      <div className={s.wrap}>
        <h2 id="time-title" className={s.title} data-reveal>{t.title[0]}<br />{t.title[1]}</h2>
        <ol className={s.timeline}>
          {t.items.map((item, i) => {
            const { photo, focus, icon, tone } = LOOK[i];
            return (
              <li key={photo} data-reveal style={stagger(i)}>
                <div className={s.moment}>
                  <figure><Image src={`/landing/explorer/${photo}.webp`} alt={item.alt} fill sizes="(max-width: 760px) 74vw, (max-width: 1000px) 50vw, 300px" style={{ objectFit: 'cover', objectPosition: focus }} /></figure>
                  <div className={s.detail} aria-hidden="true">
                    {item.note
                      ? <><i data-tone={tone}><Icon name={icon} size={19} /></i><span><b>{item.note[0]}</b><small>{item.note[1]}</small></span></>
                      : <span className={s.faces}>{MOODS.map((m) => <MoodFace key={m} mood={m} filled={m === Mood.GOOD} className={m === Mood.GOOD ? 'size-9' : 'size-6'} />)}</span>}
                  </div>
                </div>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
