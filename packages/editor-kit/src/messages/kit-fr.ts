// French for the shared editor kit's words.
import type { kitEn } from './kit-en';

export const kitFr: Record<keyof typeof kitEn, string> = {
  'kit.cancel': 'Annuler',
  'kit.delete': 'Supprimer',
  'kit.folder': 'Dossier',
  'kit.kept.content': 'Contenu conservé',
  'kit.kept.title': 'Conservé tel qu’écrit dans le fichier',
  'kit.fields.no-input':
    'Aucune saisie n’est installée pour les champs {type}.',
  'kit.editor.unfaithful':
    'Ce texte contient une mise en forme que l’éditeur de saisie ne peut pas conserver exactement : il est donc en lecture seule. Modifiez le fichier pour le changer.',
  'kit.link.button': 'Lien',
  'kit.link.placeholder': 'Collez ou saisissez un lien…',
  'kit.link.url': 'Adresse du lien',
  'kit.link.apply': 'Appliquer le lien',
  'kit.link.remove': 'Retirer le lien',
  'kit.kinds.all': 'Tous les types',
  'kit.kinds.image': 'Images',
  'kit.kinds.video': 'Vidéo',
  'kit.kinds.audio': 'Audio',
  'kit.kinds.document': 'Documents',
  'kit.size.bytes': '{size} o',
  'kit.size.kb': '{size} Ko',
  'kit.size.mb': '{size} Mo',
  'kit.bulk.toolbar': 'Fichiers sélectionnés',
  'kit.bulk.selected': '1 fichier sélectionné | {count} fichiers sélectionnés',
  'kit.bulk.select-all': 'Tout sélectionner',
  'kit.bulk.move-to': 'Déplacer vers…',
  'kit.bulk.move-title': 'Déplacer 1 fichier | Déplacer {count} fichiers',
  'kit.bulk.folder-help':
    'Comme blog ou team/2026. Vide les sort de tout dossier.',
  'kit.bulk.move': 'Déplacer',
  'kit.bulk.delete-title':
    'Supprimer 1 fichier ? | Supprimer {count} fichiers ?',
  'kit.bulk.delete-description':
    'Les entrées qui utilisent leurs adresses n’afficheront plus rien à cet endroit.',
  'kit.details.alt': 'Texte alternatif',
  'kit.details.alt-help':
    'Ce que montre l’image, pour les personnes qui ne la voient pas.',
  'kit.details.caption': 'Légende',
  'kit.details.caption-help':
    'Affichée sous le fichier là où le site le prévoit.',
  'kit.details.folder-help': 'Comme blog ou team/2026 ; vide pour aucun.',
  'kit.details.address': 'Adresse',
  'kit.details.save': 'Enregistrer',
  'kit.details.copy': 'Copier l’adresse',
  'kit.details.replace': 'Remplacer le fichier',
  'kit.details.delete-title': 'Supprimer ce fichier ?',
  'kit.details.unused': 'Aucune entrée ne l’utilise.',
  'kit.details.used':
    'Une entrée l’utilise et n’affichera plus rien à cet endroit. | {count} entrées l’utilisent et n’afficheront plus rien à cet endroit.',
  'kit.focus.button':
    'Définir le point focal : cliquez là où se trouve le sujet',
  'kit.focus.point': 'Point focal : {x} % en largeur, {y} % en hauteur.',
  'kit.focus.hint':
    'Cliquez sur le sujet de l’image pour que les recadrages le gardent visible.',
  'kit.focus.reset': 'Réinitialiser',
  'kit.library.empty-title': 'Aucun fichier',
  'kit.library.empty-description':
    'Importez des images, PDF, fichiers audio ou vidéo, jusqu’à 25 Mo chacun.',
  'kit.sources.add': 'Ajouter',
  'kit.toolbar.search': 'Rechercher par nom, texte alternatif ou légende',
  'kit.toolbar.search-label': 'Rechercher dans les médias',
  'kit.toolbar.kind': 'Type',
  'kit.toolbar.all-folders': 'Tous les dossiers',
  'kit.toolbar.no-folder': 'Sans dossier',
  'kit.toolbar.done': 'Terminé',
  'kit.toolbar.select': 'Sélectionner',
  'kit.toolbar.upload': 'Importer',
  'kit.usage.title': 'Utilisé dans',
  'kit.usage.failed': 'Impossible de le vérifier.',
  'kit.usage.none': 'Aucune entrée n’utilise ce fichier.',
  'kit.usage.in': 'dans {collection}'
};
