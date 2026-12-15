// English words for the contract's errors: the one place they are written.
// French sits beside them in errors-fr.ts; errors.test.ts checks every tag.
export const errorsEn = {
  'errors.InvalidCredentials': 'The email or password is incorrect.',
  'errors.Unauthenticated': 'Your session has ended. Please sign in again.',
  'errors.Forbidden': 'You do not have permission to do this.',
  'errors.LastAdministrator': 'Keep at least one active administrator.',
  'errors.EmailTaken': 'This email already has an account.',
  'errors.InvitationNotFound':
    'This invitation has expired, was revoked, or has already been used.',
  'errors.TokenNotFound': 'This token no longer exists.',
  'errors.CollectionNotFound': 'This collection no longer exists.',
  'errors.EntryNotFound':
    'This entry is missing or is not visible to your role.',
  'errors.EntryTrashed':
    'This entry is in Trash. Restore it there to keep editing.',
  'errors.EntryNotTrashed':
    'This entry is no longer in Trash. Refresh the list.',
  'errors.UserNotFound': 'This person no longer has an account.',
  'errors.TooManyAttempts': 'Too many attempts. Try again in fifteen minutes.',
  'errors.EditedElsewhere':
    'Someone else saved this entry meanwhile. Load their version to continue.',
  'errors.Conflict':
    'The file changed outside Venda since you started. Nothing was overwritten.',
  'errors.ContentTooLarge':
    'This entry is larger than 1 MB, the most a file can hold.',
  'errors.EntriesDoNotFit':
    'Some entries do not fit the new model. Save again to see which.',
  'errors.ModelChangeTooLarge':
    'This change moves more entries than one save can. Make it with the CLI: venda pull, edit config.ts, venda push.',
  'errors.WriteBusy':
    'Content is changing fast right now, and nothing was saved. Try again in a moment.',
  'errors.CollectionNotEmpty':
    'This collection still has entries. Delete them, and empty them from Trash, first.',
  'errors.SlugTaken': 'This slug is already used in this collection.',
  'errors.InvalidContent': 'This content does not fit its model.',
  'errors.InvalidMedia': 'This file cannot be used.',
  'errors.MediaNotFound': 'This file is no longer in the media library.',
  'errors.FileNotFound': 'This file no longer exists.',
  'errors.UploadLinkNotFound':
    'This upload link has expired or no longer exists.',
  'errors.RedirectNotFound': 'This redirect no longer exists.',
  'errors.CommentNotFound': 'This comment no longer exists.',
  'errors.CommentsClosed': 'Comments are closed for this entry.',
  'errors.TooManyComments': 'Too many comments. Try again later.',
  'errors.UnknownLocale': 'This language is not set up for this site.',
  'errors.PreviewNotFound':
    'This preview link has expired or no longer exists.',
  'errors.CannotExpand':
    'This entry cannot include the linked entry you asked for.',
  'errors.CannotFilter': 'This filter cannot be used here.',
  'errors.Unavailable':
    'The request could not be completed. Check your connection and try again.',
  'errors.failed': 'The request failed. Please try again.'
} as const;
