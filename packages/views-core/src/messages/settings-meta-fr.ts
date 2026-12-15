import type { LocaleMessages } from '@venda/admin';

// French for the words index.ts declares in English for the settings
// screens: page titles, links and descriptions, and the Settings screen.
export const settingsMetaFr: LocaleMessages = {
  'pages.settings.title': 'Paramètres',
  'pages.settings.description':
    'La configuration de ce site : ses fichiers, ses personnes et ses clés.',
  'pages.site.general.title': 'Général',
  'pages.site.general.label': 'Général',
  'pages.site.general.description':
    'Le nom, l’adresse, la description, le logo, les liens et le thème du site, et le texte qui ouvre chaque écran.',
  'pages.site.redirects.title': 'Redirections',
  'pages.site.redirects.label': 'Redirections',
  'pages.site.redirects.description':
    'Les anciens chemins et leur nouvelle adresse, gardés dans site.ts. Un chemin finissant par /* couvre tous les chemins en dessous.',
  'pages.site.collections.title': 'Collections',
  'pages.site.collections.label': 'Collections',
  'pages.site.collections.description':
    'Chaque collection et ses champs, tels que son config.ts les déclare.',
  'pages.site.model.title': 'Collection',
  'pages.content.problems.title': 'Problèmes de contenu',
  'pages.content.problems.label': 'Problèmes de contenu',
  'pages.content.problems.description':
    'Les fichiers qui ne correspondent pas à leur modèle. Corrigez-les dans l’admin ou avec `venda push`.'
};
