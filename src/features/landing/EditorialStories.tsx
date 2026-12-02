import { landingContent } from './landingContent';
import styles from './Editorial.module.css';
import layout from './Landing.module.css';

export function EditorialStories({ language }: { language: 'es' | 'en' }) {
  const t = landingContent[language].editorial;
  return <section className={`${layout.container} ${styles.stories}`} aria-labelledby="everyday-title">
    <div className={styles.storyCopy}><h2 id="everyday-title">{t.everydayTitle}</h2><p>{t.everydayBody}</p></div>
    <figure className={styles.storyPhoto}>
      <div className={styles.storyPlaceholder} role="img" aria-label={t.kitchenAlt} />
      <figcaption>{t.photoNote}</figcaption>
    </figure>
  </section>;
}

export function EditorialMoments({ language }: { language: 'es' | 'en' }) {
  const t = landingContent[language].editorial;
  return <div className={`${layout.container} ${styles.moments}`}>
    <figure><div className={styles.momentPlaceholder} role="img" aria-label={t.workAlt} /><figcaption>{t.workTitle}</figcaption></figure>
    <figure><div className={styles.momentPlaceholder} role="img" aria-label={t.restAlt} /><figcaption>{t.restTitle}</figcaption></figure>
    <p>{t.photoNote}</p>
  </div>;
}
