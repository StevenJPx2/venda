import { defineCollection } from 'venda';

export default defineCollection({
  name: 'Navigation',
  description: "The site's menus: links to pages, posts and other addresses.",
  kind: 'single',
  fields: {
    main: { type: 'menu', label: 'Main menu' },
    footer: { type: 'menu', label: 'Footer' }
  }
});
