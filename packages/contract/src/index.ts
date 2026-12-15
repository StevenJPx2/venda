import { HttpApi, OpenApi } from 'effect/http-api';
import { AdminContentApi } from './admin-content';
import { AuthApi, InvitationsApi, TokensApi, UsersApi } from './auth';
import { CommentModerationApi, CommentsApi } from './comments';
import { ContentApi } from './content';
import { ContentFilesApi } from './content-files';
import { ContentWriteApi } from './content-write';
import { ContentLifecycleApi } from './content-lifecycle';
import { MediaApi, MediaUploadApi } from './media';
import { ModelsApi } from './models';
import { SystemApi } from './system';

export * from './auth';

export * from './admin-content';

export * from './content-write';

export * from './content-files';

export * from './content-lifecycle';

export * from './models';

export * from './media';

export * from './redirects';

export * from './comments';

export { failureFields, type ApiFailureFields } from './failure';

export { slugOf, slugWhileTyping } from './slug';

export {
  CannotExpand,
  CannotFilter,
  COLLECTION_KINDS,
  FIELD_TYPES,
  LIST_ITEM_TYPES,
  SUB_FIELD_TYPES,
  type FieldType,
  type CollectionKind,
  CollectionNotFound,
  ContentApi,
  EntryNotFound,
  EntryReference,
  RelatedEntry,
  PreviewNotFound,
  PublicEntry,
  SiteSettings,
  SocialLink,
  Theme,
  UnknownLocale
} from './content';

export { HealthStatus, SystemApi } from './system';

/** The Venda HTTP API; each slice adds its group (docs/architecture.md). */
export class VendaApi extends HttpApi.make('venda')
  .add(SystemApi)
  .add(ContentApi)
  .add(CommentsApi)
  .add(CommentModerationApi)
  .add(AuthApi)
  .add(UsersApi)
  .add(InvitationsApi)
  .add(TokensApi)
  .add(AdminContentApi)
  .add(ContentWriteApi)
  .add(ContentFilesApi)
  .add(ContentLifecycleApi)
  .add(ModelsApi)
  .add(MediaApi)
  .add(MediaUploadApi)
  .prefix('/api')
  .annotateMerge(OpenApi.annotations({ title: 'Venda API' })) {}
