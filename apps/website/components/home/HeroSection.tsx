import { useI18n } from '@rspress/core/runtime';
import { Terminal, ArrowDown } from 'lucide-react';
import { ImagePlaceholder } from './ImagePlaceholder';
import styles from './HeroSection.module.css';

export function HeroSection() {
  const t = useI18n();

  return (
    <section className={styles.hero}>
      <div className={styles.heroContent}>
        <img src="/logo.svg" alt="design-pilot logo" className={styles.heroLogo} />
        <h1 className={styles.brandName}>{t('heroName')}</h1>
        <p className={styles.tagline}>{t('heroText')}</p>
        <p className={styles.subtitle}>{t('heroTagline')}</p>
        <div className={styles.ctaGroup}>
          <a href="/guide/getting-started" className={styles.ctaPrimary}>
            {t('heroCta')} →
          </a>
          <a
            href="https://github.com/Mr-wang007s/figma-pilot"
            target="_blank"
            rel="noopener noreferrer"
            className={styles.ctaSecondary}
          >
            {t('heroGithub')} ★
          </a>
        </div>
      </div>

      <div className={styles.demoArea}>
        <div className={styles.commandWindow}>
          <div className={styles.windowHeader}>
            <div className={styles.windowDots}>
              <span /><span /><span />
            </div>
            <div className={styles.windowLabel}>
              <Terminal size={12} />
              <span>AI Terminal</span>
            </div>
          </div>
          <div className={styles.commandLine}>
            &gt; &quot;Create a login card with email, password and submit button&quot;
          </div>
          <div className={styles.resultLine}>
            <span className={styles.resultLineIcon}>✓</span>
            batch_design: Created 6 nodes
          </div>
          <div className={styles.resultLine}>
            <span className={styles.resultLineIcon}>✓</span>
            Screenshot verified ✅
          </div>
        </div>

        <div className={styles.connectionLine}>
          <ArrowDown size={20} color="#6366f1" style={{ opacity: 0, animation: 'fadeIn 0.4s ease 4s forwards' }} />
        </div>

        {/* 📸 占位：AI 生成的 Figma 设计结果截图 — 展示上面命令实际在 Figma 中创建出的登录卡片效果 */}
        <div className={styles.pluginPreview}>
          <ImagePlaceholder
            label="AI 生成的 Figma 设计结果截图 — 展示命令执行后在 Figma 中创建的登录卡片（含 email/password 输入框和 submit 按钮）"
            height="320px"
            recommendedSize="推荐尺寸: 640×360px · PNG/WebP"
          />
        </div>
      </div>
    </section>
  );
}
