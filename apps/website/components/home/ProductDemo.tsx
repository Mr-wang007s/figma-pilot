import { useRef } from 'react';
import { useI18n } from '@rspress/core/runtime';
import { Wifi, Clipboard, Activity, Cable } from 'lucide-react';
import { useScrollReveal } from '../../hooks/useScrollReveal';
import { ImagePlaceholder } from './ImagePlaceholder';
import shared from './shared.module.css';
import styles from './ProductDemo.module.css';

export function ProductDemo() {
  const t = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  useScrollReveal(ref);

  const highlights = [
    { Icon: Wifi, key: 'demoHighlight1' },
    { Icon: Clipboard, key: 'demoHighlight2' },
    { Icon: Activity, key: 'demoHighlight3' },
    { Icon: Cable, key: 'demoHighlight4' },
  ];

  return (
    <section className={styles.section}>
      <div className={`${styles.container} ${shared.reveal}`} ref={ref}>
        <h2 className={styles.title}>{t('productDemoTitle')}</h2>
        <div className={styles.grid}>
          <div className={styles.imageWrapper}>
            {/* 📸 占位：Figma 插件 MCP 面板截图 — 展示插件打开后的完整界面，包含连接状态、Token、MCP 配置 JSON、Activity 日志 */}
            <ImagePlaceholder
              label="Figma 插件 MCP 面板截图 — 展示连接状态 (ONLINE)、Token、MCP 配置 JSON、Activity 日志等完整界面"
              height="400px"
              recommendedSize="推荐尺寸: 560×720px · PNG/WebP (暗色背景)"
            />
          </div>
          <div className={styles.highlights}>
            {highlights.map((h) => (
              <div key={h.key} className={styles.highlight}>
                <div className={styles.highlightIcon}>
                  <h.Icon size={20} color="#818cf8" />
                </div>
                <div className={styles.highlightText}>
                  <h4>{t(h.key)}</h4>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
