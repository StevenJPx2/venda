// French for the content screens' words.
import type { entriesEn } from './entries-en';

export const entriesFr: Record<keyof typeof entriesEn, string> = {
  'content.title': 'Contenu',
  'content.cancel': 'Annuler',
  'content.refresh': 'Actualiser',
  'content.load-more': 'Charger plus',
  'content.preview': 'Aperçu',
  'content.yes': 'Oui',
  'content.no': 'Non',
  'content.save.failed': 'L’entrée n’a pas pu être enregistrée.',
  'content.save.unsaved':
    'Vos dernières modifications ne sont pas enregistrées.',
  'content.save.slow':
    'L’enregistrement a pris trop de temps. Réessayez avant de quitter ou de publier.',
  'content.no-file': 'Cette entrée n’a pas encore de fichier.',
  'content.collections.title': 'Collections',
  'content.collections.fields': '{count} champ | {count} champs',
  'content.collections.empty-title': 'Aucune collection pour l’instant',
  'content.collections.empty-settings':
    'Ajoutez-en une pour commencer à écrire.',
  'content.collections.empty-content':
    'Ajoutez un dossier de collection avec un config.ts et une entrée Markdown.',
  'content.collections.not-found-title': 'Collection introuvable',
  'content.collections.not-found-description':
    'Son dossier a peut-être été supprimé ou renommé.',
  'content.kinds.posts': 'articles',
  'content.kinds.pages': 'pages',
  'content.kinds.single': 'unique',
  'content.kinds.records': 'fiches',
  'content.kinds.taxonomy': 'taxonomie',
  'content.kinds.sections': 'sections',
  'content.status.published': 'Publié',
  'content.status.draft': 'Brouillon',
  'content.status.scheduled': 'Programmé',
  'content.status.ended': 'Terminé',
  'content.status.new': 'Nouveau',
  'content.status.changes': 'Modifications non publiées',
  'content.status.read-only': '{state} · lecture seule',
  'content.status.elsewhere': 'Modifié ailleurs',
  'content.status.saving': 'Enregistrement…',
  'content.status.changed-outside': 'Modifié en dehors de Venda',
  'content.status.saved': 'Enregistré · non publié',
  'content.status.waiting': 'Enregistré · en attente d’un éditeur',
  'content.publish.schedule': 'Programmer',
  'content.publish.publish': 'Publier',
  'content.publish.changes': 'Publier les modifications',
  'content.actions.more': 'Plus d’actions',
  'content.actions.discard': 'Abandonner',
  'content.actions.discard-changes': 'Abandonner les modifications',
  'content.actions.discard-new-title': 'Abandonner cette entrée ?',
  'content.actions.discard-title': 'Abandonner vos modifications ?',
  'content.actions.discard-new-description':
    'Cette entrée n’a jamais été publiée, elle est donc supprimée.',
  'content.actions.discard-description':
    'Votre copie de travail revient au fichier. Cette action est irréversible.',
  'content.actions.unpublish': 'Dépublier',
  'content.actions.unpublish-title': 'Dépublier cette entrée ?',
  'content.actions.unpublish-description':
    'Elle disparaît de l’API publique. Vos modifications enregistrées restent ici.',
  'content.actions.trash': 'Mettre à la corbeille',
  'content.actions.trash-title': 'Mettre cette entrée à la corbeille ?',
  'content.actions.trash-description':
    'Son fichier est retiré du site. Les modifications enregistrées et la propriété sont conservées. Vous pourrez la restaurer comme brouillon.',
  'content.notices.conflict-title': 'Le fichier a changé en dehors de Venda',
  'content.notices.conflict-description':
    'Quelqu’un a modifié le fichier après que vous avez commencé. Vos modifications sont conservées ici ; choisissez la version qui l’emporte.',
  'content.notices.keep-mine': 'Garder ma version',
  'content.notices.discard-mine': 'Abandonner la mienne',
  'content.notices.elsewhere-title':
    'Quelqu’un d’autre a enregistré cette entrée',
  'content.notices.elsewhere-description':
    'Votre dernière modification n’a pas été enregistrée. Chargez sa version pour continuer.',
  'content.notices.load-theirs': 'Charger sa version',
  'content.notices.index-problem':
    'Le fichier publié ne correspond pas à la collection : {problem}',
  'content.entry.back': 'Entrées',
  'content.entry.not-found-title': 'Entrée introuvable',
  'content.entry.not-found-description':
    'Elle a peut-être été supprimée, ou n’est pas visible pour votre rôle.',
  'content.entry.column': 'Entrée',
  'content.find.label': 'Rechercher des entrées',
  'content.find.clear': 'Effacer la recherche',
  'content.language.default': '{locale} (par défaut)',
  'content.language.translate': '{locale} : traduire',
  'content.language.label': 'Langues',
  'content.new.description-single':
    'Cette collection contient une seule entrée. Elle s’ouvre comme brouillon jusqu’à ce que vous la publiiez.',
  'content.new.description':
    'Elle s’ouvre comme brouillon et reste hors du site jusqu’à ce que vous la publiiez.',
  'content.new.title': 'Titre',
  'content.new.slug': 'Slug',
  'content.new.slug-help':
    'Le nom du fichier, et généralement l’adresse sur le site.',
  'content.new.create': 'Créer',
  'content.search.title': 'Recherche',
  'content.search.empty-title': 'Aucun résultat',
  'content.search.empty-description':
    'Essayez d’autres mots. Les nouvelles entrées jamais publiées se trouvent dans leur collection.',
  'content.slots.view-replaced':
    'Cette collection demande la vue « {missing} », qui n’est pas installée ; {label} l’affiche à la place.',
  'content.slots.view-missing':
    'Cette collection demande la vue « {missing} », qui n’est pas installée.',
  'content.slots.view-none':
    'Aucune vue n’est installée pour les collections de type {kind}.',
  'content.slots.editor-replaced':
    'Cette collection demande l’éditeur de saisie « {missing} », qui n’est pas installé ; {label} l’affiche à la place.',
  'content.slots.editor-missing':
    'Cette collection demande l’éditeur de saisie « {missing} », qui n’est pas installé.',
  'content.slots.editor-none':
    'Aucun éditeur de saisie n’est installé pour les collections de type {kind}.',
  'content.list.empty-title': 'Aucune entrée trouvée',
  'content.list.empty-description':
    'Essayez une autre recherche, ou commencez une nouvelle entrée.',
  'content.list.new-post': 'Nouvel article',
  'content.list.new-page': 'Nouvelle page',
  'content.table.empty-title': 'Aucune fiche trouvée',
  'content.table.empty-description':
    'Essayez une autre recherche, ou ajoutez une fiche.',
  'content.table.new-term': 'Nouveau terme',
  'content.table.new-section': 'Nouvelle section',
  'content.table.new-record': 'Nouvelle fiche',
  'content.single.empty-title': 'Rien ici pour l’instant',
  'content.single.empty-description':
    'Cette collection contient une seule entrée. Créez-la pour commencer à écrire.',
  'content.single.create': 'La créer',
  'content.comments.title': 'Commentaires',
  'content.comments.waiting': 'En attente',
  'content.comments.approved': 'Approuvés',
  'content.comments.spam': 'Spam',
  'content.comments.approve': 'Approuver',
  'content.comments.delete': 'Supprimer',
  'content.comments.on': 'Sur',
  'content.comments.empty-title': 'Aucun commentaire ici',
  'content.comments.empty-description':
    'Les commentaires des lecteurs sur les collections qui les acceptent attendent ici votre approbation.',
  'content.trash.title': 'Corbeille',
  'content.trash.empty': 'Vider la corbeille',
  'content.trash.empty-confirm-title': 'Vider la corbeille ?',
  'content.trash.empty-confirm-description':
    'Chaque entrée ici disparaît définitivement, et son slug redevient libre. Les entrées laissées dans la corbeille partent d’elles-mêmes après 30 jours.',
  'content.trash.trashed': 'Mise à la corbeille le {date}',
  'content.trash.kept': 'Modifications enregistrées conservées',
  'content.trash.restore': 'Restaurer',
  'content.trash.restore-title': 'Restaurer {name} ?',
  'content.trash.this-entry': 'cette entrée',
  'content.trash.restore-description':
    'Le fichier revient comme brouillon. Sa propriété et ses modifications enregistrées sont conservées. Publiez-le dès que vous le souhaitez.',
  'content.trash.restore-as-draft': 'Restaurer comme brouillon',
  'content.trash.empty-title': 'La corbeille est vide',
  'content.trash.empty-description':
    'Les entrées mises à la corbeille apparaissent ici pendant 30 jours. Restaurez-les comme brouillons quand vous en avez besoin.'
};
