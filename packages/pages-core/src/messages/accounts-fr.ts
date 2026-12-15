// French for the account screens' words.
import type { accountsEn } from './accounts-en';

export const accountsFr: Record<keyof typeof accountsEn, string> = {
  'accounts.cancel': 'Annuler',
  'accounts.name': 'Nom',
  'accounts.email': 'E-mail',
  'accounts.role': 'Rôle',
  'accounts.actions-for': 'Actions pour {name}',
  'accounts.invite-someone': 'Inviter quelqu’un',
  'accounts.password-help': 'Au moins 10 caractères.',
  'accounts.roles.administrator': 'Administrateur',
  'accounts.roles.editor': 'Éditeur',
  'accounts.roles.author': 'Auteur',
  'accounts.roles.contributor': 'Contributeur',
  'accounts.statuses.active': 'actif',
  'accounts.statuses.disabled': 'désactivé',
  'accounts.account.title': 'Votre compte',
  'accounts.account.change-password': 'Changer le mot de passe',
  'accounts.account.change-password-help':
    'Cela vous déconnecte de vos autres appareils. Cet appareil reste connecté.',
  'accounts.account.current-password': 'Mot de passe actuel',
  'accounts.account.new-password': 'Nouveau mot de passe',
  'accounts.account.confirm-password': 'Confirmer le nouveau mot de passe',
  'accounts.account.mismatch':
    'Les nouveaux mots de passe ne correspondent pas.',
  'accounts.account.changed':
    'Mot de passe changé. Vos autres sessions sont terminées.',
  'accounts.invitations.title': 'Invitations',
  'accounts.invitations.ready-title': 'Invitation prête',
  'accounts.invitations.ready-description':
    'Copiez ce lien privé et envoyez-le à la personne invitée. Il ne sera plus affiché une fois cette page quittée.',
  'accounts.invitations.empty-title': 'Aucune invitation en attente',
  'accounts.invitations.empty-description':
    'Toutes les personnes invitées ont rejoint l’équipe, ou leur lien a expiré.',
  'accounts.invitations.expires': 'Expire le {date}',
  'accounts.invitations.revoke': 'Révoquer l’invitation',
  'accounts.invitations.invite-description':
    'Elle choisira son propre mot de passe en ouvrant le lien.',
  'accounts.invitations.roles-help':
    'Les administrateurs gèrent les personnes et les paramètres. Les éditeurs publient le contenu de tous. Les auteurs publient le leur ; les contributeurs rédigent des brouillons.',
  'accounts.invitations.create': 'Créer l’invitation',
  'accounts.invitations.revoke-title': 'Révoquer l’invitation ?',
  'accounts.invitations.revoke-description':
    'Le lien envoyé à {email} ne fonctionnera plus.',
  'accounts.invitations.this-person': 'cette personne',
  'accounts.join.title': 'Bienvenue',
  'accounts.join.joined-title': 'C’est fait',
  'accounts.join.ready': 'Votre compte est prêt. Bienvenue dans l’équipe.',
  'accounts.join.open-content': 'Ouvrir le contenu',
  'accounts.join.invited':
    'Vous recevez une invitation au rôle {role} pour {email}.',
  'accounts.join.your-name': 'Votre nom',
  'accounts.join.choose-password': 'Choisissez un mot de passe',
  'accounts.join.submit': 'Rejoindre l’équipe',
  'accounts.people.title': 'Personnes',
  'accounts.people.you': 'vous',
  'accounts.people.edit': 'Modifier la personne',
  'accounts.people.edit-description':
    'Changer le rôle ou le statut déconnecte cette personne sur tous ses appareils.',
  'accounts.people.status': 'Statut',
  'accounts.people.save': 'Enregistrer les modifications',
  'accounts.tokens.title': 'Jetons d’API',
  'accounts.tokens.create': 'Créer un jeton',
  'accounts.tokens.save-title': 'Enregistrez votre jeton',
  'accounts.tokens.save-description':
    'Ce secret n’est affiché qu’une fois. Conservez-le en lieu sûr et envoyez-le sous la forme Authorization: Bearer <token>.',
  'accounts.tokens.empty-title': 'Aucun jeton d’API',
  'accounts.tokens.empty-description':
    'Créez-en un lorsqu’un script doit agir en votre nom.',
  'accounts.tokens.last-used': 'Utilisé le {date}',
  'accounts.tokens.unused': 'Jamais utilisé',
  'accounts.tokens.revoke': 'Révoquer le jeton',
  'accounts.tokens.create-title': 'Créer un jeton d’API',
  'accounts.tokens.create-description':
    'Choisissez un nom pour reconnaître ce qui l’utilise.',
  'accounts.tokens.name-placeholder': 'ex. Script de déploiement',
  'accounts.tokens.revoke-title': 'Révoquer le jeton d’API ?',
  'accounts.tokens.revoke-description':
    'Les scripts qui utilisent {name} perdront immédiatement l’accès.',
  'accounts.tokens.this-token': 'ce jeton'
};
