import { useRef } from 'react';
import { useI18n } from '@rspress/core/runtime';
import { Paintbrush, Search, LayoutGrid, Palette, Replace, Download } from 'lucide-react';
import { useScrollReveal } from '../../hooks/useScrollReveal';
import shared from './shared.module.css';
import styles from './FeatureGrid.module.css';

const FEATURES = [
  { Icon: Paintbrush, titleKey: 'feature1Title', descKey: 'feature1Desc', exampleKey: 'feature1Example' },
  { Icon: Search, titleKey: 'feature2Title', descKey: 'feature2Desc', exampleKey: 'feature2Example' },
  { Icon: LayoutGrid, titleKey: 'feature3Title', descKey: 'feature3Desc', exampleKey: 'feature3Example' },
  { Icon: Palette, titleKey: 'feature4Title', descKey: 'feature4Desc', exampleKey: 'feature4Example' },
  { Icon: Replace, titleKey: 'feature5Title', descKey: 'feature5Desc', exampleKey: 'feature5Example' },
  { Icon: Download, titleKey: 'feature6Title', descKey: 'feature6Desc', exampleKey: 'feature6Example' },
];

export function FeatureGrid() {
  const t = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  useScrollReveal(ref);

  return (
    <section className={styles.section}>
      <div className={`${styles.container} ${shared.reveal}`} ref={ref}>
        <h2 className={styles.title}>{t('featureGridTitle')}</h2>
        <p className={styles.subtitle}>{t('featureGridSubtitle')}</p>
        <div className={styles.grid}>
          {FEATURES.map((f) => (
            <div key={f.titleKey} className={styles.card}>
              <div className={styles.cardIconWrap}>
                <f.Icon size={22} color="#818cf8" />
              </div>
              <h3 className={styles.cardTitle}>{t(f.titleKey)}</h3>
              <p className={styles.cardDesc}>{t(f.descKey)}</p>
              <p className={styles.example}>{t(f.exampleKey)}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
