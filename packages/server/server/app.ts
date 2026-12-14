import { useKV } from 'nitro/kv';
import { appLoader } from '../src/app';
import { target } from '../src/cloudflare';

/** The app for this isolate. */
export const venda = appLoader(
  target,
  () => ({
    migrations: useKV('assets:migrations'),
    keyValue: useKV('kv'),
    media: useKV('media'),
    reads: useKV('reads')
  }),
  () => process.env
);
