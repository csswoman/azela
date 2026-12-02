import styles from './Editorial.module.css';

/** Independent petals keep the bloom animated without moving the photograph. */
export function AirbrushBloom({ className = '' }: { className?: string }) {
  return <div className={`${styles.bloom} ${className}`} aria-hidden="true">
    {Array.from({ length: 5 }, (_, index) => <span key={index} className={styles.petal} />)}
    <span className={styles.bloomCenter} />
  </div>;
}
