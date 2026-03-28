import { useRef } from 'react';
import { useI18n } from '@rspress/core/runtime';
import { Download, Link, Sparkles } from 'lucide-react';
import { useScrollReveal } from '../../hooks/useScrollReveal';
import shared from './shared.module.css';
import styles from './HowItWorks.module.css';

export function HowItWorks() {
  const t = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  useScrollReveal(ref);

  const steps = [
    { num: '1', Icon: Download, titleKey: 'step1Title', descKey: 'step1Desc' },
    { num: '2', Icon: Link, titleKey: 'step2Title', descKey: 'step2Desc' },
    { num: '3', Icon: Sparkles, titleKey: 'step3Title', descKey: 'step3Desc' },
  ];

  return (
    <section className={styles.section}>
      <div className={`${styles.container} ${shared.reveal}`} ref={ref}>
        <h2 className={styles.title}>{t('howItWorksTitle')}</h2>
        <div className={styles.steps}>
          {steps.map((step) => (
            <div key={step.num} className={styles.step}>
              <div className={styles.stepNumber}>{step.num}</div>
              <div className={styles.stepIconWrap}>
                <step.Icon size={28} color="#818cf8" />
              </div>
              <h3 className={styles.stepTitle}>{t(step.titleKey)}</h3>
              <p className={styles.stepDesc}>{t(step.descKey)}</p>
            </div>
          ))}
          <div className={styles.connector} />
          <div className={styles.connector2} />
        </div>
      </div>
    </section>
  );
}
