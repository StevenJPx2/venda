// One simulated run: an owner sets up a collection and a team, then editor
// tabs, scripts on API tokens, an administrator and a reader work at once
// across the instances.
import { matchRedirect, Redirect, REDIRECT_STATUSES } from '@venda/contract';
import { Option, Predicate, Schema } from 'effect';
import { OWNER } from '../support';
import type { Checks } from './checks';
import { CliScript } from './cli-actor';
import type { Simulation } from './simulation';
import { read, type Answer, type Call, type World } from './world';

const COLLECTION = 'journal';
// The last is a translation of the first, created in the admin like any entry.
const SLUGS = ['one', 'two', 'three', 'four', 'five', 'six', 'one.fr'];
const IMPORTED = SLUGS.slice(0, 4);
const ACTIONS = 6;
const DAY_MS = 24 * 60 * 60 * 1000;
const ROLES = ['editor', 'author', 'contributor'];

// A nested taxonomy: hills sits inside places.
const TOPICS_CONFIG = `export default defineCollection({ name: 'Topics', kind: 'taxonomy', fields: { title: { type: 'text', required: true }, parent: { type: 'relation', to: 'topics' } } });`;
const TERMS = { places: '', hills: 'places', notes: '' } as const;

const CONFIG = `export default defineCollection({ name: 'Journal', kind: 'posts', path: '/journal/:slug', comments: true, fields: { topics: { type: 'relation', to: 'topics', many: true }, title: { type: 'text', required: true }, body: { type: 'richtext' }, links: { type: 'list', of: { type: 'group', fields: { label: { type: 'text', required: true }, slug: { type: 'slug' }, tone: { type: 'color' } } } }, owners: { type: 'list', of: { type: 'email' } }, related: { type: 'relation', to: 'journal', many: true }, nav: { type: 'menu' }, seo: { type: 'seo' }, content: { type: 'blocks', blocks: { hero: { fields: { heading: { type: 'text', required: true } } } } } } });`;

// Sections: parts/cta holds a hero, and a section of its own, which is not
// placed again.
const PARTS_CONFIG = `export default defineCollection({ name: 'Parts', kind: 'sections', fields: { title: { type: 'text', required: true }, blocks: { type: 'blocks', blocks: { hero: { fields: { heading: { type: 'text', required: true } } } } } } });`;
const PART = `---\ntitle: Call\nblocks:\n  - type: hero\n    heading: From a section\n  - type: section\n    section: parts/cta\n---\n`;

const BLOCKS_THAT_FIT: ReadonlyArray<Schema.Json> = [
  [],
  [{ type: 'hero', heading: 'Hello' }],
  [
    { type: 'section', section: 'parts/cta' },
    { type: 'entries', collection: 'journal', count: 2 }
  ],
  [
    { type: 'section', section: 'parts/missing' },
    { type: 'entries', collection: 'journal', where: 'topics:places' },
    { type: 'entries', collection: 'nowhere' }
  ]
];

const SEO_THAT_FITS: ReadonlyArray<Schema.Json> = [
  { title: 'Shown in search' },
  { title: 'Hidden', noindex: true },
  { noindex: true },
  { description: 'About it', canonical: 'https://example.com/original' }
];

const SEO_THAT_DOES_NOT: ReadonlyArray<Schema.Json> = [
  { noindex: 'yes' },
  { canonical: 'not an address' }
];

/** An unpublish date around now: passed, or a few seconds on, so reads cross it. */
const unpublishTime = (now: number, pick: number) =>
  new Date(now + [-60_000, 1_000, 3_000, 600_000][pick]!).toISOString();

// The address site.ts sometimes has: the sitemap needs one.
const SITE_URL = 'https://site.test';

const BLOCKS_THAT_DO_NOT: ReadonlyArray<Schema.Json> = [
  [{ type: 'hero' }],
  [{ type: 'unknown' }],
  [{ type: 'entries', collection: 'journal', count: 50 }],
  [{ type: 'section', section: 'cta' }]
];

// Menus: links to journal entries (pages at /journal/:slug), to topics (no
// pages, so left out), and addresses; then menus the model refuses.
const deep = (levels: number): Schema.Json =>
  levels === 0
    ? []
    : [{ label: 'Deep', to: '/deep', children: deep(levels - 1) }];

const MENUS_THAT_FIT: ReadonlyArray<Schema.Json> = [
  [],
  [
    { label: 'One', to: 'journal/one' },
    {
      label: 'About',
      to: '/about',
      children: [{ label: 'Two', to: 'journal/two' }]
    }
  ],
  [
    { label: 'Places', to: 'topics/places' },
    {
      label: 'Elsewhere',
      to: 'https://example.com',
      children: [{ label: 'Three', to: 'journal/three' }]
    }
  ],
  deep(3)
];

const MENUS_THAT_DO_NOT: ReadonlyArray<Schema.Json> = [
  deep(4),
  [{ label: '', to: '/empty' }],
  [{ label: 'Nowhere' }],
  'not a menu'
];

// Values for the journal's list and group fields: those that fit, then those that do not.
const LINKS_THAT_FIT: ReadonlyArray<Schema.Json> = [
  [{ label: 'Home' }],
  [
    { label: 'Spring', slug: 'spring-launch', tone: '#6366f1' },
    { label: 'Notes', slug: 'notes' }
  ]
];

const LINKS_THAT_DO_NOT: ReadonlyArray<Schema.Json> = [
  [{ slug: 'no-label' }],
  [{ label: 'Bad slug', slug: 'Not A Slug' }],
  [{ label: 'Bad tone', tone: 'blue' }],
  'not a list'
];

const OWNERS: ReadonlyArray<readonly [Schema.Json, boolean]> = [
  [['ada@example.com', 'grace@example.org'], true],
  [['not an email'], false]
];

// Refusals an editor meets in normal use, which the admin explains.
const EXPECTED_INVALID = [/^There are no changes to publish$/];

const Copy = Schema.Struct({
  slug: Schema.String,
  data: Schema.Record(Schema.String, Schema.Json),
  revision: Schema.Number,
  baseSha: Schema.NullOr(Schema.String),
  currentSha: Schema.NullOr(Schema.String),
  publishedAt: Schema.NullOr(Schema.String),
  dirty: Schema.Boolean,
  changedOutside: Schema.Boolean
});

type Copy = typeof Copy.Type;

const MediaFile = Schema.Struct({ id: Schema.String, url: Schema.String });

const Organised = Schema.Struct({
  id: Schema.String,
  folder: Schema.String,
  focus: Schema.NullOr(Schema.Struct({ x: Schema.Number, y: Schema.Number }))
});

const MediaList = Schema.Struct({ items: Schema.Array(Organised) });

const decodeMenu = Schema.decodeUnknownOption(
  Schema.Array(
    Schema.Struct({
      to: Schema.String,
      href: Schema.String,
      children: Schema.optionalKey(Schema.Json)
    })
  )
);

const Block = Schema.Struct({
  type: Schema.String,
  section: Schema.optional(Schema.String),
  collection: Schema.optional(Schema.String),
  count: Schema.optional(Schema.Number),
  where: Schema.optional(Schema.String),
  items: Schema.optional(
    Schema.Array(
      Schema.Struct({
        collection: Schema.String,
        data: Schema.Record(Schema.String, Schema.Json)
      })
    )
  )
});

const decodeBlocks = Schema.decodeUnknownOption(Schema.Array(Block));

const Placed = Schema.Struct({
  slug: Schema.String,
  path: Schema.NullOr(Schema.String),
  data: Schema.Record(Schema.String, Schema.Json)
});

const Sized = Schema.Struct({
  id: Schema.String,
  url: Schema.String,
  width: Schema.NullOr(Schema.Int),
  height: Schema.NullOr(Schema.Int)
});

const Folders = Schema.Array(
  Schema.Struct({ name: Schema.String, count: Schema.Int })
);

// Where uploads go: none, a folder, one inside it, and one that is no folder's name.
const FOLDERS = ['', 'blog', 'blog/2026', 'Team/'] as const;

const Linked = Schema.Struct({
  slug: Schema.String,
  data: Schema.Record(Schema.String, Schema.Json)
});

const Expanded = Schema.Struct({
  data: Schema.Record(Schema.String, Schema.Json),
  related: Schema.optional(Schema.Record(Schema.String, Schema.Array(Linked)))
});

const Listed = Schema.Array(
  Schema.Struct({ slug: Schema.String, locale: Schema.optional(Schema.String) })
);
const Dated = Schema.Array(
  Schema.Struct({
    slug: Schema.String,
    publishedAt: Schema.NullOr(Schema.String)
  })
);

const References = Schema.Array(
  Schema.Struct({ field: Schema.String, entry: Linked })
);

const Hit = Schema.Struct({
  collection: Schema.String,
  slug: Schema.String,
  data: Schema.Record(Schema.String, Schema.Json)
});

const Trash = Schema.Struct({
  items: Schema.Array(
    Schema.Struct({
      collection: Schema.String,
      slug: Schema.String,
      revision: Schema.Number,
      trashedAt: Schema.String
    })
  )
});
const History = Schema.Array(
  Schema.Struct({ id: Schema.Number, removed: Schema.Boolean })
);
const Version = Schema.Struct({ data: Schema.Json });
const Shown = Schema.Array(Schema.Struct({ id: Schema.Number }));
const Problems = Schema.Array(
  Schema.Struct({
    path: Schema.String,
    message: Schema.String,
    line: Schema.NullOr(Schema.Number)
  })
);
const Moderated = Schema.Array(
  Schema.Struct({ id: Schema.Number, status: Schema.String })
);
const Joined = Schema.Struct({ id: Schema.String });
const Invited = Schema.Struct({ token: Schema.String });
const Token = Schema.Struct({ secret: Schema.String });
const FileText = Schema.Struct({ text: Schema.String, sha: Schema.String });
const FileRevisionRow = Schema.Struct({
  id: Schema.Number,
  sha: Schema.NullOr(Schema.String),
  parentSha: Schema.NullOr(Schema.String),
  message: Schema.String,
  authorName: Schema.String,
  createdAt: Schema.String
});
const FileRevisions = Schema.Array(FileRevisionRow);
const Written = Schema.Struct({
  files: Schema.Array(
    Schema.Struct({ path: Schema.String, sha: Schema.NullOr(Schema.String) })
  )
});
const Site = Schema.Struct({
  sha: Schema.NullOr(Schema.String),
  redirects: Schema.Array(
    Schema.Struct({
      from: Schema.String,
      to: Schema.String,
      status: Schema.Literals(REDIRECT_STATUSES)
    })
  )
});

// Redirects for site.ts: lists that fit, then ones the file refuses.
const REDIRECTS_THAT_FIT: ReadonlyArray<Schema.Json> = [
  [],
  [{ from: '/old', to: '/new', status: 301 }],
  [
    { from: '/blog/*', to: '/journal/*', status: 308 },
    { from: '/blog/keep', to: 'https://example.com/kept', status: 302 },
    { from: '/blog/deep/*', to: '/deep', status: 307 }
  ]
];

const REDIRECTS_THAT_DO_NOT: ReadonlyArray<Schema.Json> = [
  [{ from: 'old', to: '/new', status: 301 }],
  [
    { from: '/same', to: '/a', status: 301 },
    { from: '/same', to: '/b', status: 301 }
  ]
];

// Themes as Settings → General sends them, and whether site.ts takes each.
const THEMES: ReadonlyArray<readonly [Schema.Json, boolean]> = [
  [{ accent: null, mode: 'system' }, true],
  [{ accent: '#16a34a', mode: 'dark' }, true],
  [{ accent: null, mode: 'light' }, true],
  [{ accent: 'green', mode: 'system' }, false]
];

const PROBED_PATHS = [
  '/old',
  '/blog',
  '/blog/a/b',
  '/blog/keep',
  '/blog/deep/x',
  '/nowhere'
];
const ModelDoc = Schema.Struct({
  model: Schema.Record(Schema.String, Schema.Json),
  sha: Schema.String
});
const ModelChange = Schema.Struct({ sha: Schema.NullOr(Schema.String) });
const fieldsOf = Schema.decodeUnknownSync(
  Schema.Record(Schema.String, Schema.Record(Schema.String, Schema.Json))
);

// The journal's optional field, which the modeler adds, renames, retypes and removes.
const OPTIONAL = ['summary', 'excerpt'];

type Fields = Record<string, Readonly<Record<string, Schema.Json>>>;

/** The fields with `from` renamed to `to`, in the same place. */
const renamed = (fields: Fields, from: string, to: string): Fields =>
  Object.fromEntries(
    Object.entries(fields).map(([key, field]) => [
      key === from ? to : key,
      field
    ])
  );

/** One change to the journal's model: the optional field comes and goes, or a label changes. */
function nextFields(fields: Fields, choice: number, action: number) {
  const field = OPTIONAL.find(key => Object.hasOwn(fields, key));

  if (field === undefined)
    return { fields: { ...fields, summary: { type: 'text' } }, renames: {} };

  const other = field === 'summary' ? 'excerpt' : 'summary';
  const type = fields[field]?.type === 'text' ? 'textarea' : 'text';
  const rest = Object.fromEntries(
    Object.entries(fields).filter(([key]) => key !== field)
  );

  if (choice === 0) return { fields: rest, renames: {} };
  if (choice === 1)
    return {
      fields: renamed(fields, field, other),
      renames: { [field]: other }
    };
  if (choice === 2)
    return { fields: { ...fields, [field]: { type } }, renames: {} };

  return {
    fields: { ...fields, title: { ...fields.title, label: `Title ${action}` } },
    renames: {}
  };
}

const PublicEntry = Schema.Struct({
  collection: Schema.String,
  slug: Schema.String,
  data: Schema.Json
});

/** Values for the journal's list, group and relation fields, and whether they all fit. */
interface StructuredValues {
  readonly valid: boolean;
  readonly data: {
    readonly links: Schema.Json;
    readonly owners: Schema.Json;
    readonly related: ReadonlyArray<string>;
    readonly topics: ReadonlyArray<string>;
    readonly nav: Schema.Json;
    readonly content: Schema.Json;
    readonly seo: Schema.Json;
  };
}

interface Person {
  readonly name: string;
  readonly id: string;
  readonly cookie: string;
}

/** The account-lifecycle actor's person; nobody else acts as them. */
interface ExtraAccount {
  id: string;
  cookie: string;
  password: string;
  token: string;
}

const entry = (slug: string) =>
  `/admin/collections/${COLLECTION}/entries/${slug}`;

const expectedRefusal = (answer: Answer) =>
  answer.status === 400 &&
  Option.exists(answer.refusal, refusal =>
    EXPECTED_INVALID.some(pattern => pattern.test(refusal.message ?? ''))
  );

/** An editor tab: keeps the copies it opened, which may go stale. */
class Tab {
  readonly #scenario: Scenario;
  readonly #person: Person;
  readonly #instance: number;
  readonly #copies = new Map<string, Copy>();

  constructor(scenario: Scenario, person: Person, instance: number) {
    this.#scenario = scenario;
    this.#person = person;
    this.#instance = instance;
  }

  #call(path: string, method = 'GET', body?: Schema.Json) {
    const call: Call =
      body === undefined
        ? { method, cookie: this.#person.cookie }
        : { method, cookie: this.#person.cookie, body };

    return this.#scenario.call(
      [200, 401, 403, 404, 409],
      path,
      call,
      this.#instance
    );
  }

  #keep(answer: Answer): Answer {
    if (answer.status === 200) {
      const copy = read(Copy, answer);

      this.#copies.set(copy.slug, copy);
    }

    return answer;
  }

  async act(action: number) {
    const { random } = this.#scenario.sim;
    const slug = random.pick(this.#scenario.slugs);
    const copy = this.#copies.get(slug);
    const choice = random.int(17);

    if (copy === undefined || choice === 0)
      this.#keep(await this.#call(`${entry(slug)}/copy`));
    else if (choice <= 3) await this.#save(copy, action);
    else if (choice === 4) await this.#publish(copy);
    else if (choice <= 6) await this.#lifecycle(copy, choice === 6);
    else await this.#more(choice, slug, copy);
  }

  async #more(choice: number, slug: string, copy: Copy) {
    const actions = new Map<number, () => Promise<void>>([
      [7, () => this.#restore()],
      [9, () => this.#search(slug)],
      [10, () => this.#preview(copy)],
      [11, () => this.#media(slug)],
      [12, () => this.#structured(copy)],
      [13, () => this.#relations(slug)],
      [14, () => this.#languages()],
      [15, () => this.#history(slug)],
      [16, () => this.#rebase(copy)]
    ]);

    await (actions.get(choice) ?? (() => this.#create(slug)))();
  }

  async #create(slug: string) {
    this.#keep(
      await this.#call(`/admin/collections/${COLLECTION}/entries`, 'POST', {
        slug,
        data: { title: `New ${slug}` }
      })
    );
  }

  /**
   * An entry's history lists its file's versions newest first, and one of
   * them is that version read with the model of the moment.
   */
  async #history(slug: string) {
    const { sim } = this.#scenario;
    const listed = await this.#call(`${entry(slug)}/history`);

    if (listed.status !== 200) return;

    const versions = read(History, listed);

    for (const [index, each] of versions.entries())
      if (index > 0 && each.id >= versions[index - 1]!.id)
        sim.fail(`${slug}'s history is out of order: ${listed.text}`);

    const kept = versions.filter(each => !each.removed);

    if (kept.length === 0) return;

    const { id } = sim.random.pick(kept);
    const from = this.#scenario.checks.index.mark();
    const answer = await this.#call(`${entry(slug)}/version?id=${id}`);
    const to = this.#scenario.checks.index.mark();

    if (
      answer.status === 200 &&
      !this.#scenario.checks.index.version(
        { collection: COLLECTION, slug },
        id,
        read(Version, answer).data,
        from,
        to
      )
    )
      sim.fail(`${slug}'s version ${id} came back as ${answer.text}`);
  }

  /**
   * A dirty copy whose file moved outside it rebases onto the exact file it
   * chooses: it keeps its edits, and may then publish over that file. Any
   * other SHA is refused.
   */
  async #rebase(copy: Copy) {
    const { sim } = this.#scenario;
    const opened = await this.#call(`${entry(copy.slug)}/copy`);

    if (opened.status !== 200) return;

    const fresh = read(Copy, this.#keep(opened));

    await this.#refusedRebase(fresh);

    if (!fresh.dirty || !fresh.changedOutside || fresh.currentSha === null)
      return;

    const answer = await this.#call(`${entry(copy.slug)}/copy/rebase`, 'POST', {
      revision: fresh.revision,
      sha: fresh.currentSha
    });

    if (answer.status !== 200) return;

    const saved = read(Copy, this.#keep(answer));

    this.#checkRebased(fresh, saved);

    if (sim.random.chance(0.5)) await this.#publish(saved, false);
  }

  /** A rebase onto a SHA that never was is refused. */
  async #refusedRebase(fresh: Copy) {
    const refused = await this.#call(
      `${entry(fresh.slug)}/copy/rebase`,
      'POST',
      {
        revision: fresh.revision,
        sha: '0'.repeat(40)
      }
    );

    if (refused.status === 200)
      this.#scenario.sim.fail('a rebase onto a SHA that never was succeeded');
  }

  /** What a rebase landing exactly once must have kept. */
  #checkRebased(fresh: Copy, saved: Copy) {
    const { sim } = this.#scenario;

    if (saved.revision < fresh.revision + 1)
      sim.fail('a rebase moved the copy revision back');

    // At exactly one bump, nobody else touched the copy since.
    if (saved.revision === fresh.revision + 1) {
      if (saved.baseSha !== fresh.currentSha)
        sim.fail('a rebase did not take the SHA it was given as its base');

      if (JSON.stringify(saved.data) !== JSON.stringify(fresh.data))
        sim.fail('a rebase changed the saved edits');

      if (saved.publishedAt !== fresh.publishedAt)
        sim.fail('a rebase changed the publish date');
    }
  }

  async #save(copy: Copy, action: number) {
    const { sim } = this.#scenario;
    const body = {
      revision: copy.revision,
      data: { ...copy.data, title: `${this.#person.name} ${action}` },
      publishedAt: null
    };

    // Left out keeps the copy's unpublish date; null clears it.
    this.#keep(
      await this.#call(
        `${entry(copy.slug)}/copy`,
        'PUT',
        sim.random.pick([
          body,
          body,
          { ...body, unpublishAt: null },
          { ...body, unpublishAt: unpublishTime(sim.now, sim.random.int(4)) }
        ])
      )
    );
  }

  async #publish(copy: Copy, retry = true) {
    const published = this.#keep(
      await this.#call(`${entry(copy.slug)}/publish`, 'POST', {
        revision: copy.revision
      })
    );

    if (published.status === 200)
      this.#scenario.checks.confirmed.push({
        path: `${COLLECTION}/${copy.slug}.md`,
        sha: read(Copy, published).currentSha,
        by: this.#scenario.sim.current
      });
    else if (published.status === 409 && retry) await this.#rebase(copy);
  }

  async #lifecycle(copy: Copy, trash: boolean) {
    const action = trash
      ? 'trash'
      : this.#scenario.sim.random.pick(['unpublish', 'republish']);
    const answer = await this.#call(`${entry(copy.slug)}/${action}`, 'POST', {
      revision: copy.revision,
      sha: copy.currentSha ?? ''
    });

    if (trash) this.#copies.delete(copy.slug);
    else this.#keep(answer);
  }

  /**
   * List, group and relation values save as sent when they fit their fields,
   * and are refused when not. Some are then published and read back both ways.
   */
  async #structured(copy: Copy) {
    const { random } = this.#scenario.sim;
    const values = this.#structuredValues();
    const answer = await this.#scenario.call(
      [200, 400, 401, 403, 404, 409],
      `${entry(copy.slug)}/copy`,
      {
        method: 'PUT',
        cookie: this.#person.cookie,
        body: {
          revision: copy.revision,
          data: { ...copy.data, ...values.data },
          publishedAt: null
        }
      },
      this.#instance
    );
    const saved = this.#checkStructured(answer, values);

    if (saved === undefined || random.int(2) === 0) return;

    await this.#publish(saved);
    await this.#relations(copy.slug);
    await this.#relations(random.pick([copy.slug, ...values.data.related]));
  }

  #structuredValues(): StructuredValues {
    const { random } = this.#scenario.sim;
    const fits = random.int(2) === 0;
    const navFits = random.int(3) > 0;
    const blocksFit = random.int(3) > 0;
    const seoFits = random.int(6) > 0;
    const [owners, ownersFit] = random.pick(OWNERS);

    return {
      valid: fits && ownersFit && navFits && blocksFit && seoFits,
      data: {
        links: random.pick(fits ? LINKS_THAT_FIT : LINKS_THAT_DO_NOT),
        owners,
        related: this.#scenario.slugs.filter(() => random.int(3) === 0),
        // Often a term inside places without places itself, so where=places must find it through the parent.
        topics: random.pick([
          [],
          ['hills'],
          ['notes', 'hills'],
          ['places'],
          ['places', 'notes']
        ]),
        nav: random.pick(navFits ? MENUS_THAT_FIT : MENUS_THAT_DO_NOT),
        content: random.pick(blocksFit ? BLOCKS_THAT_FIT : BLOCKS_THAT_DO_NOT),
        seo: random.pick(seoFits ? SEO_THAT_FITS : SEO_THAT_DOES_NOT)
      }
    };
  }

  /** The saved copy, when the save was right to happen and kept the values as sent. */
  #checkStructured(answer: Answer, values: StructuredValues): Copy | undefined {
    const { sim } = this.#scenario;

    if (answer.status === 400 && values.valid)
      sim.fail(`fitting list values were refused: ${answer.text}`);

    if (answer.status === 200 && !values.valid)
      sim.fail('list values that do not fit were saved');

    if (answer.status !== 200) return undefined;

    const saved = read(Copy, this.#keep(answer));
    // An empty list sent may be left out of the file.
    const kept = Object.fromEntries(
      Object.keys(values.data).map(key => [key, saved.data[key] ?? []])
    );

    if (JSON.stringify(kept) !== JSON.stringify(values.data))
      sim.fail(`list values came back changed: ${answer.text}`);

    return saved;
  }

  /**
   * Relations read both ways agree: `expand` brings the published entries an
   * entry names, in its order, and `references` lists only entries that name it.
   */
  async #relations(slug: string) {
    await this.#expanded(slug);
    await this.#sitemap();
    await this.#terms();
    await this.#nested(slug);

    const pointing = await this.#scenario.call(
      [200],
      `/content/${COLLECTION}/${slug}/references`
    );

    for (const reference of read(References, pointing)) {
      const named = reference.entry.data.related;
      const names = Array.isArray(named) && named.includes(slug);

      if (reference.field !== 'related' || !names)
        this.#scenario.sim.fail(
          `${reference.entry.slug} is listed as naming ${slug} but does not`
        );
    }
  }

  /**
   * `where` lists only entries holding the term, or for places, hills inside
   * it; every entry's path is its collection's, with the locale first.
   */
  async #terms() {
    const { sim } = this.#scenario;
    const term = sim.random.pick(['places', 'hills', 'notes', 'nowhere']);
    const listed = await this.#scenario.call(
      [200, 400],
      `/content/${COLLECTION}?where=topics:${term}`
    );

    if (listed.status !== 200) return;

    const counted = term === 'places' ? ['places', 'hills'] : [term];

    for (const each of read(Schema.Array(Placed), listed)) {
      const topics = Array.isArray(each.data.topics) ? each.data.topics : [];

      if (!topics.some(topic => counted.includes(String(topic))))
        sim.fail(
          `where=topics:${term} listed ${each.slug}, which has ${JSON.stringify(topics)}`
        );

      if (each.path !== `/journal/${each.slug}`)
        sim.fail(`${each.slug}'s path is ${each.path}`);
    }

    await this.#scenario.call([400], `/content/${COLLECTION}?where=title:x`);
  }

  /**
   * An entry holding hills, a term inside places, is listed under places: when
   * the entry reads the same before and after the list, the list must hold it.
   */
  async #nested(slug: string) {
    const path = `/content/${COLLECTION}/${slug}`;
    const before = await this.#scenario.call([200, 404], path);
    const listed = await this.#scenario.call(
      [200, 400],
      `/content/${COLLECTION}?where=topics:places`
    );
    const after = await this.#scenario.call([200, 404], path);

    if (
      before.status !== 200 ||
      listed.status !== 200 ||
      after.text !== before.text
    )
      return;

    const topics = read(Placed, before).data.topics;
    const held = Array.isArray(topics) && topics.includes('hills');
    const found = read(Schema.Array(Placed), listed).some(
      each => each.slug === slug
    );

    if (held && !found)
      this.#scenario.sim.fail(
        `${slug} holds hills but is not listed under places`
      );
  }

  /**
   * A published menu's items each have `href`: the linked journal entry's
   * page, or the address as written. Topics have no pages, so are left out.
   */
  #linked(slug: string, nav: Schema.Json | undefined) {
    const items = decodeMenu(nav ?? []);

    if (Option.isNone(items)) {
      this.#scenario.sim.fail(
        `${slug}'s menu was served without hrefs: ${JSON.stringify(nav)}`
      );

      return;
    }

    for (const item of items.value) {
      const entry = /^journal\/(.+)$/.exec(item.to)?.[1];
      const href = entry === undefined ? item.to : `/journal/${entry}`;

      if (item.to.startsWith('topics/') || item.href !== href)
        this.#scenario.sim.fail(
          `${slug}'s menu item ${JSON.stringify(item)} should link to ${href}`
        );

      this.#linked(slug, item.children);
    }
  }

  /**
   * A published blocks field has no section blocks left: each became its
   * section's blocks or went. A widget lists at most its count of its own
   * collection's entries, and only those with its term.
   */
  #placed(slug: string, content: Schema.Json | undefined) {
    const { sim } = this.#scenario;
    const blocks = decodeBlocks(content ?? []);

    if (Option.isNone(blocks)) {
      sim.fail(
        `${slug}'s blocks were served unreadable: ${JSON.stringify(content)}`
      );

      return;
    }

    for (const block of blocks.value) {
      if (block.type === 'section')
        sim.fail(
          `${slug} was served a section block: ${JSON.stringify(block)}`
        );

      if (block.type === 'entries') this.#widget(slug, block);
    }
  }

  #widget(slug: string, block: typeof Block.Type) {
    const items = block.items ?? [];
    const term =
      block.where === 'topics:places' ? ['places', 'hills'] : undefined;
    const wrong = items.filter(
      item =>
        item.collection !== block.collection ||
        (term !== undefined &&
          !(Array.isArray(item.data.topics) ? item.data.topics : []).some(
            each => term.includes(String(each))
          ))
    );

    if (
      block.items === undefined ||
      items.length > (block.count ?? 5) ||
      wrong.length > 0
    )
      this.#scenario.sim.fail(
        `${slug}'s widget was filled wrongly: ${JSON.stringify(block)}`
      );
  }

  /**
   * While the journal holds still, the sitemap lists each published entry's
   * page unless its seo field says noindex; robots.txt always answers.
   */
  async #sitemap() {
    const { sim } = this.#scenario;
    const list = `/content/${COLLECTION}`;
    const before = await this.#scenario.call([200], list);
    const map = await this.#scenario.call([200, 404], '/sitemap.xml');
    const after = await this.#scenario.call([200], list);
    const robots = await this.#scenario.call([200], '/robots.txt');

    if (!robots.text.startsWith('User-agent: *'))
      sim.fail(`robots.txt reads: ${robots.text}`);

    if (map.status !== 200 || before.text !== after.text) return;

    const locs = new Set(
      [...map.text.matchAll(/<loc>([^<]*)<\/loc>/g)].map(match => match[1])
    );

    for (const each of read(Schema.Array(Placed), before)) {
      const seo = each.data.seo;
      const hidden =
        Predicate.hasProperty(seo, 'noindex') && seo.noindex === true;

      if (hidden === locs.has(`${SITE_URL}/journal/${each.slug}`))
        sim.fail(
          `the sitemap ${hidden ? 'lists' : 'leaves out'} ${each.slug}: ${map.text}`
        );
    }
  }

  async #expanded(slug: string) {
    const { sim } = this.#scenario;
    const shown = await this.#scenario.call(
      [200, 404],
      `/content/${COLLECTION}/${slug}?expand=related`
    );

    if (shown.status !== 200) return;

    const { data, related } = read(Expanded, shown);

    this.#linked(slug, data.nav);
    this.#placed(slug, data.content);
    const named = Array.isArray(data.related) ? data.related : [];
    const brought = (related?.related ?? []).map(each => each.slug);

    if (brought.some(each => !named.includes(each)))
      sim.fail(`expand brought entries ${slug} does not name: ${shown.text}`);

    if (
      JSON.stringify(brought) !==
      JSON.stringify(named.filter(each => brought.includes(String(each))))
    )
      sim.fail(`expand changed the order of ${slug}'s relations`);
  }

  /**
   * Lists show entries by their own slugs: a translation never appears as an
   * entry of its own, and `?locale` marks each entry with its language.
   */
  async #languages() {
    const { sim } = this.#scenario;
    const plain = await this.#scenario.call([200], `/content/${COLLECTION}`);
    const french = await this.#scenario.call(
      [200, 400],
      `/content/${COLLECTION}?locale=fr`
    );
    const shown = [
      ...read(Listed, plain),
      ...(french.status === 200 ? read(Listed, french) : [])
    ];

    if (shown.some(each => each.slug.includes('.')))
      sim.fail(`a translation was listed as an entry: ${plain.text}`);

    if (
      french.status === 200 &&
      read(Listed, french).some(each => !each.locale)
    )
      sim.fail(`?locale left an entry without its language: ${french.text}`);

    await this.#paged();
  }

  /**
   * A limited list holds at most the limit, and the page after its last
   * entry (cursor built from that entry) repeats none of it.
   */
  async #paged() {
    const { sim } = this.#scenario;
    const page = await this.#scenario.call(
      [200],
      `/content/${COLLECTION}?limit=2`
    );
    const entries = read(Dated, page);
    const last = entries.at(-1);

    if (entries.length > 2)
      sim.fail(`?limit=2 listed ${entries.length} entries: ${page.text}`);

    if (entries.length === 2 && last) {
      const cursor = encodeURIComponent(
        `${last.publishedAt ?? ''}|${last.slug}`
      );
      const next = await this.#scenario.call(
        [200],
        `/content/${COLLECTION}?limit=2&cursor=${cursor}`
      );
      const seen = new Set(entries.map(each => each.slug));

      for (const each of read(Dated, next))
        if (seen.has(each.slug))
          sim.fail(`the page after ${last.slug} repeats ${each.slug}`);
    }
  }

  /** A preview shows the copy's saved edits, to anyone holding its token. */
  async #preview(copy: Copy) {
    const made = await this.#call(`${entry(copy.slug)}/preview`, 'POST');

    if (made.status !== 200) return;

    const { token } = read(Schema.Struct({ token: Schema.String }), made);
    const shown = await this.#scenario.call(
      [200, 404],
      `/preview/${token}`,
      {}
    );

    if (shown.status === 200 && read(Hit, shown).slug !== copy.slug)
      this.#scenario.sim.fail(`a preview of ${copy.slug} showed another entry`);

    // Sometimes the entry is then trashed: its preview links go with it.
    if (shown.status !== 200 || this.#scenario.sim.random.int(2) !== 0) return;

    const trashed = await this.#call(`${entry(copy.slug)}/trash`, 'POST', {
      revision: copy.revision,
      sha: copy.currentSha ?? ''
    });

    if (trashed.status !== 200) return;

    this.#copies.delete(copy.slug);

    const gone = await this.#scenario.call([200, 404], `/preview/${token}`, {});

    if (gone.status === 200)
      this.#scenario.sim.fail(`a preview of trashed ${copy.slug} still worked`);
  }

  /** An uploaded file is served as it was sent, until it is deleted. */
  async #media(slug: string) {
    const { random } = this.#scenario.sim;
    const text = `${slug} ${random.int(1_000_000)}`;
    const folder = random.pick(FOLDERS);
    const made = await this.#scenario.call(
      [200, 400, 401],
      `/admin/media?name=${slug}.txt&type=image/svg%2Bxml&folder=${encodeURIComponent(folder)}`,
      {
        method: 'POST',
        cookie: this.#person.cookie,
        bytes: new TextEncoder().encode(text)
      },
      this.#instance
    );

    if (made.status === 400 && folder !== 'Team/')
      this.#scenario.sim.fail(`an upload into "${folder}" was refused`);

    if (made.status !== 200) return;

    const item = read(MediaFile, made);
    const path = new URL(item.url).pathname.slice('/api'.length);

    await this.#mediaFolder(item.id, slug, read(Organised, made).folder);
    const served = await this.#scenario.call([200], path);

    if (served.text !== text)
      this.#scenario.sim.fail(`media ${item.id} served other bytes`);

    await this.#mediaRange(path, text);
    await this.#mediaUnused(item.id);
    await this.#mediaLater(item.id, slug, path);
  }

  /** Sometimes a replacement, an upload link and the file's deletion. */
  async #mediaLater(id: string, slug: string, path: string) {
    const { random } = this.#scenario.sim;

    if (random.int(2) === 0) await this.#mediaReplace(id, path);

    if (random.int(2) === 0) await this.#image(slug);

    if (random.int(3) === 0) await this.#mediaLink(slug);

    if (random.int(3) === 0) await this.#mediaImport(slug);

    if (random.int(2) === 0) return;

    const removed =
      random.int(2) === 0
        ? await this.#call(`/admin/media/${id}`, 'DELETE')
        : await this.#call('/admin/media/bulk', 'POST', {
            ids: [id, id],
            action: 'delete'
          });

    if (removed.status === 200) await this.#scenario.call([404], path);
  }

  /** A file is listed in its folder, and the folder is listed. */
  async #mediaFolder(id: string, slug: string, folder: string) {
    const { sim } = this.#scenario;
    const listed = await this.#call(
      `/admin/media?q=${slug}.txt&folder=${encodeURIComponent(folder)}`
    );

    if (
      listed.status === 200 &&
      !read(MediaList, listed).items.some(each => each.id === id)
    )
      sim.fail(`media ${id} is not listed in its folder "${folder}"`);

    const folders = await this.#call('/admin/media/folders');
    const named =
      folders.status !== 200 ||
      read(Folders, folders).some(each => each.name === folder);

    if (folder !== '' && !named)
      sim.fail(`the folder "${folder}" holds ${id} but is not listed`);

    await this.#mediaMove(id, slug);
  }

  /** Moving a file, alone or in a bulk action, puts it in that folder. */
  async #mediaMove(id: string, slug: string) {
    const { sim } = this.#scenario;
    const { random } = sim;
    const focus =
      random.int(3) === 0
        ? null
        : { x: random.int(101) / 100, y: random.int(101) / 100 };
    const into = random.pick(FOLDERS).toLowerCase().replaceAll('/', '').trim();
    const changed =
      random.int(2) === 0
        ? await this.#call(`/admin/media/${id}`, 'PATCH', {
            focus,
            folder: into
          })
        : await this.#call('/admin/media/bulk', 'POST', {
            ids: [id],
            action: 'move',
            folder: into
          });

    if (changed.status !== 200) return;

    const after = await this.#call(`/admin/media?q=${slug}.txt`);
    const now =
      after.status === 200
        ? read(MediaList, after).items.find(each => each.id === id)
        : undefined;

    if (now !== undefined && now.folder !== into)
      sim.fail(`media ${id} is in "${now.folder}", not "${into}"`);
  }

  /**
   * An image is read for its size; a version asked for is made once at a
   * snapped size and kept, made anew after a replacement, and gone with the
   * file. An SVG, or a query that asks for no change, gets the original.
   */
  async #image(slug: string) {
    const { sim } = this.#scenario;
    const bytes = new TextEncoder().encode(`png ${slug}`);
    const made = await this.#scenario.call(
      [200, 401],
      `/admin/media?name=${slug}.png&type=image/png`,
      { method: 'POST', cookie: this.#person.cookie, bytes },
      this.#instance
    );

    if (made.status !== 200) return;

    const item = read(Sized, made);

    if (item.width !== 1600 || item.height !== 900)
      sim.fail(`image ${item.id} was not read as 1600 by 900`);

    const path = new URL(item.url).pathname.slice('/api'.length);
    const wide = sim.random.pick(['500', '640', 'abc', '']);
    const version = `${path}?w=${wide}&q=80`;
    const first = await this.#scenario.call([200], version);
    const expected = ['500', '640'].includes(wide)
      ? `640x0 webp q90 of ${bytes.length} #`
      : `png ${slug}`;

    if (!first.text.startsWith(expected))
      sim.fail(`${version} served "${first.text}", not "${expected}…"`);

    const again = await this.#scenario.call([200], version);

    if (again.text !== first.text)
      sim.fail(`${version} was made again instead of kept`);

    await this.#imageGone(item.id, path, version);
  }

  /** Deleting an image takes its versions too. */
  async #imageGone(id: string, path: string, version: string) {
    const removed = await this.#call(`/admin/media/${id}`, 'DELETE');

    if (removed.status !== 200) return;

    await this.#scenario.call([404], path);
    await this.#scenario.call([404], version);
  }

  /** An image at an address comes in as an upload of it would; other addresses are refused. */
  async #mediaImport(slug: string) {
    const { sim } = this.#scenario;
    const url = sim.random.pick([
      `https://files.test/${slug}.png`,
      `https://files.test/${slug}.txt`,
      'https://files.test/missing',
      `ftp://files.test/${slug}.png`,
      'not an address',
      // Private and local addresses are refused even for editors.
      `http://127.0.0.1/${slug}.png`,
      `http://10.0.0.5/${slug}.png`,
      `http://[::1]/${slug}.png`,
      `https://localhost/${slug}.png`
    ]);
    const answer = await this.#scenario.call(
      [200, 400, 401, 403],
      '/admin/media/import',
      {
        method: 'POST',
        cookie: this.#person.cookie,
        body: { url, folder: 'imports' }
      },
      this.#instance
    );
    const fits = url === `https://files.test/${slug}.png`;

    // Importing fetches an address for the server: editors only.
    if (answer.status === 401 || answer.status === 403) return;

    if ((answer.status === 200) !== fits)
      sim.fail(`importing ${url} answered ${answer.status}`);

    if (answer.status !== 200) return;

    const item = read(Sized, answer);
    const served = await this.#scenario.call(
      [200],
      new URL(item.url).pathname.slice('/api'.length)
    );

    if (served.text !== `remote /${slug}.png`)
      sim.fail(`the import of ${url} serves other bytes`);
  }

  /** A file just uploaded is in no entry. */
  async #mediaUnused(id: string) {
    const usage = await this.#call(`/admin/media/${id}/usage`);

    if (
      usage.status === 200 &&
      read(Schema.Array(Schema.Unknown), usage).length
    )
      this.#scenario.sim.fail(`media ${id} is used before anything used it`);
  }

  /** A replaced file is served anew under its address, with a new ETag; the
   * old ETag still answers 304 until then. */
  async #mediaReplace(id: string, path: string) {
    const { sim } = this.#scenario;
    const before = await this.#scenario.call([200], path);
    const etag = before.etag ?? '';

    await this.#scenario.call([304], path, { ifNoneMatch: etag });

    const text = `replaced ${sim.random.int(1_000_000)}`;
    const replaced = await this.#scenario.call(
      [200, 401, 403],
      `/admin/media/${id}/file?type=image/svg%2Bxml`,
      {
        method: 'PUT',
        cookie: this.#person.cookie,
        bytes: new TextEncoder().encode(text)
      },
      this.#instance
    );

    if (replaced.status !== 200) return;

    const after = await this.#scenario.call([200], path, { ifNoneMatch: etag });

    if (after.text !== text || after.etag === etag)
      sim.fail(`media ${id} was replaced but serves its old bytes or ETag`);
  }

  /** An upload link takes one file, into its folder, and then no more. */
  async #mediaLink(slug: string) {
    const { sim } = this.#scenario;
    const made = await this.#call('/admin/media/upload-links', 'POST', {
      folder: 'links'
    });

    if (made.status !== 200) return;

    const link = read(Schema.Struct({ url: Schema.String }), made);
    const path = `${new URL(link.url).pathname.slice('/api'.length)}?name=${slug}.svg&type=image/svg%2Bxml`;
    const bytes = new TextEncoder().encode(`by link ${slug}`);
    const taken = await this.#scenario.call([200], path, {
      method: 'PUT',
      bytes
    });

    if (read(Organised, taken).folder !== 'links')
      sim.fail('a file sent by an upload link is not in its folder');

    await this.#scenario.call([404], path, { method: 'PUT', bytes });

    // A link nobody uses lapses at its hour, and takes nothing after.
    const lapsing = await this.#call('/admin/media/upload-links', 'POST', {
      folder: 'links'
    });

    if (lapsing.status !== 200) return;

    const stale = read(Schema.Struct({ url: Schema.String }), lapsing);
    const stalePath = `${new URL(stale.url).pathname.slice('/api'.length)}?name=${slug}.svg&type=image/svg%2Bxml`;

    this.#scenario.advance(61 * 60_000);
    await this.#scenario.call([404], stalePath, { method: 'PUT', bytes });
  }

  /** A Range header gets exactly those bytes, as a video player asks for them. */
  async #mediaRange(path: string, text: string) {
    const { random } = this.#scenario.sim;
    const start = random.int(text.length);
    const end = start + random.int(text.length - start);
    const part = await this.#scenario.call([206], path, {
      range: `bytes=${start}-${end}`
    });

    if (part.text !== text.slice(start, end + 1))
      this.#scenario.sim.fail(`media range ${start}-${end} served other bytes`);
  }

  /** Every hit matches the words, by its slug or its fields. */
  async #search(slug: string) {
    const words = this.#scenario.sim.random.pick([
      slug,
      this.#person.name,
      'imported'
    ]);
    const answer = await this.#call(
      `/admin/search?q=${encodeURIComponent(words)}`
    );

    if (answer.status !== 200) return;

    const hits = read(Schema.Array(Hit), answer);
    const q = words.toLowerCase();

    if (hits.length > 20)
      this.#scenario.sim.fail(`search answered ${hits.length} hits`);

    for (const hit of hits)
      if (
        !hit.slug.includes(q) &&
        !JSON.stringify(hit.data).toLowerCase().includes(q)
      )
        this.#scenario.sim.fail(
          `search for "${words}" found ${hit.collection}/${hit.slug}, which does not hold it`
        );
  }

  async #restore() {
    const trash = await this.#call('/admin/trash');

    if (trash.status !== 200) return;

    const { items } = read(Trash, trash);

    if (items.length === 0) return;

    const item = this.#scenario.sim.random.pick(items);

    this.#keep(
      await this.#call(`${entry(item.slug)}/restore`, 'POST', {
        revision: item.revision
      })
    );
  }
}

export class Scenario {
  readonly #world: World;
  readonly checks: Checks;
  readonly #people: Array<Person> = [];
  // Each seed runs its own mix (swarm testing): few slugs means many
  // collisions, many means more kinds of state.
  readonly slugs: ReadonlyArray<string>;
  readonly #tabs: number;
  readonly #scripts: number;
  readonly #clis: number;
  readonly #modelers: number;
  #secret = '';
  readonly #extra: ExtraAccount;
  #finisherCookie = '';
  #running = 0;
  readonly #disabled = new Set<string>();
  // Comments the owner set approved at some point.
  readonly #approved = new Set<number>();

  constructor(world: World, checks: Checks) {
    const { random } = world.sim;

    this.#world = world;
    this.checks = checks;
    this.slugs = SLUGS.slice(0, 1 + random.int(SLUGS.length));
    this.#tabs = 1 + random.int(5);
    this.#scripts = random.int(3);
    this.#clis = random.int(3);
    this.#modelers = random.int(3);
    this.#extra = { id: '', cookie: '', password: 'extra-password', token: '' };
  }

  get sim(): Simulation {
    return this.#world.sim;
  }

  /** Moves the world's clock on; a step that waits out an expiry does this. */
  advance(by: number): void {
    this.#world.advance(by);
  }

  /** A request that must answer with one of `allowed`, noted in the trace. */
  async call(
    allowed: ReadonlyArray<number>,
    path: string,
    call: Call = {},
    instance = this.sim.random.int(this.#world.instances.length)
  ): Promise<Answer> {
    const answer = await this.#world.fetch(instance, path, call);
    const method = call.method ?? 'GET';
    const tag = Option.match(answer.refusal, {
      onNone: () => '',
      onSome: refusal => ` ${refusal._tag}`
    });

    this.sim.note(`${method} ${path} -> ${answer.status}${tag}`);

    if (!allowed.includes(answer.status) && !expectedRefusal(answer))
      this.sim.fail(
        `${method} ${path} answered ${answer.status}: ${answer.text}`
      );

    return answer;
  }

  start(): void {
    this.#spawn('setup', () => this.#setup());
  }

  /** Spawns an actor the finisher waits for; the finisher itself is not counted. */
  #spawn(name: string, task: () => Promise<void>): void {
    this.#running++;
    this.sim.spawn(name, async () => {
      try {
        await task();
      } finally {
        this.#running--;
      }
    });
  }

  async #signIn(email: string, password: string) {
    const answer = await this.call([200], '/auth/sign-in', {
      method: 'POST',
      body: { email, password }
    });

    return answer.cookie ?? '';
  }

  async #setup() {
    const owner = await this.#signIn(OWNER.email, OWNER.password);

    // A stranger's failed attempts lock only their own address out: the
    // owner still signs in from another address afterwards.
    let locked = false;

    for (let attempt = 0; attempt < 40 && !locked; attempt++) {
      const failed = await this.call([401, 429], '/auth/sign-in', {
        method: 'POST',
        ip: '198.51.100.7',
        body: { email: OWNER.email, password: 'not the password' }
      });

      locked = failed.status === 429;
    }

    if (!locked)
      this.sim.fail('repeated failures from one address never locked it out');

    await this.call([200], '/auth/sign-in', {
      method: 'POST',
      ip: '198.51.100.8',
      body: { email: OWNER.email, password: OWNER.password }
    });

    await this.call([200], '/admin/import', {
      method: 'POST',
      cookie: owner,
      body: {
        files: [
          { path: `${COLLECTION}/config.ts`, text: CONFIG },
          { path: 'topics/config.ts', text: TOPICS_CONFIG },
          {
            path: 'site.ts',
            text: `export default defineSite({ url: '${SITE_URL}' });`
          },
          { path: 'parts/config.ts', text: PARTS_CONFIG },
          { path: 'parts/cta.md', text: PART },
          ...Object.entries(TERMS).map(([term, parent]) => ({
            path: `topics/${term}.md`,
            text: `---\ntitle: ${term}\n${parent ? `parent: ${parent}\n` : ''}---\n`
          })),
          ...IMPORTED.map(slug => ({
            path: `${COLLECTION}/${slug}.md`,
            text: `---\ntitle: ${slug}\n---\n\nBody.\n`
          })),
          {
            path: `${COLLECTION}/broken.md`,
            text: '---\nsummary: No title here\n---\n\nBody.\n'
          }
        ]
      }
    });
    this.checks.ready = true;
    this.#people.push({ name: 'owner', id: '', cookie: owner });

    for (const role of ROLES) await this.#join(owner, role);

    await this.#assign(owner);

    const extra = await this.#accept(
      owner,
      'extra@venda.test',
      'extra',
      this.#extra.password
    );

    this.#extra.id = extra.id;
    this.#extra.cookie = extra.cookie;
    this.#secret = read(
      Token,
      await this.call([200], '/tokens', {
        method: 'POST',
        cookie: owner,
        body: { name: 'script' }
      })
    ).secret;
    this.#spawnActors(owner);
  }

  async #join(owner: string, role: string) {
    const joined = await this.#accept(
      owner,
      `${role}@venda.test`,
      role,
      `${role}-password`
    );

    this.#people.push({ name: role, id: joined.id, cookie: joined.cookie });
  }

  /** Invites one person and signs them in, as accepting an invitation does. */
  async #accept(owner: string, email: string, name: string, password: string) {
    const { token } = read(
      Invited,
      await this.call([200], '/invitations', {
        method: 'POST',
        cookie: owner,
        body: { email, role: 'contributor' }
      })
    );
    const { id } = read(
      Joined,
      await this.call([200], `/join/${token}`, {
        method: 'POST',
        body: { name, password }
      })
    );

    return { id, cookie: await this.#signIn(email, password) };
  }

  /** The author owns one entry, so authors have something of their own. */
  async #assign(owner: string) {
    const author = this.#people.find(person => person.name === 'author');
    const copy = read(
      Copy,
      await this.call([200], `${entry('two')}/copy`, { cookie: owner })
    );

    await this.call([200], `${entry('two')}/owner`, {
      method: 'PUT',
      cookie: owner,
      body: { revision: copy.revision, ownerId: author?.id ?? null }
    });
  }

  #spawnActors(owner: string) {
    const { random } = this.sim;

    for (let tab = 0; tab < this.#tabs; tab++) {
      const person = random.pick(this.#people);
      const actor = new Tab(
        this,
        person,
        random.int(this.#world.instances.length)
      );

      this.#spawn(`tab${tab}-${person.name}`, () =>
        this.#repeat(action => actor.act(action))
      );
    }

    for (let script = 0; script < this.#scripts; script++) {
      const files = new Map<string, typeof FileText.Type>();

      this.#spawn(`script${script}`, () =>
        this.#repeat(action => this.#script(files, action))
      );
    }

    for (let cli = 0; cli < this.#clis; cli++)
      this.#spawn(`cli${cli}`, async () => {
        const script = new CliScript(
          this.sim,
          this.checks,
          this.slugs.map(slug => `${COLLECTION}/${slug}.md`),
          { url: 'http://venda.test', token: this.#secret },
          await this.#world.folder()
        );

        await this.#repeat(action => script.act(action));
      });

    this.#spawn('admin', () =>
      this.#repeat(action => this.#admin(owner, action))
    );
    this.#spawn('reader', () => this.#repeat(() => this.#reader()));
    this.#spawn('commenter', () =>
      this.#repeat(action => this.#comments(owner, action))
    );
    this.#spawn('accounts', () =>
      this.#repeat(action => this.#accounts(owner, action))
    );

    for (let modeler = 0; modeler < this.#modelers; modeler++)
      this.#spawn(`modeler${modeler}`, () =>
        this.#repeat(action => this.#model(owner, action))
      );

    // Not counted: it runs only once every counted actor has finished.
    this.sim.spawn('finisher', () => this.#finish(owner));
  }

  async #repeat(action: (index: number) => Promise<void>) {
    for (let index = 0; index < ACTIONS; index++) {
      await this.sim.turn('act');
      await action(index);
    }
  }

  /** A script on an API token, writing files from the SHAs it read, as the CLI does. */
  async #script(known: Map<string, typeof FileText.Type>, action: number) {
    const path = `${COLLECTION}/${this.sim.random.pick(this.slugs)}.md`;
    const call = (url: string, body?: Schema.Json) =>
      this.call(
        [200, 404, 409],
        url,
        body === undefined
          ? { bearer: this.#secret }
          : { method: 'POST', bearer: this.#secret, body }
      );
    const before = known.get(path);

    if (before === undefined || this.sim.random.chance(0.4)) {
      const answer = await call(
        `/admin/files/read?path=${encodeURIComponent(path)}`
      );

      if (answer.status === 200) known.set(path, read(FileText, answer));

      return;
    }

    const text = before.text.replace(/^title: .*$/m, `title: script ${action}`);
    const written = await call('/admin/files', {
      message: 'A script edit',
      changes: [{ path, text, baseSha: before.sha }]
    });

    if (written.status !== 200) return;

    for (const file of read(Written, written).files) {
      this.checks.confirmed.push({
        path,
        sha: file.sha,
        parentSha: before.sha,
        by: this.sim.current
      });
      known.set(path, { text, sha: file.sha ?? '' });
    }

    const current = known.get(path);

    if (current !== undefined && this.sim.random.chance(0.5))
      await this.#fileHistory(path, current, known);
  }

  /** A request on the script's token, for the files the script works on. */
  #tokenCall(url: string, body?: Schema.Json) {
    return this.call(
      [200, 404, 409],
      url,
      body === undefined
        ? { bearer: this.#secret }
        : { method: 'POST', bearer: this.#secret, body }
    );
  }

  /**
   * A file's revisions come newest first, each written from the one after
   * it; the just-written version reads back by its SHA, an unknown SHA is a
   * 404, and an older version may be restored as a new write.
   */
  async #fileHistory(
    path: string,
    written: typeof FileText.Type,
    known: Map<string, typeof FileText.Type>
  ) {
    const { sim } = this;
    const listed = await this.#tokenCall(
      `/admin/files/revisions?path=${encodeURIComponent(path)}`
    );

    if (listed.status !== 200) return;

    const rows = read(FileRevisions, listed);

    this.#checkRevisionChain(path, rows, listed.text);

    const shown = await this.#tokenCall(
      `/admin/files/revision?path=${encodeURIComponent(path)}&sha=${written.sha}`
    );

    if (shown.status === 200 && read(FileText, shown).text !== written.text)
      sim.fail(`${path} at ${written.sha} read back as other text`);

    const bogus = await this.#tokenCall(
      `/admin/files/revision?path=${encodeURIComponent(path)}&sha=${'0'.repeat(40)}`
    );

    if (bogus.status === 200)
      sim.fail('a file revision that never was answered 200');

    await this.#fileRestore(path, rows, written, known);
  }

  /** Revisions come newest first, each written from the one after it. */
  #checkRevisionChain(
    path: string,
    rows: ReadonlyArray<typeof FileRevisionRow.Type>,
    listed: string
  ) {
    const { sim } = this;

    for (const [index, row] of rows.entries()) {
      if (index > 0 && row.id >= rows[index - 1]!.id)
        sim.fail(`${path}'s revisions are out of order: ${listed}`);

      const older = rows[index + 1];

      if (older !== undefined && row.parentSha !== older.sha)
        sim.fail(
          `${path}'s revision ${row.id} was not written from the one before it`
        );
    }
  }

  /** Writes an older version's text back over the file, from the SHA it is at now. */
  async #fileRestore(
    path: string,
    rows: ReadonlyArray<typeof FileRevisionRow.Type>,
    written: typeof FileText.Type,
    known: Map<string, typeof FileText.Type>
  ) {
    const current = known.get(path);
    const oldText = await this.#olderText(path, rows, written.sha);

    if (current === undefined || oldText === null || oldText === current.text)
      return;

    const restored = await this.#tokenCall('/admin/files', {
      message: 'Restore an earlier version',
      changes: [{ path, text: oldText, baseSha: current.sha }]
    });

    if (restored.status !== 200) {
      await this.#refreshKnown(path, known);

      return;
    }

    for (const file of read(Written, restored).files) {
      this.checks.confirmed.push({
        path,
        sha: file.sha,
        parentSha: current.sha,
        by: this.sim.current
      });
      known.set(path, { text: oldText, sha: file.sha ?? '' });
    }
  }

  /** The text of the newest version before the one just written, if any. */
  async #olderText(
    path: string,
    rows: ReadonlyArray<typeof FileRevisionRow.Type>,
    writtenSha: string
  ) {
    const older = rows.find(row => row.sha !== null && row.sha !== writtenSha);

    if (older === undefined || older.sha === null) return null;

    const at = await this.#tokenCall(
      `/admin/files/revision?path=${encodeURIComponent(path)}&sha=${older.sha}`
    );

    return at.status === 200 ? read(FileText, at).text : null;
  }

  /** Re-reads a file whose write was refused, as the script settles conflicts. */
  async #refreshKnown(path: string, known: Map<string, typeof FileText.Type>) {
    const fresh = await this.#tokenCall(
      `/admin/files/read?path=${encodeURIComponent(path)}`
    );

    if (fresh.status === 200) known.set(path, read(FileText, fresh));
  }

  /** The owner in Settings: the site's name, people, and imports. */
  async #admin(owner: string, action: number) {
    const choice = this.sim.random.int(12);

    if (choice < 4) await this.#saveSite(owner, action);
    else if (choice < 6) await this.#changeRole(owner);
    else if (choice < 8) await this.#toggleSomeone(owner);
    else if (choice < 10) await this.#import(owner, action);
    else if (choice < 11) await this.#emptyTrash(owner);
    else await this.#problems(owner);
  }

  /**
   * Saves site.ts, with redirects sent or left as they are. Those left out stay
   * as the file had them; refused ones are a 400.
   */
  async #saveSite(owner: string, action: number) {
    const { random } = this.sim;
    const before = read(
      Site,
      await this.call([200], '/admin/site', { cookie: owner })
    );
    const [theme, themeFits] = random.pick(THEMES);
    const fits = random.int(4) > 0;
    const redirects =
      random.int(3) === 0
        ? undefined
        : random.pick(fits ? REDIRECTS_THAT_FIT : REDIRECTS_THAT_DO_NOT);
    const body = {
      baseSha: before.sha,
      name: `Site ${action}`,
      url: random.pick([null, SITE_URL]),
      screens: {},
      locales: random.pick([[], ['en', 'fr'], ['fr', 'en', 'de']]),
      theme
    };
    // Without redirects, the file's stay.
    const saved = await this.call([200, 400, 409], '/admin/site', {
      method: 'PUT',
      cookie: owner,
      body: redirects === undefined ? body : { ...body, redirects }
    });

    this.#checkSiteSave(
      saved,
      before,
      themeFits && (redirects === undefined || fits),
      redirects
    );
    await this.#redirect();
  }

  #checkSiteSave(
    saved: Answer,
    before: typeof Site.Type,
    fits: boolean,
    redirects: Schema.Json | undefined
  ) {
    if (saved.status === 400 && fits)
      this.sim.fail(`site settings that fit were refused: ${saved.text}`);

    if (saved.status === 200 && !fits)
      this.sim.fail('a theme or redirects that do not fit were saved');

    if (saved.status !== 200) return;

    const after = read(Site, saved);
    const expected = redirects ?? before.redirects;

    if (JSON.stringify(after.redirects) !== JSON.stringify(expected))
      this.sim.fail(
        `site.ts's redirects came back as ${JSON.stringify(after.redirects)}, not ${JSON.stringify(expected)}`
      );

    this.checks.confirmed.push({
      path: 'site.ts',
      sha: after.sha,
      parentSha: before.sha,
      by: this.sim.current
    });
  }

  /** The redirect for a path is the one the list gives, while the list holds still. */
  async #redirect() {
    const path = this.sim.random.pick(PROBED_PATHS);
    const listed = await this.call([200], '/redirects');
    const match = await this.call(
      [200, 404],
      `/redirects/match?path=${encodeURIComponent(path)}`
    );
    const again = await this.call([200], '/redirects');

    if (again.text !== listed.text) return;

    const list = read(Schema.Array(Redirect), listed);
    const expected = matchRedirect(list, path);
    const got = match.status === 200 ? read(Redirect, match) : undefined;

    if (JSON.stringify(got ?? null) !== JSON.stringify(expected ?? null))
      this.sim.fail(
        `/redirects/match?path=${path} gave ${match.text}, not ${JSON.stringify(expected)}`
      );
  }

  /** One person nobody else touches, walked through the account lifecycle. */
  async #accounts(owner: string, action: number) {
    if (action === 0) await this.#signOut();
    else if (action === 1) await this.#changeOwnPassword();
    else if (action === 2) await this.#disableExtra(owner);
    else await this.#extraStillWorks();
  }

  /** Signing out ends that session, on its own isolate at once and everywhere once kept reads expire. */
  async #signOut() {
    const extra = this.#extra;

    await this.call(
      [204],
      '/auth/sign-out',
      { method: 'POST', cookie: extra.cookie },
      0
    );
    await this.call([401], '/auth/me', { cookie: extra.cookie }, 0);

    // Another isolate may keep serving the session for up to a minute.
    this.advance(61_000);
    await this.call([401], '/auth/me', { cookie: extra.cookie }, 1);
    extra.cookie = await this.#signIn('extra@venda.test', extra.password);
  }

  /** A password change rotates the session: old cookies and the old password die, tokens carry on. */
  async #changeOwnPassword() {
    const extra = this.#extra;
    const created = await this.call([200], '/tokens', {
      method: 'POST',
      cookie: extra.cookie,
      body: { name: 'extra script' }
    });

    extra.token = read(Token, created).secret;
    await this.call([401], '/auth/password', {
      method: 'POST',
      cookie: extra.cookie,
      body: { current: 'not the password', next: 'extra-password-2' }
    });

    const changed = await this.call([204], '/auth/password', {
      method: 'POST',
      cookie: extra.cookie,
      body: { current: extra.password, next: 'extra-password-2' }
    });
    const rotated = changed.cookie ?? '';

    await this.call([401], '/auth/me', { cookie: extra.cookie });
    await this.call([200], '/auth/me', { cookie: rotated });
    await this.call([200], '/auth/me', { bearer: extra.token });
    await this.call([401], '/auth/sign-in', {
      method: 'POST',
      body: { email: 'extra@venda.test', password: extra.password }
    });
    extra.password = 'extra-password-2';
    extra.cookie = await this.#signIn('extra@venda.test', extra.password);
  }

  /** A disabled person cannot sign in, and their sessions and tokens stop; enabling lets them back in. */
  async #disableExtra(owner: string) {
    const extra = this.#extra;
    const set = (status: string) =>
      this.call([200], `/users/${extra.id}`, {
        method: 'PATCH',
        cookie: owner,
        body: { status }
      });

    await set('disabled');
    await this.call([401], '/auth/me', { cookie: extra.cookie });
    await this.call([401], '/auth/me', { bearer: extra.token });
    await this.call([401], '/auth/sign-in', {
      method: 'POST',
      body: { email: 'extra@venda.test', password: extra.password }
    });
    await set('active');
    extra.cookie = await this.#signIn('extra@venda.test', extra.password);
    await this.call([200], '/auth/me', { bearer: extra.token });
  }

  /** After the lifecycle above, the person's session and token still work. */
  async #extraStillWorks() {
    await this.call([200], '/auth/me', { cookie: this.#extra.cookie });
    await this.call([200], '/auth/me', { bearer: this.#extra.token });
  }

  async #changeRole(owner: string) {
    const person = this.sim.random.pick(this.#people.slice(1));

    await this.call([200], `/users/${person.id}`, {
      method: 'PATCH',
      cookie: owner,
      body: { role: this.sim.random.pick(ROLES) }
    });
  }

  /** Disables someone, or lets a disabled person back in. */
  async #toggleSomeone(owner: string) {
    const person = this.sim.random.pick(this.#people.slice(1));
    const status = this.#disabled.has(person.id) ? 'active' : 'disabled';

    await this.call([200], `/users/${person.id}`, {
      method: 'PATCH',
      cookie: owner,
      body: { status }
    });

    if (status === 'disabled') this.#disabled.add(person.id);
    else this.#disabled.delete(person.id);
  }

  /** Settings → Collections: changes the journal's model, or adds and deletes an empty collection. */
  async #model(owner: string, action: number) {
    if (this.sim.random.chance(0.25)) return this.#notes(owner);

    const path = `/admin/models/${COLLECTION}`;
    const { model, sha } = read(
      ModelDoc,
      await this.call([200], path, { cookie: owner })
    );
    const next = nextFields(
      fieldsOf(model.fields),
      this.sim.random.int(4),
      action
    );
    const saved = await this.call([200, 409, 422], path, {
      method: 'PUT',
      cookie: owner,
      body: {
        model: { ...model, fields: next.fields },
        renames: next.renames,
        baseSha: sha,
        preview: this.sim.random.chance(0.2)
      }
    });
    const after = saved.status === 200 ? read(ModelChange, saved).sha : null;

    if (after !== null && after !== sha)
      this.checks.confirmed.push({
        path: `${COLLECTION}/config.ts`,
        sha: after,
        parentSha: sha,
        by: this.sim.current
      });
  }

  /** Adds the empty notes collection, or deletes it again. */
  async #notes(owner: string) {
    const path = 'notes/config.ts';
    const found = await this.call([200, 404], '/admin/models/notes', {
      cookie: owner
    });

    if (found.status === 404) {
      const made = await this.call([200, 409], '/admin/models', {
        method: 'POST',
        cookie: owner,
        body: { folder: 'notes', name: 'Notes', kind: 'records' }
      });

      if (made.status === 200)
        this.checks.confirmed.push({
          path,
          sha: read(ModelDoc, made).sha,
          parentSha: null,
          by: this.sim.current
        });

      return;
    }

    const { sha } = read(ModelDoc, found);
    const gone = await this.call([200, 404, 409], '/admin/models/notes', {
      method: 'DELETE',
      cookie: owner,
      body: { baseSha: sha }
    });

    if (gone.status === 200)
      this.checks.confirmed.push({
        path,
        sha: null,
        parentSha: sha,
        by: this.sim.current
      });
  }

  /**
   * Empties the trash up to a moment a little while ago, or all of it: what
   * was trashed before then is gone, and nothing trashed since.
   */
  async #emptyTrash(owner: string) {
    const before = this.sim.random.chance(0.5)
      ? undefined
      : new Date(this.sim.now - this.sim.random.int(5_000)).toISOString();
    const listed = async () =>
      read(Trash, await this.call([200], '/admin/trash', { cookie: owner }))
        .items;
    const earlier = await listed();
    const kept = earlier.filter(
      item => before !== undefined && item.trashedAt >= before
    );
    // Emptying all of it empties what was trashed before the call, at least.
    // A trash still landing takes its time before it commits: only what was
    // listed already must go.
    const gone = before ?? new Date(this.sim.now).toISOString();
    const id = (item: (typeof earlier)[number]) =>
      `${item.collection}/${item.slug}@${item.trashedAt}`;
    const listedBefore = new Set(earlier.map(id));

    await this.call([200], '/admin/trash/empty', {
      method: 'POST',
      cookie: owner,
      body: before === undefined ? {} : { before }
    });

    const after = await listed();
    const left = new Set(after.map(item => `${item.collection}/${item.slug}`));

    for (const item of after)
      if (item.trashedAt < gone && listedBefore.has(id(item)))
        this.sim.fail(
          `${item.slug} trashed at ${item.trashedAt} is still in the trash`
        );

    for (const item of kept)
      if (!left.has(`${item.collection}/${item.slug}`))
        this.sim.fail(
          `${item.slug}, trashed at ${item.trashedAt}, was emptied too early`
        );
  }

  /**
   * The problems list holds every unreadable file in path order, the broken
   * import among them; only administrators may read it.
   */
  async #problems(owner: string) {
    const { sim } = this;
    const answer = await this.call([200], '/admin/content-problems', {
      cookie: owner
    });
    const rows = read(Problems, answer);

    for (const [index, row] of rows.entries()) {
      if (index > 0 && row.path <= rows[index - 1]!.path)
        sim.fail(
          `content problems are out of order or repeated: ${answer.text}`
        );

      if (!row.message) sim.fail(`problem ${row.path} has no message`);
    }

    if (!rows.some(row => row.path === `${COLLECTION}/broken.md`))
      sim.fail(`the broken import is not listed as a problem: ${answer.text}`);

    const person = sim.random.pick(this.#people.slice(1));

    await this.call([401, 403], '/admin/content-problems', {
      cookie: person.cookie
    });
  }

  /** Imports a folder holding new versions of a few entries. */
  async #import(owner: string, action: number) {
    const slugs = new Set(
      Array.from({ length: 1 + this.sim.random.int(2) }, () =>
        this.sim.random.pick(this.slugs)
      )
    );

    await this.call([200, 409], '/admin/import', {
      method: 'POST',
      cookie: owner,
      body: {
        files: [...slugs].map(slug => ({
          path: `${COLLECTION}/${slug}.md`,
          text: `---\ntitle: imported ${action}\nsummary: imported ${action}\n${this.sim.random.pick(['', `unpublishAt: ${unpublishTime(this.sim.now, this.sim.random.int(4))}\n`])}---\n\nBody.\n`
        }))
      }
    });
  }

  /**
   * Readers post comments, the owner moderates them, and a site shows an
   * entry's: only ones the owner approved at some point, never another.
   */
  async #comments(owner: string, action: number) {
    const choice = this.sim.random.int(10);
    const slug = this.sim.random.pick(this.slugs);
    const path = `/content/${COLLECTION}/${slug}/comments`;

    if (choice < 5) {
      const name = this.sim.random.chance(0.8) ? `Reader ${action}` : '';
      const body = `Comment ${action}`;

      // Some fill in the hidden field, as bots do; theirs are dropped.
      await this.call([202, 400, 404, 429], path, {
        method: 'POST',
        ip: `10.0.0.${this.sim.random.int(4)}`,
        body: this.sim.random.pick([
          { name, body },
          { name, body },
          { name, body, website: 'spam.test' }
        ])
      });
    } else if (choice < 8) await this.#moderate(owner);
    else {
      const shown = await this.call([200, 404], path);

      if (shown.status !== 200) return;

      for (const comment of read(Shown, shown))
        if (!this.#approved.has(comment.id))
          this.sim.fail(
            `a site was shown comment ${comment.id}, never approved`
          );
    }
  }

  /** The owner approves, marks as spam or deletes a comment waiting or approved. */
  async #moderate(owner: string) {
    const status = this.sim.random.pick(['pending', 'approved']);
    const listed = await this.call([200], `/admin/comments?status=${status}`, {
      cookie: owner
    });
    const waiting = read(Moderated, listed);

    for (const comment of waiting)
      if (comment.status !== status)
        this.sim.fail(`/admin/comments?status=${status} listed ${listed.text}`);

    if (waiting.length === 0) return;

    const { id } = this.sim.random.pick(waiting);
    const next = this.sim.random.pick(['approved', 'spam', 'delete']);

    // Counted before the answer: a read may see the change as soon as it lands.
    if (next === 'approved') this.#approved.add(id);

    await this.call(
      [200, 204, 404],
      `/admin/comments/${id}`,
      next === 'delete'
        ? { method: 'DELETE', cookie: owner }
        : { method: 'POST', cookie: owner, body: { status: next } }
    );
  }

  /**
   * Runs alone at the end, so it may move the clock by days and freeze it:
   * a future publish date is crossed exactly, and trash aged past 30 days
   * is emptied by the scheduled task itself.
   */
  async #finish(owner: string) {
    while (this.#running > 0) await this.sim.turn('waiting for the swarm');

    this.#finisherCookie = owner;
    this.sim.holdClock = true;
    await this.#futureBoundary();
    await this.#rebaseScenario();
    await this.#makePublished('keeper', null);
    const kept = await this.call([200], `/content/${COLLECTION}/keeper`, {}, 0);
    const old = await this.#makePublished('purge-old', null);
    const trashedAt = await this.#trashEntry('purge-old', old);
    const at = Date.parse(trashedAt);

    // Exactly 30 days in the trash is not yet purged; a millisecond on, it is.
    this.#world.setNow(at + 30 * DAY_MS);
    await this.#world.purgeTrash();
    // The owner's session from setup has lapsed by now; sign in afresh.
    this.#finisherCookie = await this.#signIn(OWNER.email, OWNER.password);
    await this.#inTrash('purge-old', true);
    await this.#keeperUnchanged(kept);
    this.#world.setNow(at + 30 * DAY_MS + 1);
    await this.#world.purgeTrash();
    await this.#inTrash('purge-old', false);

    // Newer trash is kept, and published reads are as they were.
    const newer = await this.#makePublished('purge-new', null);

    await this.#trashEntry('purge-new', newer);
    await this.#world.purgeTrash();
    await this.#inTrash('purge-new', true);
    await this.#keeperUnchanged(kept);
  }

  /**
   * A dirty copy whose file moved outside it: publishing conflicts, a rebase
   * onto any other SHA is refused, and a rebase onto that file keeps the
   * edits and lets the publish through.
   */
  async #rebaseScenario() {
    const cookie = this.#finisherCookie;
    const fresh = await this.#rebasedCopy();

    await this.#publishRebased(fresh, cookie);
  }

  /** A published entry, saved over, then rewritten outside the copy. */
  async #rebasedCopy() {
    const { sim } = this;
    const cookie = this.#finisherCookie;
    const published = await this.#makePublished('rebased', null);
    const saved = await this.call([200], `${entry('rebased')}/copy`, {
      method: 'PUT',
      cookie,
      body: {
        revision: published.revision,
        data: { title: 'Mine' },
        publishedAt: null
      }
    });
    const mine = read(Copy, saved);

    await this.call([200], '/admin/files', {
      method: 'POST',
      cookie,
      body: {
        message: 'An outside edit',
        changes: [
          {
            path: `${COLLECTION}/rebased.md`,
            text: '---\ntitle: Outside\n---\n\nOutside.\n',
            baseSha: mine.baseSha
          }
        ]
      }
    });

    const opened = await this.call([200], `${entry('rebased')}/copy`, {
      cookie
    });
    const fresh = read(Copy, opened);

    if (!fresh.dirty || !fresh.changedOutside || fresh.data.title !== 'Mine')
      sim.fail(
        `the outside edit did not leave a dirty, changed copy: ${opened.text}`
      );

    return fresh;
  }

  /** Publishing the rebuilt copy conflicts first; after a rebase it goes through. */
  async #publishRebased(fresh: Copy, cookie: string) {
    const { sim } = this;

    await this.call([409], `${entry('rebased')}/publish`, {
      method: 'POST',
      cookie,
      body: { revision: fresh.revision }
    });
    await this.call([409], `${entry('rebased')}/copy/rebase`, {
      method: 'POST',
      cookie,
      body: { revision: fresh.revision, sha: '0'.repeat(40) }
    });

    const rebased = await this.call([200], `${entry('rebased')}/copy/rebase`, {
      method: 'POST',
      cookie,
      body: { revision: fresh.revision, sha: fresh.currentSha }
    });
    const kept = read(Copy, rebased);

    if (
      kept.baseSha !== fresh.currentSha ||
      kept.revision !== fresh.revision + 1 ||
      kept.data.title !== 'Mine' ||
      !kept.dirty
    )
      sim.fail(
        `the rebase did not keep the edits on the new base: ${rebased.text}`
      );

    await this.call([200], `${entry('rebased')}/publish`, {
      method: 'POST',
      cookie,
      body: { revision: kept.revision }
    });

    const shown = await this.call(
      [200],
      `/content/${COLLECTION}/rebased`,
      {},
      0
    );

    if (read(Placed, shown).data.title !== 'Mine')
      sim.fail('the rebased publish did not put the kept edits live');
  }

  /** A future publish date: absent before it on every isolate, present exactly at it, cache included. */
  async #futureBoundary() {
    const at = this.sim.now + 300_000;

    await this.#makePublished('future', new Date(at).toISOString());

    for (const step of [at - 60_000, at - 1]) {
      this.#world.setNow(step);

      for (const instance of [0, 1]) {
        await this.call([404], `/content/${COLLECTION}/future`, {}, instance);
        await this.#listed('future', false, instance);
      }
    }

    this.#world.setNow(at);

    for (const instance of [0, 1]) {
      const shown = await this.call(
        [200],
        `/content/${COLLECTION}/future`,
        {},
        instance
      );

      if (read(PublicEntry, shown).slug !== 'future')
        this.sim.fail('the future entry showed as another entry at its date');

      await this.#listed('future', true, instance);
    }
  }

  /** Whether a list read on one isolate holds the slug. */
  async #listed(slug: string, present: boolean, instance: number) {
    const listed = await this.call(
      [200],
      `/content/${COLLECTION}`,
      {},
      instance
    );
    const found = read(Schema.Array(PublicEntry), listed).some(
      each => each.slug === slug
    );

    if (found !== present)
      this.sim.fail(`a list ${present ? 'misses' : 'shows early'} ${slug}`);
  }

  /** Creates, saves and publishes one entry of the finisher's own. */
  async #makePublished(slug: string, publishedAt: string | null) {
    const cookie = this.#finisherCookie;
    const created = await this.call(
      [200],
      `/admin/collections/${COLLECTION}/entries`,
      { method: 'POST', cookie, body: { slug, data: { title: slug } } }
    );
    const saved = await this.call([200], `${entry(slug)}/copy`, {
      method: 'PUT',
      cookie,
      body: {
        revision: read(Copy, created).revision,
        data: { title: slug },
        publishedAt
      }
    });
    const published = await this.call([200], `${entry(slug)}/publish`, {
      method: 'POST',
      cookie,
      body: { revision: read(Copy, saved).revision }
    });

    return read(Copy, published);
  }

  /** Trashes a published entry of the finisher's own; when it was trashed. */
  async #trashEntry(slug: string, copy: Copy) {
    await this.call([200], `${entry(slug)}/trash`, {
      method: 'POST',
      cookie: this.#finisherCookie,
      body: { revision: copy.revision, sha: copy.currentSha ?? '' }
    });
    const found = (await this.#trashList()).find(item => item.slug === slug);

    if (found === undefined) {
      this.sim.fail(`${slug} is not in the trash after trashing it`);

      return new Date(this.sim.now).toISOString();
    }

    return found.trashedAt;
  }

  /** The trash as the owner sees it. */
  async #trashList() {
    const listed = await this.call([200], '/admin/trash', {
      cookie: this.#finisherCookie
    });

    return read(Trash, listed).items;
  }

  /** Whether the trash holds the slug. */
  async #inTrash(slug: string, present: boolean) {
    const held = (await this.#trashList()).some(item => item.slug === slug);

    if (held !== present)
      this.sim.fail(`the trash ${present ? 'lost' : 'still holds'} ${slug}`);
  }

  /** A published read is byte-identical before and after a purge. */
  async #keeperUnchanged(before: Answer) {
    const after = await this.call(
      [200],
      `/content/${COLLECTION}/keeper`,
      {},
      1
    );

    if (after.text !== before.text)
      this.sim.fail('purging the trash changed a published read');
  }

  /** A site reading published content: only what was published, ever. */
  async #reader() {
    const slug = this.sim.random.pick(this.slugs);
    const one = this.sim.random.chance(0.5);
    const path = one
      ? `/content/${COLLECTION}/${slug}`
      : `/content/${COLLECTION}`;
    const instance = this.sim.random.int(this.#world.instances.length);

    await this.#read(path, one, instance);

    if (!this.sim.random.chance(0.3)) return;

    // The same read a little later on the same isolate: a kept answer must
    // not outlive a publish or unpublish date passing meanwhile.
    for (let turn = 0; turn <= this.sim.random.int(4); turn++)
      await this.sim.turn('later');

    await this.#read(path, one, instance);
  }

  async #read(path: string, one: boolean, instance: number) {
    const at = this.sim.now;
    const from = this.checks.index.mark();
    const answer = await this.call([200, 404], path, {}, instance);

    const to = this.checks.index.mark();

    if (answer.status !== 200) return;

    const entries = one
      ? [read(PublicEntry, answer)]
      : read(Schema.Array(PublicEntry), answer);

    for (const entry of entries)
      if (!this.checks.index.published(entry, from, to, at))
        this.sim.fail(
          `a reader was served ${entry.collection}/${entry.slug}, which was not published that way while it read`
        );
  }
}
