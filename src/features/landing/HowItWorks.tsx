import { Icon } from '@/components/ui/Icon';
import s from './HowItWorks.module.css';

const bars = [36, 56, 100, 48, 70, 40, 48];

export function HowItWorks({ language }: { language: 'es' | 'en' }) {
  const es = language === 'es';
  const copy = es
    ? {
        eyebrow: 'Cómo funciona',
        title: 'Tres pasos, a tu ritmo.',
        steps: [
          {
            num: '01',
            title: 'Registra cómo te sientes',
            desc: 'Síntomas, ánimo, energía y descanso en menos de un minuto al día.',
          },
          {
            num: '02',
            title: 'Reconoce tus patrones',
            desc: 'Ve tus registros junto a tu ciclo, tu medicación y tus rutinas.',
          },
          {
            num: '03',
            title: 'Llévalo a tu consulta',
            desc: 'Elige qué secciones incluir y descarga tu informe en PDF.',
          },
        ],
        energy: 'Energía 7/10',
        mood: 'Ánimo · Tranquila',
        pdf: 'Mi resumen de salud.pdf',
      }
    : {
        eyebrow: 'How it works',
        title: 'Three steps, at your pace.',
        steps: [
          {
            num: '01',
            title: 'Log how you feel',
            desc: 'Symptoms, mood, energy, and rest in less than a minute a day.',
          },
          {
            num: '02',
            title: 'Spot your patterns',
            desc: 'See your logs alongside your cycle, medication, and routines.',
          },
          {
            num: '03',
            title: 'Bring it to your visit',
            desc: 'Choose which sections to include and download your PDF summary.',
          },
        ],
        energy: 'Energy 7/10',
        mood: 'Mood · Calm',
        pdf: 'My health summary.pdf',
      };

  return (
    <section id="how-it-works" className={s.band} aria-labelledby="how-it-works-title">
      <div className={s.inner}>
        <p className={s.eyebrow}>{copy.eyebrow}</p>
        <h2 id="how-it-works-title" className={s.title}>{copy.title}</h2>
        <div className={s.grid}>
          <article className={s.card}>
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

          <article className={s.card}>
            <div>
              <span className={s.num}>{copy.steps[1].num}</span>
              <h3>{copy.steps[1].title}</h3>
              <p>{copy.steps[1].desc}</p>
            </div>
            <div className={s.bars} aria-hidden="true">
              {bars.map((height, i) => (
                <span key={i} className={i === 2 ? s.barActive : s.bar} style={{ height: `${height}%` }} />
              ))}
            </div>
          </article>

          <article className={s.card}>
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
