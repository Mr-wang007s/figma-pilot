import { CodeXml, Heart } from 'lucide-react';
import styles from './Footer.module.css';

export function Footer() {
  return (
    <footer className={styles.footer}>
      <img src="/logo.svg" alt="design-pilot" className={styles.footerLogo} />
      <p>
        MIT Licensed ·{' '}
        <a href="https://github.com/Mr-wang007s/figma-pilot" target="_blank" rel="noopener noreferrer">
          <CodeXml size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
          GitHub
        </a>{' '}
        · Made with <Heart size={12} style={{ verticalAlign: 'middle', color: '#ef4444' }} /> for designers
      </p>
    </footer>
  );
}
