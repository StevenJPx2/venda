import type { EntryReference, PublicEntry } from '@venda/contract';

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

export interface VendaCollectionOptions<TData> extends VendaEntryOptions {
  /** Sort by a field inside `data` (e.g. `'order'`). Defaults to the API order: most recently updated first. */
  sortBy?: Extract<keyof TData, string>;
  /** Sort direction for `sortBy`. Defaults to `'asc'`. */
  order?: 'asc' | 'desc';
  /** Keep at most this many entries (applied after sorting). */
  limit?: number;
}
