// Deploys a Venda site's Worker from this repository:
//
//   pnpm deploy:site <site.wrangler.json> [--setup] [--dry-run]
//
// The JSON holds the site's own Worker settings (name, account, database and
// KV ids, domains, variables), laid over the defaults in nitro.config.ts.
// --setup first creates the D1 database and KV namespace it names without an
// id, and the media bucket (`<name>-media` unless the file names one), and
// writes them into the file. --dry-run builds and checks the
// Worker without uploading it.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

const { values, positionals } = parseArgs({
  options: { setup: { type: 'boolean' }, 'dry-run': { type: 'boolean' } },
  allowPositionals: true
});
const [file] = positionals;

if (!file) {
  console.error(
    'Usage: pnpm deploy:site <site.wrangler.json> [--setup] [--dry-run]'
  );
  process.exit(2);
}

const path = resolve(file);
const site = JSON.parse(readFileSync(path, 'utf8'));
const env = {
  ...process.env,
  CLOUDFLARE_ACCOUNT_ID: site.account_id ?? process.env.CLOUDFLARE_ACCOUNT_ID
};

function run(command, args, extra = {}) {
  const result = spawnSync(command, args, {
    stdio: ['inherit', 'pipe', 'inherit'],
    encoding: 'utf8',
    env: { ...env, ...extra }
  });

  process.stdout.write(result.stdout ?? '');

  if (result.status !== 0) process.exit(result.status ?? 1);

  return result.stdout ?? '';
}

const wrangler = args =>
  run('pnpm', ['--filter', '@venda/server', 'exec', 'wrangler', ...args]);

// wrangler prints the new resource's id inside a config snippet.
const idIn = (output, key) => {
  const found = new RegExp(`"?${key}"?\\s*[:=]\\s*"([^"]+)"`).exec(output);

  if (!found) {
    console.error(`Could not find the new ${key} in wrangler's answer.`);
    process.exit(1);
  }

  return found[1];
};

const missing = id => !id || id === 'local';

if (values.setup) {
  for (const database of site.d1_databases ?? [])
    if (missing(database.database_id))
      database.database_id = idIn(
        wrangler(['d1', 'create', database.database_name]),
        'database_id'
      );

  for (const namespace of site.kv_namespaces ?? [])
    if (missing(namespace.id))
      namespace.id = idIn(
        wrangler([
          'kv',
          'namespace',
          'create',
          `${site.name}-${namespace.binding}`
        ]),
        'id'
      );

  site.r2_buckets ??= [
    { binding: 'VENDA_MEDIA', bucket_name: `${site.name}-media` }
  ];

  for (const bucket of site.r2_buckets) {
    const listed = wrangler(['r2', 'bucket', 'list']);

    if (!listed.includes(`name:           ${bucket.bucket_name}\n`))
      wrangler(['r2', 'bucket', 'create', bucket.bucket_name]);
  }

  writeFileSync(path, `${JSON.stringify(site, null, 2)}\n`);
  console.log(`Saved the ids in ${file}.`);
}

run('pnpm', ['--filter', '@venda/server', 'build'], { VENDA_WRANGLER: path });
wrangler([
  'deploy',
  '--config',
  '.output/server/wrangler.json',
  ...(values['dry-run'] ? ['--dry-run'] : [])
]);

if (values.setup)
  console.log(
    'Set the owner password once: pnpm --filter @venda/server exec wrangler secret put VENDA_OWNER_PASSWORD --config .output/server/wrangler.json'
  );
