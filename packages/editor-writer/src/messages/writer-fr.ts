// French for the writer's words.
import type { writerEn } from './writer-en';

export const writerFr: Record<keyof typeof writerEn, string> = {
  'writer.title': 'Titre',
  'writer.placeholder': 'Commencez à écrire…',
  'writer.cancel': 'Annuler',
  'writer.block-types.paragraph': 'Texte',
  'writer.block-types.heading2': 'Titre',
  'writer.block-types.heading3': 'Sous-titre',
  'writer.block-types.bullet-list': 'Liste à puces',
  'writer.block-types.ordered-list': 'Liste numérotée',
  'writer.block-types.blockquote': 'Citation',
  'writer.block-types.code-block': 'Code',
  'writer.menu.turn-into': 'Transformer en',
  'writer.menu.duplicate': 'Dupliquer',
  'writer.menu.delete': 'Supprimer',
  'writer.toolbar.bold': 'Gras',
  'writer.toolbar.italic': 'Italique',
  'writer.cards.text': 'Texte',
  'writer.cards.paragraph': 'Paragraphe',
  'writer.cards.cards': 'Cartes',
  'writer.cards.divider': 'Séparateur',
  'writer.cards.blocks': 'Blocs',
  'writer.handle.insert': 'Insérer une carte',
  'writer.handle.options': 'Options du bloc',
  'writer.handle.options-hint':
    'Cliquez pour les options, faites glisser pour déplacer',
  'writer.callout.label': 'Encadré',
  'writer.callout.tone': 'Ton de l’encadré',
  'writer.callout.info': 'Info',
  'writer.callout.warn': 'Avertissement',
  'writer.reading.empty': 'Aucun mot pour l’instant',
  'writer.reading.words': '{number} mot | {number} mots',
  'writer.reading.summary': '{words} · {minutes} min de lecture',
  'writer.cover.address': 'Adresse de l’image à la une',
  'writer.cover.use': 'Utiliser l’image',
  'writer.cover.media': 'Médias',
  'writer.cover.alt': 'Image à la une',
  'writer.cover.broken': 'L’image à l’adresse {url} n’a pas pu être chargée.',
  'writer.cover.change': 'Changer',
  'writer.cover.remove': 'Retirer',
  'writer.cover.add': 'Ajouter une image à la une',
  'writer.cover.choose-title': 'Choisir une image à la une',
  'writer.cover.choose-description':
    'Choisissez un fichier, ou importez-en un d’abord.',
  'writer.details.title': 'Détails de l’entrée',
  'writer.details.description':
    'Le fichier, sa date de publication et ses champs.',
  'writer.details.publish-date': 'Date de publication',
  'writer.details.no-input':
    'Aucune saisie n’est installée pour les champs datetime.'
};
