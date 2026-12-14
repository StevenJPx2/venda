import { defineSite } from 'venda';

export default defineSite({
  name: 'Field Journal',
  url: 'https://journal.example.com',
  screens: {
    'content.index':
      'Everything this site publishes, from journal posts to the home page.',
    settings: 'How the Field Journal is run: its files, its people and its keys.'
  },
  locales: ['en', 'fr'],
  description: 'Notes from building a CMS that keeps content in Git.',
  social: [{ label: 'GitHub', url: 'https://github.com/StevenJPx2/venda' }],
  theme: { accent: '#16a34a' },
  robots: ['/drafts'],
  redirects: [
    { from: '/blog/*', to: '/journal/*' },
    { from: '/about-us', to: '/about', status: 308 }
  ]
});
