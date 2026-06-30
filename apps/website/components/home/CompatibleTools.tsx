import { useRef } from 'react';
import { useI18n } from '@rspress/core/runtime';
import { Bot, Zap, Code2, Wind, Braces } from 'lucide-react';
import { useScrollReveal } from '../../hooks/useScrollReveal';
import shared from './shared.module.css';
import styles from './CompatibleTools.module.css';

const TOOLS = [
  { Icon: Bot, name: 'Claude Code', color: '#d4a574' },
  { Icon: Zap, name: 'Cursor', color: '#00b4d8' },
  { Icon: Code2, name: 'CodeBuddy', color: '#6366f1' },
  { Icon: Wind, name: 'Windsurf', color: '#06d6a0' },
  { Icon: Braces, name: 'VS Code + Copilot', color: '#0078d4' },
];

export function CompatibleTools() {
  const t = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  useScrollReveal(ref);

  return (
    <section className={styles.section}>
      <div className={`${styles.container} ${shared.reveal}`} ref={ref}>
        <h2 className={styles.title}>{t('compatibleTitle')}</h2>
        <div className={styles.logos}>
          {TOOLS.map((tool) => (
            <div key={tool.name} className={styles.toolCard}>
              {/* 📸 占位区域：后续替换为各 AI 工具的官方 Logo SVG/PNG */}
              <div className={styles.toolIconWrap}>
                <tool.Icon size={24} color={tool.color} />
              </div>
              <span className={styles.toolName}>{tool.name}</span>
            </div>
          ))}
        </div>
        <p className={styles.note}>{t('compatibleSubtitle')}</p>
      </div>
    </section>
  );
}
