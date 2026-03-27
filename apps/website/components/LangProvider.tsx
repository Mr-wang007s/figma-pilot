import { LangProvider } from '../i18n/context';
import type { ReactNode } from 'react';

export default function LangProviderWrapper({ children }: { children?: ReactNode }) {
  return <LangProvider>{children}</LangProvider>;
}
