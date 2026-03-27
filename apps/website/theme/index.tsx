import { Layout as BasicLayout } from '@rspress/core/theme-original';
import { LangToggle } from '../components/LangToggle';

const Layout = () => {
  return <BasicLayout beforeNavTitle={<LangToggle />} />;
};

export { Layout };
export * from '@rspress/core/theme-original';
