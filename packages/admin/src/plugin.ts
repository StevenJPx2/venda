import type {
  CollectionField,
  CollectionKind,
  CollectionSummary,
  IndexedEntry,
  Role
} from '@venda/contract';
import type { Component } from 'vue';
import type { AdminRuntime } from './runtime';
import type { AdminText, PluginMessages } from './text';

/** A link a page lists beneath its heading in the sidebar. */
export interface NavItem {
  readonly label: string;
  readonly icon: string;
  readonly to: string;
  /** Items of one group sit together under it; the sidebar shows it as a heading. */
  readonly group: string;
}

/** Build-time contributions, never fetched as executable code at runtime. */
export interface AdminPage {
  readonly id: string;
  /** Relative to /admin; named segments use :name. */
  readonly path: string;
  readonly title: string;
  readonly section: 'content' | 'settings' | 'account' | 'public';
  readonly access: 'public' | 'signed-in' | 'administrator';
  readonly load: () => Promise<{ default: Component }>;
  /**
   * What the screen is for, under its title and beside its link on the
   * Settings page. The site's `content/site.ts` may replace it by page id.
   */
  readonly description?: string;
  /**
   * Where the page is listed: content pages in the sidebar, settings pages on
   * the Settings page, account pages in the account menu.
   */
  readonly nav?: {
    readonly label: string;
    readonly icon: string;
    /**
     * Links listed beneath the label, which then becomes a sidebar heading
     * (Content, with each collection under it). Loaded when the sidebar
     * shows, and again on every navigation, so new data appears.
     */
    readonly items?: (admin: AdminRuntime) => Promise<ReadonlyArray<NavItem>>;
  };
}

export type { CollectionKind };

/** A part of the content screens a plugin contributes for collections. */
export interface CollectionSlot {
  /** Unique across plugins; a collection's config.ts may name it to choose it. */
  readonly id: string;
  readonly label: string;
  /** The kinds it serves when a collection names no other. */
  readonly kinds: ReadonlyArray<CollectionKind>;
  readonly load: () => Promise<{ default: Component }>;
}

/** How a collection is browsed. Its component receives `collection`. */
export type AdminView = CollectionSlot;

/** The screen for one entry. Its component receives `collection` and `edit` (an EntryEdit). */
export type AdminEditor = CollectionSlot;

/** A value of one field, as an entry's data holds it. */
export type FieldValue = IndexedEntry['data'][string];

/**
 * The input for a field type. Its component receives `field` (the model's
 * CollectionField), `modelValue` (the value, or null when unset) and
 * `readonly`, and emits `update:modelValue`.
 */
export interface AdminField {
  readonly id: string;
  readonly label: string;
  /** The field types it edits; the last registered input for a type is used. */
  readonly types: ReadonlyArray<string>;
  readonly load: () => Promise<{ default: Component }>;
}

/**
 * What an editor edits: one entry's working copy. The shell saves and
 * publishes it; an editor only reads values and sets them.
 */
export interface EntryEdit {
  readonly slug: string;
  readonly data: Readonly<Record<string, FieldValue>>;
  readonly publishedAt: string | null;
  /** Nothing may be changed: the person may only read it, or an action is running. */
  readonly readonly: boolean;
  readonly set: (key: string, value: FieldValue | null) => void;
  readonly setPublishedAt: (value: string | null) => void;
  /** When reads stop showing it; null for never. Added after the API was frozen. */
  readonly unpublishAt?: string | null;
  readonly setUnpublishAt?: (value: string | null) => void;
}

/** What an action runs on: one entry, as its copy holds it now. */
export interface ActionContext {
  readonly admin: AdminRuntime;
  readonly collection: CollectionSummary;
  readonly slug: string;
  readonly data: Readonly<Record<string, FieldValue>>;
}

/** A command in an entry's ⋯ menu. A failure it throws is shown beside the entry's actions. */
export interface AdminAction {
  readonly id: string;
  readonly label: string;
  readonly icon: string;
  /** The kinds it serves; all of them when left out. */
  readonly kinds?: ReadonlyArray<CollectionKind>;
  readonly run: (context: ActionContext) => Promise<void>;
}

/**
 * A section of the editor's sidebar. Its component receives `collection` and
 * `edit` (an EntryEdit), as an editor's does.
 */
export interface AdminPanel {
  readonly id: string;
  readonly label: string;
  readonly kinds?: ReadonlyArray<CollectionKind>;
  readonly load: () => Promise<{ default: Component }>;
}

/** A block tag's attributes, as the file writes them. */
export type BlockProps = Readonly<Record<string, FieldValue>>;

/**
 * A rich-text block, written in files as a block tag such as
 * `<Callout tone="info">…</Callout>`. Its component receives `props`,
 * `setProps` and `readonly`; the editor puts the block's own text below it.
 */
export interface AdminBlock {
  readonly id: string;
  /** The tag's name; one plugin per name. */
  readonly name: string;
  readonly label: string;
  readonly icon: string;
  /** The attributes a new block starts with. */
  readonly props: BlockProps;
  readonly load: () => Promise<{ default: Component }>;
}

/**
 * A place files come from, in the media library's Add menu. Its component
 * receives `folder` (the folder the library shows; empty for none) and emits
 * `added` once it has put files in the library, through the admin API's
 * media `upload` or `import`. Added after the API was frozen; optional.
 */
export interface AdminMediaSource {
  readonly id: string;
  readonly label: string;
  readonly icon: string;
  readonly load: () => Promise<{ default: Component }>;
}

export interface AdminPlugin {
  readonly id: string;
  readonly pages?: ReadonlyArray<AdminPage>;
  readonly views?: ReadonlyArray<AdminView>;
  readonly editors?: ReadonlyArray<AdminEditor>;
  readonly fields?: ReadonlyArray<AdminField>;
  readonly actions?: ReadonlyArray<AdminAction>;
  readonly panels?: ReadonlyArray<AdminPanel>;
  readonly blocks?: ReadonlyArray<AdminBlock>;
  readonly mediaSources?: ReadonlyArray<AdminMediaSource>;
  /** The plugin's words by locale; its pages, actions and panels are named in English and translated as `pages.<id>.title`, `actions.<id>.label` and so on. */
  readonly messages?: PluginMessages;
}

/** Everything the installed plugins contribute, checked once at build time. */
export interface AdminRegistry {
  readonly pages: ReadonlyArray<AdminPage>;
  readonly views: ReadonlyArray<AdminView>;
  readonly editors: ReadonlyArray<AdminEditor>;
  readonly fields: ReadonlyArray<AdminField>;
  readonly actions: ReadonlyArray<AdminAction>;
  readonly panels: ReadonlyArray<AdminPanel>;
  readonly blocks: ReadonlyArray<AdminBlock>;
  readonly mediaSources: ReadonlyArray<AdminMediaSource>;
  readonly messages: ReadonlyArray<PluginMessages>;
}

/** The named segments a screen's route carries, as the shell passes them to its component. */
export interface ScreenParams {
  collection?: string;
  slug?: string;
  token?: string;
}

/** A page's title, link label and description in the admin's language. */
export const pageWords = (text: AdminText, page: AdminPage) => ({
  title: text.or(`pages.${page.id}.title`, page.title),
  label: text.or(`pages.${page.id}.label`, page.nav?.label ?? page.title),
  description:
    page.description === undefined
      ? undefined
      : text.or(`pages.${page.id}.description`, page.description)
});

/** The actions or panels that serve a collection's kind. */
export const forKind = <
  T extends { readonly kinds?: ReadonlyArray<CollectionKind> }
>(
  items: ReadonlyArray<T>,
  kind: CollectionKind
) => items.filter(item => item.kinds?.includes(kind) ?? true);

export { slugOf } from '@venda/contract';

/** A field's label as config.ts gives it, or its key with a capital. */
export const fieldLabel = (field: Pick<CollectionField, 'key' | 'label'>) =>
  field.label ?? field.key.charAt(0).toUpperCase() + field.key.slice(1);

/** The input for a field type: the last registered one that edits it. */
export const chooseField = (
  fields: ReadonlyArray<AdminField>,
  type: string
): AdminField | undefined =>
  fields.findLast(field => field.types.includes(type));

export interface Chosen<S> {
  readonly slot: S | undefined;
  /** A name the collection's config.ts gave that no installed plugin provides. */
  readonly missing: string | undefined;
}

/**
 * What shows a collection: the view or editor its config.ts names, else the
 * last registered one serving its kind, so a site's own plugin, listed after
 * the default preset, replaces a default.
 */
export function choose<S extends CollectionSlot>(
  slots: ReadonlyArray<S>,
  kind: CollectionKind,
  named: string | null
): Chosen<S> {
  const byName =
    named === null ? undefined : slots.find(slot => slot.id === named);

  return {
    slot: byName ?? slots.findLast(slot => slot.kinds.includes(kind)),
    missing: named !== null && byName === undefined ? named : undefined
  };
}

/** The listed pages of one section that this role may open, in registration order. */
export const listed = (
  pages: ReadonlyArray<AdminPage>,
  section: AdminPage['section'],
  role: Role | undefined
) =>
  pages.filter(
    page => page.section === section && page.nav && canOpen(page, role)
  );

export function canOpen(page: AdminPage, role: Role | undefined): boolean {
  return (
    page.access === 'public' ||
    (role !== undefined &&
      (page.access === 'signed-in' || role === 'administrator'))
  );
}

/** A registered page with its parameters, or no match. Routes are checked at build time for duplicates. */
export function resolvePage(pages: ReadonlyArray<AdminPage>, path: string) {
  const segments = path.split('/').filter(Boolean);

  for (const page of pages) {
    const pattern = page.path.split('/').filter(Boolean);

    if (pattern.length !== segments.length) continue;

    const found: Record<string, string> = {};

    const matches = pattern.every((part, index) => {
      const value = segments[index] ?? '';

      if (part.startsWith(':')) found[part.slice(1)] = value;

      return part.startsWith(':') || part === value;
    });

    if (matches) return { page, params: screenParamsOf(found) };
  }
}

/** The parameters a matched route carries, named as ScreenParams names them. */
function screenParamsOf(found: Record<string, string>): ScreenParams {
  const params: ScreenParams = {};

  if (found.collection !== undefined) params.collection = found.collection;
  if (found.slug !== undefined) params.slug = found.slug;
  if (found.token !== undefined) params.token = found.token;

  return params;
}

/** Adds an id, refusing one any plugin, page, view or editor already uses. */
function claim(ids: Set<string>, id: string, what: string) {
  if (ids.has(id)) throw new Error(`Duplicate admin ${what}: ${id}`);

  ids.add(id);
}

/** Every contribution of one kind, in plugin order, each id claimed once. */
function gather<T extends { readonly id: string }>(
  ids: Set<string>,
  lists: ReadonlyArray<ReadonlyArray<T> | undefined>,
  what: string
): T[] {
  const all = lists.flatMap(list => list ?? []);

  for (const item of all) claim(ids, item.id, what);

  return all;
}

/** Pages also may not share a route, whatever their parameters are named. */
function claimRoutes(pages: ReadonlyArray<AdminPage>) {
  const routes = new Set<string>();

  for (const page of pages) {
    const route = page.path.replaceAll(/:[^/]+/g, ':parameter');

    if (routes.has(route))
      throw new Error(`Duplicate admin page: ${page.id} (${page.path})`);

    routes.add(route);
  }
}

/** Two blocks may not write the same tag. */
function claimNames(blocks: ReadonlyArray<AdminBlock>) {
  const names = new Set<string>();

  for (const block of blocks) claim(names, block.name, 'block tag');

  return blocks;
}

export function registerPlugins(
  plugins: ReadonlyArray<AdminPlugin>
): AdminRegistry {
  const ids = new Set<string>();

  gather(ids, [plugins], 'plugin');

  const pages = gather(
    ids,
    plugins.map(each => each.pages),
    'page'
  );

  claimRoutes(pages);

  return {
    pages,
    views: gather(
      ids,
      plugins.map(each => each.views),
      'view'
    ),
    editors: gather(
      ids,
      plugins.map(each => each.editors),
      'editor'
    ),
    fields: gather(
      ids,
      plugins.map(each => each.fields),
      'field'
    ),
    actions: gather(
      ids,
      plugins.map(each => each.actions),
      'action'
    ),
    panels: gather(
      ids,
      plugins.map(each => each.panels),
      'panel'
    ),
    blocks: claimNames(
      gather(
        ids,
        plugins.map(each => each.blocks),
        'block'
      )
    ),
    mediaSources: gather(
      ids,
      plugins.map(each => each.mediaSources),
      'media source'
    ),
    messages: plugins.flatMap(each => (each.messages ? [each.messages] : []))
  };
}
