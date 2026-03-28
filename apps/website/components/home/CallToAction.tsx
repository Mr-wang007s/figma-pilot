import { useI18n } from '@rspress/core/runtime';
import { ArrowRight, BookOpen, Stars } from 'lucide-react';
import styles from './CallToAction.module.css';

export function CallToAction() {
  const t = useI18n();

  return (
    <section className={styles.section}>
      <h2 className={styles.title}>{t('ctaTitle')}</h2>
      <div className={styles.ctaGroup}>
        <a href="/guide/getting-started" className={styles.ctaPrimary}>
          <span>{t('ctaCta')}</span>
          <ArrowRight size={16} />
        </a>
        <a href="/guide/what-can-i-do" className={styles.ctaSecondary}>
          <BookOpen size={16} />
          <span>{t('ctaDocs')}</span>
        </a>
        <a
          href="https://github.com/Mr-wang007s/figma-pilot"
          target="_blank"
          rel="noopener noreferrer"
          className={styles.ctaSecondary}
        >
          <Stars size={16} />
          <span>GitHub</span>
        </a>
      </div>
    </section>
  );
}
