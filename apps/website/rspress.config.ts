import { defineConfig } from '@rspress/core';
import path from 'path';

export default defineConfig({
  root: 'docs',
  title: 'design-pilot',
  description: 'AI-driven Figma automation via natural language',
  icon: '',
  logoText: 'design-pilot',
  outDir: 'doc_build',
  globalUIComponents: [
    path.join(__dirname, 'components', 'LangProvider.tsx'),
  ],
  builderConfig: {
    dev: {
      hmr: false,
    },
  },
  themeConfig: {
    nav: [
      {
        text: 'Guide',
        link: '/guide/getting-started',
      },
    ],
    sidebar: {
      '/guide/': [
        {
          text: 'Guide',
          items: [
            {
              text: 'Getting Started',
              link: '/guide/getting-started',
            },
            {
              text: 'What Can I Do?',
              link: '/guide/what-can-i-do',
            },
            {
              text: 'MCP Configuration',
              link: '/guide/mcp-config',
            },
            {
              text: 'Troubleshooting',
              link: '/guide/troubleshooting',
            },
          ],
        },
      ],
    },
    socialLinks: [
      {
        icon: 'github',
        mode: 'link',
        content: 'https://github.com/Mr-wang007s/figma-pilot',
      },
    ],
    darkMode: true,
    enableScrollToTop: true,
    footer: {
      message: '<p>MIT Licensed | design-pilot</p>',
    },
  },
});
