// File-first content in D1 (docs/architecture.md): the files, their
// revisions, the index derived from them in the same write, and the published
// entries served from it. Effect code under the new-architecture gate.
export { getPublished, listPublished } from './read';

export { listIndexedReferences, listReferences } from './references';

export * as contentSchema from './schema';

export { GuardRefused, type FileChange } from './files';

export { textSha } from '@venda/content';

export { importFiles, listFiles, pushFiles, readFile } from './transfer';

export { listRevisions, revisionText } from './history';

export { entryHistory, entryVersion } from './entry-history';

export { setEntryVisibility, trashEntry, restoreEntry } from './lifecycle';

export { listTrash } from './trash-read';

export {
  deleteComment,
  listComments,
  listPublicComments,
  postComment,
  setCommentStatus
} from './comments';

export { emptyTrash, purgeOldTrash, TRASH_DAYS } from './trash-purge';

export { readStamp, type ReadStamp } from './read-stamp';

export { getRedirect, getRedirects, getSite, siteSettings } from './site';

export { robotsTxt, sitemapXml } from './sitemap';

export {
  getWorkingCopy,
  saveWorkingCopy,
  discardWorkingCopy,
  rebaseWorkingCopy,
  assignEntryOwner
} from './work';

export { publishWorkingCopy } from './publish';

export { createEntry, type CreateInput } from './create';

export { getSiteDocument, saveSiteFile } from './site-write';

export {
  createModel,
  deleteModel,
  getModel,
  saveModel,
  type ModelSave,
  type NewCollection
} from './models';

export {
  getIndexedEntry,
  listCollections,
  listContentProblems,
  listIndexedEntries,
  searchIndexedEntries
} from './admin';

export { createPreview, readPreview } from './preview';
