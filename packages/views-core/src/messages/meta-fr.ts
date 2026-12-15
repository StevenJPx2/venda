import type { LocaleMessages } from '@venda/admin';

// French for the words index.ts and duplicate.ts declare in English: page
// titles, links, descriptions, the views and the Duplicate action.
export const settingsMetaFr: LocaleMessages = {
  'pages.content.index.title': 'Contenu',
  'pages.content.index.label': 'Contenu',
  'pages.content.index.description': 'Articles, pages et contenu structuré.',
  'pages.content.collection.title': 'Contenu',
  'pages.content.entry.title': 'Entrée',
  'pages.content.search.title': 'Recherche',
  'pages.content.search.label': 'Recherche',
  'pages.content.search.description':
    'Les entrées de toutes les collections, par leurs mots ou leur slug.',
  'pages.content.comments.title': 'Commentaires',
  'pages.content.comments.label': 'Commentaires',
  'pages.content.comments.description':
    'Les commentaires des lecteurs, chacun en attente de l’approbation d’un administrateur ou d’un éditeur.',
  'pages.content.trash.title': 'Corbeille',
  'pages.content.trash.label': 'Corbeille',
  'pages.content.trash.description':
    'Les entrées supprimées, avec leurs modifications enregistrées et leur propriétaire conservés.',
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
    'Les fichiers qui ne correspondent pas à leur modèle. Corrigez-les dans l’admin ou avec `venda push`.',
  'actions.venda.duplicate.label': 'Dupliquer',
  'views.venda.list.label': 'Liste',
  'views.venda.table.label': 'Tableau',
  'views.venda.single.label': 'Entrée unique'
};
