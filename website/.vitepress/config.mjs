// The website at tryspectrail.com. The quick start page includes docs/quick-start.md,
// so GitHub and the website always show the same text.
import { defineConfig } from 'vitepress';

const SITE = 'https://tryspectrail.com';
const DESCRIPTION = 'Spectrail adds optional modules to OpenSpec: readable specs, designs next to specs, '
  + 'a progress board, and a shared vocabulary. For greenfield and brownfield projects.';

const modules = [
  { text: 'Readable specs', link: '/modules/readable-specs' },
  { text: 'Designs next to specs', link: '/modules/designs' },
  { text: 'Progress board', link: '/modules/progress-board' },
  { text: 'Shared vocabulary', link: '/modules/shared-vocabulary' },
];

export default defineConfig({
  title: 'Spectrail',
  description: DESCRIPTION,
  lang: 'en',
  cleanUrls: true,
  // The address of the user's own dashboard.
  ignoreDeadLinks: ['http://localhost:5174'],
  srcExclude: ['sample/**'],
  sitemap: { hostname: SITE },
  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/mark.svg' }],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:site_name', content: 'Spectrail' }],
    ['meta', { property: 'og:image', content: `${SITE}/shots/board.png` }],
    ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
  ],
  transformHead: ({ pageData }) => [
    ['meta', { property: 'og:title', content: pageData.title || 'Spectrail' }],
    ['meta', { property: 'og:description', content: pageData.description || DESCRIPTION }],
  ],
  themeConfig: {
    logo: { src: '/mark.svg', alt: '' },
    nav: [
      { text: 'Quick start', link: '/quick-start' },
      { text: 'Modules', items: modules },
      { text: 'New to OpenSpec?', link: '/what-is-openspec' },
    ],
    sidebar: [
      {
        text: 'Start',
        items: [
          { text: 'New to OpenSpec?', link: '/what-is-openspec' },
          { text: 'Quick start', link: '/quick-start' },
        ],
      },
      { text: 'Modules', items: modules },
    ],
    outline: [2, 3],
    search: { provider: 'local' },
    socialLinks: [{ icon: 'github', link: 'https://github.com/goodniceweb/spectrail' }],
  },
});
