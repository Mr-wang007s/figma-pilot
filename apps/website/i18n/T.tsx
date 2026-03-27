import { type ReactNode } from 'react';
import { useLang } from './context';

interface TProps {
  en: ReactNode;
  zh: ReactNode;
}

export function T({ en, zh }: TProps) {
  const { lang } = useLang();
  return <>{lang === 'zh' ? zh : en}</>;
}
