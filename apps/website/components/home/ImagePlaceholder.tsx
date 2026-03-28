import { ImageIcon } from 'lucide-react';
import styles from './ImagePlaceholder.module.css';

interface ImagePlaceholderProps {
  label: string;
  width?: string;
  height?: string;
  recommendedSize?: string;
}

export function ImagePlaceholder({ label, width = '100%', height = '280px', recommendedSize }: ImagePlaceholderProps) {
  return (
    <div className={styles.placeholder} style={{ width, height }}>
      <ImageIcon size={36} className={styles.placeholderIcon} />
      <span className={styles.placeholderLabel}>{label}</span>
      {recommendedSize && <span className={styles.placeholderSize}>{recommendedSize}</span>}
    </div>
  );
}
