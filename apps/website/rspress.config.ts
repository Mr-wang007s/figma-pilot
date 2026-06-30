import { defineConfig } from '@rspress/core';

export default defineConfig({
  root: 'docs',
  lang: 'en',
  locales: [
    {
      lang: 'en',
      label: 'English',
      title: 'design-pilot',
      description: 'AI-driven Figma automation via natural language',
    },
    {
      lang: 'zh',
      label: '简体中文',
      title: 'design-pilot',
      description: '通过自然语言驱动的 Figma 自动化设计工具',
    },
  ],
  icon: '',
  logoText: 'design-pilot',
  outDir: 'doc_build',
  builderConfig: {
    dev: {
      hmr: false,
    },
  },
  themeConfig: {
    socialLinks: [
      {
        icon: 'github',
        mode: 'link',
        content: 'https://github.com/Mr-wang007s/figma-pilot',
      },
    ],
    darkMode: true,
    enableScrollToTop: true,
  },
});
