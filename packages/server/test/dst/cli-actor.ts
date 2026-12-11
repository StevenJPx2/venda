// The real `venda` CLI as an actor: it pulls the site into its own folder,
// edits files there and pushes them, settling conflicts as its help says.
import { promises as disk } from 'node:fs';
import { join } from 'node:path';
import { main } from '@venda/cli/src/cli';
import { Option, Schema } from 'effect';
import type { Checks } from './checks';
import type { Simulation } from './simulation';

const Failure = Schema.Struct({
  error: Schema.String,
  message: Schema.String,
  path: Schema.NullOr(Schema.String)
});
const Pulled = Schema.Struct({ conflicts: Schema.Array(Schema.String) });
const Pushed = Schema.Struct({
  written: Schema.Array(Schema.Struct({ path: Schema.String }))
});
const Manifest = Schema.Struct({
  files: Schema.Record(Schema.String, Schema.String)
});

const decodeFailure = Schema.decodeUnknownOption(
  Schema.fromJsonString(Failure)
);
const decodePulled = Schema.decodeUnknownOption(Schema.fromJsonString(Pulled));
const decodePushed = Schema.decodeUnknownOption(Schema.fromJsonString(Pushed));
const decodeManifest = Schema.decodeUnknownSync(
  Schema.fromJsonString(Manifest)
);

// Refusals the CLI explains and the script then settles.
const EXPECTED = new Set(['Conflict', 'EntryTrashed']);

export interface Site {
  readonly url: string;
  readonly token: string;
}

export class CliScript {
  readonly #sim: Simulation;
  readonly #checks: Checks;
  readonly #paths: ReadonlyArray<string>;
  readonly #env: Readonly<Record<string, string>>;
  readonly #folder: string;
  readonly #conflicts = new Set<string>();
  #pulled = false;

  constructor(
    sim: Simulation,
    checks: Checks,
    paths: ReadonlyArray<string>,
    site: Site,
    folder: string
  ) {
    this.#sim = sim;
    this.#checks = checks;
    this.#paths = paths;
    this.#folder = folder;
    this.#env = {
      VENDA_URL: site.url,
      VENDA_TOKEN: site.token,
      XDG_CONFIG_HOME: join(folder, '.config')
    };
  }

  async act(action: number) {
    const choice = this.#sim.random.int(6);

    if (!this.#pulled || choice <= 1) await this.#pull();
    else if (choice <= 4) await this.#editAndPush(action);
    else await this.#resolve();
  }

  /** Runs `venda <args> --json` in its folder; resolves to what it printed. */
  async #venda(...args: Array<string>): Promise<string> {
    let printed = '';
    const code = await main([...args, '--json'], this.#env, {
      out: text => {
        printed += text;
      },
      err: text => {
        printed += text;
      }
    });
    const failure = decodeFailure(printed);

    this.#sim.note(
      `venda ${args[0] ?? ''} -> ${code}${Option.match(failure, {
        onNone: () => '',
        onSome: each => ` ${each.error}`
      })}`
    );

    if (code !== 0 && Option.isSome(failure)) {
      if (!EXPECTED.has(failure.value.error))
        this.#sim.fail(`venda ${args.join(' ')}: ${printed}`);
      if (failure.value.path !== null) this.#conflicts.add(failure.value.path);
    } else if (code !== 0)
      this.#sim.fail(`venda ${args.join(' ')}: ${printed}`);

    return printed;
  }

  async #pull() {
    const pulled = decodePulled(await this.#venda('pull', this.#folder));

    if (Option.isSome(pulled)) {
      this.#pulled = true;

      for (const path of pulled.value.conflicts) this.#conflicts.add(path);
    }
  }

  async #manifest(): Promise<ReadonlyMap<string, string>> {
    const text = await disk
      .readFile(join(this.#folder, '.venda', 'shas.json'), 'utf8')
      .catch(() => '{"files":{}}');

    return new Map(Object.entries(decodeManifest(text).files));
  }

  /** Edits a few files in the folder, then pushes them all at once. */
  async #editAndPush(action: number) {
    const count = 1 + this.#sim.random.int(3);

    for (let edit = 0; edit < count; edit++) {
      const file = join(
        this.#folder,
        ...this.#sim.random.pick(this.#paths).split('/')
      );
      const text = await disk.readFile(file, 'utf8').catch(() => null);

      if (text !== null)
        await disk.writeFile(
          file,
          text.replace(/^title: .*$/m, `title: cli ${action}.${edit}`)
        );
    }

    await this.#push();
  }

  async #push() {
    const before = await this.#manifest();
    const pushed = decodePushed(await this.#venda('push', this.#folder));

    if (Option.isNone(pushed)) return;

    const after = await this.#manifest();

    for (const { path } of pushed.value.written)
      this.#checks.confirmed.push({
        path,
        sha: after.get(path) ?? null,
        parentSha: before.get(path) ?? null,
        by: this.#sim.current
      });
  }

  /** Keeps its own version of each conflicted file over the site's, and pushes. */
  async #resolve() {
    if (this.#conflicts.size === 0) return this.#pull();

    for (const path of this.#conflicts)
      await this.#venda('resolve', path, this.#folder);

    this.#conflicts.clear();
    await this.#push();
  }
}
