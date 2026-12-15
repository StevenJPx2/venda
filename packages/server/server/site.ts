import { DurableObject, env } from 'cloudflare:workers';
import { Option, Predicate, Schema } from 'effect';
import { appLoader } from '../src/app';
import { durableTarget } from '../src/durable';
import { mounts } from './app';

/** A site whose database is this object's SQLite: every request is served here. */
export class VendaSite extends DurableObject {
  readonly #venda = appLoader(
    durableTarget(this.ctx.storage),
    mounts,
    () => process.env
  );

  override async fetch(request: Request): Promise<Response> {
    return (await this.#venda.load()).fetch(request);
  }

  async purgeTrash(): Promise<number> {
    return (await this.#venda.load()).purgeTrash();
  }
}

const SitesBinding = Schema.declare(
  (value: unknown): value is DurableObjectNamespace<VendaSite> =>
    Predicate.isObject(value) && Predicate.isFunction(value.getByName)
);

// A site whose Wrangler settings bind VENDA_SITE keeps its database in that
// Durable Object (docs/databases.md); the rest use D1.
const sites = Option.map(
  Schema.decodeUnknownOption(Schema.Struct({ VENDA_SITE: SitesBinding }))(env),
  ({ VENDA_SITE }) => VENDA_SITE
);

/** The one object that holds the site, when the site keeps it in one. */
export const siteObject = () =>
  Option.getOrUndefined(Option.map(sites, each => each.getByName('venda')));
