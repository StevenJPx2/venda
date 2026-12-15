// The types a site writes against: Venda entries, settings, menus and
// comments as the API sends them.
import type {
  EntryReference,
  PublicEntry,
  SiteSettings
} from '@venda/contract';

/** The site's settings as the content API sends them (`GET /site`). */
export type VendaSite = typeof SiteSettings.Encoded;

/** A published entry as the content API sends it (`PublicEntry`), with the site's own type for its fields. */
export type VendaEntry<TData = Record<string, unknown>> = Omit<
  typeof PublicEntry.Encoded,
  'data'
> & { readonly data: TData };

/** A published entry that points to another, and the relation field that points. */
export type VendaReference<TData = Record<string, unknown>> = Omit<
  typeof EntryReference.Encoded,
  'entry'
> & { readonly entry: VendaEntry<TData> };

/** A menu field's item as the content API sends it: `href` is the entry's page or the address. */
export interface VendaMenuItem {
  readonly label: string;
  /** `<collection>/<slug>` for an entry, or the address as written. */
  readonly to: string;
  readonly href: string;
  readonly children?: ReadonlyArray<VendaMenuItem>;
}

/** An approved comment on an entry. */
export interface VendaComment {
  readonly id: number;
  readonly name: string;
  readonly body: string;
  readonly createdAt: string;
}

/** A reader's new comment; `website` is a field to hide, which bots fill in. */
export interface VendaNewComment {
  readonly name: string;
  readonly email?: string;
  readonly body: string;
  readonly website?: string;
}

/** An seo field's value: what search engines and shared links show. */
export interface VendaSeo {
  readonly title?: string;
  readonly description?: string;
  readonly image?: string;
  readonly canonical?: string;
  readonly noindex?: boolean;
}

/** A block from a blocks field: its type, and its fields' values. */
export interface VendaBlock {
  readonly type: string;
  readonly [field: string]: unknown;
}

/** A widget block of the latest entries of a collection, filled by the content API. */
export interface VendaEntriesBlock {
  readonly type: 'entries';
  readonly collection: string;
  readonly count?: number;
  readonly where?: string;
  readonly items: ReadonlyArray<VendaEntry>;
}

export interface VendaEntryOptions {
  /** Relation fields whose entries to fetch along, into `related` by field. */
  expand?: string[];
  /**
   * A locale from site.ts: each entry is its published translation where it
   * has one (related entries too), and `locale` says which language came.
   */
  locale?: string;
  /**
   * Lists only: entries whose relation field holds a slug, by field, like
   * `{ topics: 'design' }`. In a nested taxonomy, terms inside it count too.
   */
  where?: Record<string, string>;
}

export interface VendaListOptions extends VendaEntryOptions {
  /**
   * Keep at most this many entries (1 to 500). Sent to the API, so a list
   * reads only what it shows. Without it the API returns at most 100.
   */
  limit?: number;
  /**
   * Entries after this cursor in the API order (newest first):
   * `<publishedAt>|<slug>` of the last entry already received, with an
   * empty date for an undated entry.
   */
  cursor?: string;
}

export interface VendaCollectionOptions<TData> extends VendaListOptions {
  /** Sort by a field inside `data` (e.g. `'order'`). Defaults to the API order: most recently updated first. */
  sortBy?: Extract<keyof TData, string>;
  /** Sort direction for `sortBy`. Defaults to `'asc'`. */
  order?: 'asc' | 'desc';
  /** Keep at most this many after sorting; see `limit` in VendaListOptions. */
  limit?: number;
}
