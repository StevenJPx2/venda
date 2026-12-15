import type { errorsEn } from './errors-en';

export const errorsFr: Record<keyof typeof errorsEn, string> = {
  'errors.InvalidCredentials': 'L’e-mail ou le mot de passe est incorrect.',
  'errors.Unauthenticated': 'Votre session a expiré. Reconnectez-vous.',
  'errors.Forbidden': 'Vous n’avez pas l’autorisation de faire cela.',
  'errors.LastAdministrator': 'Gardez au moins un administrateur actif.',
  'errors.EmailTaken': 'Cet e-mail a déjà un compte.',
  'errors.InvitationNotFound':
    'Cette invitation a expiré, a été révoquée ou a déjà été utilisée.',
  'errors.TokenNotFound': 'Ce jeton n’existe plus.',
  'errors.CollectionNotFound': 'Cette collection n’existe plus.',
  'errors.EntryNotFound':
    'Cette entrée est introuvable ou n’est pas visible pour votre rôle.',
  'errors.EntryTrashed':
    'Cette entrée est dans la corbeille. Restaurez-la pour continuer à la modifier.',
  'errors.EntryNotTrashed':
    'Cette entrée n’est plus dans la corbeille. Actualisez la liste.',
  'errors.UserNotFound': 'Cette personne n’a plus de compte.',
  'errors.TooManyAttempts':
    'Trop de tentatives. Réessayez dans quinze minutes.',
  'errors.EditedElsewhere':
    'Quelqu’un d’autre a enregistré cette entrée entre-temps. Chargez sa version pour continuer.',
  'errors.Conflict':
    'Le fichier a changé en dehors de Venda depuis que vous avez commencé. Rien n’a été écrasé.',
  'errors.ContentTooLarge':
    'Cette entrée dépasse 1 Mo, le maximum qu’un fichier peut contenir.',
  'errors.EntriesDoNotFit':
    'Certaines entrées ne correspondent pas au nouveau modèle. Enregistrez à nouveau pour voir lesquelles.',
  'errors.ModelChangeTooLarge':
    'Ce changement déplace plus d’entrées qu’un enregistrement ne le permet. Faites-le avec la CLI : venda pull, modifiez config.ts, venda push.',
  'errors.WriteBusy':
    'Le contenu change beaucoup en ce moment, et rien n’a été enregistré. Réessayez dans un instant.',
  'errors.CollectionNotEmpty':
    'Cette collection contient encore des entrées. Supprimez-les, puis videz-les de la corbeille, d’abord.',
  'errors.SlugTaken': 'Ce slug est déjà utilisé dans cette collection.',
  'errors.InvalidContent': 'Ce contenu ne correspond pas à son modèle.',
  'errors.InvalidMedia': 'Ce fichier ne peut pas être utilisé.',
  'errors.MediaNotFound': 'Ce fichier n’est plus dans la médiathèque.',
  'errors.FileNotFound': 'Ce fichier n’existe plus.',
  'errors.UploadLinkNotFound': 'Ce lien d’import a expiré ou n’existe plus.',
  'errors.RedirectNotFound': 'Cette redirection n’existe plus.',
  'errors.CommentNotFound': 'Ce commentaire n’existe plus.',
  'errors.CommentsClosed': 'Les commentaires sont fermés pour cette entrée.',
  'errors.TooManyComments': 'Trop de commentaires. Réessayez plus tard.',
  'errors.UnknownLocale': 'Cette langue n’est pas configurée pour ce site.',
  'errors.PreviewNotFound': 'Ce lien d’aperçu a expiré ou n’existe plus.',
  'errors.CannotExpand':
    'Cette entrée ne peut pas inclure l’entrée liée demandée.',
  'errors.CannotFilter': 'Ce filtre ne peut pas être utilisé ici.',
  'errors.Unavailable':
    'La requête n’a pas abouti. Vérifiez votre connexion et réessayez.',
  'errors.failed': 'La requête a échoué. Réessayez.'
};
