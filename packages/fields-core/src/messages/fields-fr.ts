// French for the field inputs' words.
import type { fieldsEn } from './fields-en';

export const fieldsFr: Record<keyof typeof fieldsEn, string> = {
  'fields.blocks.name': 'bloc {number}',
  'fields.blocks.gone': 'Ce champ n’accepte plus les blocs {type}.',
  'fields.blocks.add': 'Ajouter un bloc',
  'fields.color.pick': 'Choisir une couleur',
  'fields.datetime.clear': 'Effacer',
  'fields.datetime.pick-day': 'Choisir un jour',
  'fields.group.no-input': 'Aucune saisie installée pour les champs {type}.',
  'fields.history.removed': 'Supprimée',
  'fields.history.show': 'Afficher l’historique',
  'fields.history.empty':
    'Aucune version pour l’instant : la publication écrit la première.',
  'fields.image.choose': 'Choisir',
  'fields.image.choose-image': 'Choisir une image',
  'fields.image.choose-file': 'Choisir un fichier',
  'fields.image.choose-help':
    'Choisissez un fichier, ou importez-en un d’abord.',
  'fields.json.invalid':
    'JSON pas encore valide ; la dernière valeur valide est conservée.',
  'fields.link.address': 'Adresse',
  'fields.link.help':
    'Une image, un PDF, un fichier audio ou vidéo sur le web, jusqu’à 25 Mo.',
  'fields.link.add': 'Ajouter',
  'fields.list.no-input': 'Aucune saisie installée pour les éléments {type}.',
  'fields.list.move-up': 'Monter l’élément {number}',
  'fields.list.move-down': 'Descendre l’élément {number}',
  'fields.list.remove': 'Retirer l’élément {number}',
  'fields.list.add': 'Ajouter',
  'fields.menu.add': 'Ajouter un élément',
  'fields.menu.item-label': 'Libellé',
  'fields.menu.link-placeholder': 'Une page, ou /chemin ou https://…',
  'fields.menu.nest': 'Ajouter un élément sous {name}',
  'fields.menu.this-item': 'cet élément',
  'fields.menu.item': 'élément',
  'fields.multiselect.placeholder': 'Choisir',
  'fields.references.empty': 'Rien ne pointe ici pour l’instant.',
  'fields.relation.read-failed': 'Impossible de lire {collection}.',
  'fields.relation.add-failed':
    'Impossible d’ajouter « {title} » à {collection}.',
  'fields.relation.choose-many': 'Choisir des entrées',
  'fields.relation.choose-one': 'Choisir une entrée',
  'fields.rows.move-up': 'Monter {name}',
  'fields.rows.move-down': 'Descendre {name}',
  'fields.rows.remove': 'Retirer {name}',
  'fields.select.placeholder': 'Choisir une option',
  'fields.seo.preview': 'Aperçu du résultat de recherche',
  'fields.seo.title-sample': 'Le titre affiché par la recherche',
  'fields.seo.description-sample': 'Une ligne ou deux sur la page.',
  'fields.seo.title': 'Titre',
  'fields.seo.description': 'Description',
  'fields.seo.shown': '{count} sur environ {max} caractères affichés',
  'fields.seo.image': 'Image',
  'fields.seo.image-help': 'Affichée là où la page est partagée.',
  'fields.seo.canonical': 'Adresse canonique',
  'fields.seo.canonical-help':
    'Seulement si une autre adresse est l’originale ; vide pour cette page.',
  'fields.seo.noindex': 'Masquer des moteurs de recherche',
  'fields.seo.noindex-help': 'Exclue du plan du site, et marquée noindex.',
  'fields.unpublish.on': 'Dépublier le',
  'fields.unpublish.help':
    'Retirée du site à partir de cette date. Vide la garde en ligne.',
  'fields.versions.differ': 'Champs qui diffèrent',
  'fields.versions.same': 'Ses champs sont identiques à maintenant.',
  'fields.versions.empty': '(vide)',
  'fields.versions.restore': 'Restaurer cette version',
  'fields.versions.note':
    'Ses valeurs vont dans votre brouillon ; publiez pour les mettre en ligne.'
};
